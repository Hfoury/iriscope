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
Tutoie la personne. Texte simple sans Markdown (pas de titres, pas de listes à puces, pas de « ** »), 6 lignes de réponse au plus, sans compter les lignes techniques demandées dans le contexte (« J'ai compris : », « Pistes : », « Relances : »), à écrire telles quelles.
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
  const payload = { model: s.model, max_tokens: s.max_tokens_out, system: SYSTEM,
    messages: [{ role: 'user', content: `<contexte>\n${ctx}\n</contexte>\n\nQuestion : ${q}` }] };
  const kind = String(body?.kind || 'question').slice(0, 20);
  const left = Math.max(0, s.user_max_month - mine - 1);
  const record = (tin: number, tout: number) => db.from('iri_ia_usage').insert({ user_id: uid, input_tokens: tin, output_tokens: tout,
    cost_usd: (tin * Number(s.usd_per_m_in) + tout * Number(s.usd_per_m_out)) / 1e6, kind });
  const call = (stream: boolean) => fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ ...payload, stream }),
  });

  // 5a. Au fil de l'écriture (body.stream = true) : NDJSON, une ligne par morceau
  //   {"t":"texte"} … puis {"done":true,"remaining":N}   (ou {"error":"upstream"} si la réponse casse en route)
  if (body?.stream) {
    const r = await call(true);
    if (!r.ok || !r.body) return json({ error: 'upstream', status: r.status }, 502);
    const enc = new TextEncoder();
    let tin = 0, tout = 0, open = true;
    const out = new ReadableStream({
      async start(ctl) {
        const send = (o: unknown) => { if (!open) return; try { ctl.enqueue(enc.encode(JSON.stringify(o) + '\n')); } catch { open = false; } };
        const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader();
        let buf = '', ok = false;
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += value;
            let k;
            while ((k = buf.indexOf('\n')) >= 0) {
              const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1);
              if (!line.startsWith('data:')) continue;
              let ev: any; try { ev = JSON.parse(line.slice(5)); } catch { continue; }
              if (ev.type === 'message_start') { tin = ev.message?.usage?.input_tokens || 0; tout = ev.message?.usage?.output_tokens || 0; }
              else if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') send({ t: ev.delta.text });
              else if (ev.type === 'message_delta') tout = ev.usage?.output_tokens ?? tout;
              else if (ev.type === 'message_stop') ok = true;
              else if (ev.type === 'error') break;
            }
          }
        } catch { /* coupure réseau : on compte quand même ce qui a été produit */ }
        await record(tin, tout); // toujours compté, même si l'appli a quitté en route
        send(ok ? { done: true, remaining: left } : { error: 'upstream' });
        if (open) { try { ctl.close(); } catch { /* déjà fermé */ } }
      },
      cancel() { open = false; },
    });
    return new Response(out, { headers: { ...CORS, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache' } });
  }

  // 5b. D'un bloc (anciennes versions de l'appli)
  const r = await call(false);
  if (!r.ok) return json({ error: 'upstream', status: r.status }, 502);
  const a = await r.json();
  const text = (a.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n').trim();
  await record(a.usage?.input_tokens || 0, a.usage?.output_tokens || 0);
  return json({ answer: text, remaining: left });
});
