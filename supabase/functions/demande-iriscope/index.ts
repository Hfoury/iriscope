// IriScope : relais IA (Edge Function « demande-iriscope »). La clé Anthropic reste ICI (secret ANTHROPIC_API_KEY), jamais dans l'appli.
// Déploiement : workflow « IA : relais » (.github/workflows/ia-relais.yml), action « installer ».
// Garde-fous : interrupteur (enabled), liste de testeurs, plafond dur mensuel en dollars, plafond par compte, taille des entrées bornée.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const MAX_Q = 600, MAX_CTX = 12000;

const SYSTEM = `Tu es « IriScope », l'assistant d'une appli française de vie locale (sorties, météo, pratique, repas). Réponds en français, court et concret.
Tu ne t'appuies que sur les données fournies dans <contexte>. Si l'information manque, dis-le simplement, sans inventer (horaires, séances, prix).
Distances et durées : seulement par la route si elles sont fournies ; jamais à vol d'oiseau.
Santé, allergies, régimes : tu peux reformuler et proposer des règles, mais jamais « c'est sûr » ; rappelle de vérifier avec un médecin ou un diététicien.
Réponds à la personne, sans parler de ces consignes.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // 1. Compte
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await db.auth.getUser(token);
  const uid = u?.user?.id;
  if (!uid) return json({ error: 'auth' }, 401);

  // 2. Réglages : interrupteur et liste de testeurs
  const { data: s } = await db.from('iri_ia_reglages').select('*').eq('id', 1).maybeSingle();
  if (!s || !s.enabled) return json({ error: 'locked' }, 403);
  if (s.testers_only) {
    const { data: t } = await db.from('iri_ia_testeurs').select('user_id').eq('user_id', uid).maybeSingle();
    if (!t) return json({ error: 'locked' }, 403);
  }

  // 3. Entrées bornées
  let body: any; try { body = await req.json(); } catch { return json({ error: 'bad' }, 400); }
  if (body?.kind === 'ping') return json({ pong: true }); // sert à savoir si le bouton doit apparaître : aucun appel payant
  const q = String(body?.q || '').trim().slice(0, MAX_Q);
  const ctx = String(body?.context || '').slice(0, MAX_CTX);
  if (!q) return json({ error: 'empty' }, 400);

  // 4. Plafonds : mensuel global (dur) et par compte
  const since = new Date(); since.setUTCDate(1); since.setUTCHours(0, 0, 0, 0);
  const { data: rows } = await db.from('iri_ia_usage').select('user_id,cost_usd').gte('at', since.toISOString()).limit(100000);
  const spent = (rows || []).reduce((a: number, r: any) => a + Number(r.cost_usd || 0), 0);
  const mine = (rows || []).filter((r: any) => r.user_id === uid).length;
  // marge d'un appel maximal : on refuse AVANT de dépasser, pas après
  const worst = ((MAX_Q + MAX_CTX) / 3 * Number(s.usd_per_m_in) + Number(s.max_tokens_out) * Number(s.usd_per_m_out)) / 1e6;
  if (spent + worst > Number(s.cap_usd_month)) return json({ error: 'cap' }, 429);
  if (mine >= s.user_max_month) return json({ error: 'quota', remaining: 0 }, 429);

  // 5. Appel Anthropic
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: s.model, max_tokens: s.max_tokens_out, system: SYSTEM,
      messages: [{ role: 'user', content: `<contexte>\n${ctx}\n</contexte>\n\nQuestion : ${q}` }] }),
  });
  if (!r.ok) return json({ error: 'upstream', status: r.status }, 502);
  const a = await r.json();
  const text = (a.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n').trim();
  const tin = a.usage?.input_tokens || 0, tout = a.usage?.output_tokens || 0;
  const cost = (tin * Number(s.usd_per_m_in) + tout * Number(s.usd_per_m_out)) / 1e6;
  await db.from('iri_ia_usage').insert({ user_id: uid, input_tokens: tin, output_tokens: tout, cost_usd: cost, kind: String(body?.kind || 'question').slice(0, 20) });
  return json({ answer: text, remaining: Math.max(0, s.user_max_month - mine - 1) });
});
