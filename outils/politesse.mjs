// Politesse envers les HÉBERGEURS (25 déc 2026). Des centaines de mairies partagent la même machine ou le même hébergeur : un robot
// qui frappe à trop de portes à la fois s'y fait refuser alors que les sites vont bien. Essai du 25 déc 2026 (outils/diag-muets.mjs) :
// sur 440 sites restés muets pendant un relevé à 64 visites à la fois, 316 répondent quand on revient doucement (o2switch répondait
// « 503 », la plateforme en 46.18.231 ne répondait plus du tout).
// La politesse se compte donc par machine et par hébergeur, pas par site. Une seule pièce pour le relevé des modèles
// (diag-modeles-agendas.mjs), les essais (diag-neopse.mjs) et le robot de nuit (mairies.mjs) :
//   adresse(site)        adresse de la machine qui héberge le site ('' si on ne la trouve pas)
//   reperer(sites)       pose sur chaque site son adresse (ip) et ses groupes : r24 (256 adresses voisines) et r16 (65 536)
//   passe(sites, regles, chaque, options)   visite la liste sans jamais dépasser les limites par groupe
import dns from 'node:dns/promises';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const resolveur = new dns.Resolver({ timeout: 4000, tries: 2 });

export async function adresse(site) {
  let hote; try { hote = new URL(site).hostname; } catch { return ''; }
  try { return (await resolveur.resolve4(hote))[0] || ''; } catch { /* on essaie l'autre façon */ }
  try { return (await dns.lookup(hote, 4)).address || ''; } catch { return ''; }
}

// Les hébergeurs qui ferment leur porte à un robot trop pressé, même poli par site (26 déc 2026) : o2switch (109.234.160 à 167)
// a refusé d'un coup 136 mairies pendant un essai où quatre de ses sites étaient lus en même temps, une page par seconde chacun,
// alors que chaque site répondait seul. Chez eux, le robot ne lit donc qu'UNE page à la fois pour tout l'hébergeur, avec une pause.
// auRythme(url) attend son tour ; il ne fait rien pour les autres hébergeurs ni pour un site que reperer() n'a pas vu.
const SENSIBLES = { '109.234': 1000, '46.18': 1000, '217.18': 1000, '84.16': 1000 }; // groupe de 65 536 adresses → pause en millisecondes
const GROUPES = new Map(), TOUR = new Map();
export async function auRythme(url) {
  let g; try { g = GROUPES.get(new URL(url).hostname); } catch { return; }
  const pause = SENSIBLES[g];
  if (!pause) return;
  const now = Date.now(), t = Math.max(now, TOUR.get(g) || 0);
  TOUR.set(g, t + pause);
  if (t > now) await sleep(t - now);
}

export async function reperer(sites, par = 80) {
  let i = 0;
  await Promise.all(Array.from({ length: par }, async () => {
    while (i < sites.length) {
      const s = sites[i++]; s.ip = await adresse(s.site);
      const o = s.ip.split('.'), sans = `?${String(s.site).replace(/^https?:\/\/(?:www\.)?/, '')}`;
      s.r24 = s.ip ? o.slice(0, 3).join('.') : sans; s.r16 = s.ip ? o.slice(0, 2).join('.') : sans;
      try { GROUPES.set(new URL(s.site).hostname, s.r16); } catch { /* adresse de site illisible */ }
    }
  }));
  return sites;
}

// Une passe : « par » visites à la fois, chacune à son rythme (un site lent ne retient pas les autres), sans jamais dépasser max24
// visites à la fois dans un groupe de 256 adresses ni max16 dans un groupe de 65 536, avec « ecart » millisecondes entre deux départs
// vers le même groupe de 256. Les plus gros hébergeurs passent en premier, pour ne pas rester seuls à la fin.
// options.finAvant = heure limite (les sites pas encore partis sont laissés) ; options.suivi(faits, total) après chaque visite ;
// options.arret() = vrai pour tout arrêter (par exemple quand le réseau du passage ne répond plus).
// Rend le nombre de sites restés sans visite. « chaque » ne doit pas lever d'erreur (une erreur est comptée et la passe continue).
export async function passe(sites, { par = 16, max24 = 2, max16 = 4, ecart = 0 }, chaque, { finAvant = Infinity, suivi = null, arret = null } = {}) {
  const files = new Map();
  for (const s of sites) { if (!files.has(s.r16)) files.set(s.r16, []); files.get(s.r16).push(s); }
  let cles = [...files.keys()].sort((a, b) => files.get(b).length - files.get(a).length), tour = 0, reste = sites.length, faits = 0;
  const n24 = new Map(), n16 = new Map(), t24 = new Map();
  const prendre = () => {
    const now = Date.now();
    for (let i = 0; i < cles.length; i++) {
      const k = cles[(tour + i) % cles.length], f = files.get(k);
      if (!f.length || (n16.get(k) || 0) >= max16) continue;
      let j = -1;
      for (let x = 0; x < f.length && x < 40; x++) if ((n24.get(f[x].r24) || 0) < max24 && now - (t24.get(f[x].r24) || 0) >= ecart) { j = x; break; }
      if (j < 0) continue;
      const [s] = f.splice(j, 1);
      n16.set(k, (n16.get(k) || 0) + 1); n24.set(s.r24, (n24.get(s.r24) || 0) + 1); t24.set(s.r24, now); reste--;
      if (f.length) tour = (tour + i + 1) % cles.length; else { cles = cles.filter(c => files.get(c).length); tour = 0; }
      return s;
    }
    return null;
  };
  await Promise.all(Array.from({ length: par }, async () => {
    while (reste > 0 && Date.now() < finAvant && !(arret && arret())) {
      const s = prendre();
      if (!s) { await sleep(40); continue; }
      try { await chaque(s); } catch (x) { /* comptée par l'appelant s'il le veut */ }
      n16.set(s.r16, n16.get(s.r16) - 1); n24.set(s.r24, n24.get(s.r24) - 1);
      if (suivi) suivi(++faits, sites.length);
    }
  }));
  return reste;
}

// Le fichier robots.txt d'un site : ce que le site demande aux robots (26 déc 2026). « texte » = le fichier, « chemin » = ce que le
// robot veut lire (avec ses paramètres), « agent » = le nom sous lequel il se présente. Lecture selon l'usage (RFC 9309) : le groupe
// qui nomme le robot l'emporte sur le groupe « * » ; dans le groupe, la règle la plus longue qui correspond au chemin décide, et à
// longueur égale « Allow » l'emporte ; « * » vaut n'importe quelle suite de signes, « $ » la fin du chemin ; sans règle, c'est permis.
// Rend { ok, regle, delai } : regle = la ligne qui interdit ('' si c'est permis), delai = « Crawl-delay » demandé, en secondes (0 = aucun).
export function robotsPermet(texte, chemin, agent = 'iriscope-sources') {
  const t = String(texte || '');
  if (/<html|<!doctype/i.test(t.slice(0, 2000))) return { ok: true, regle: '', delai: 0 }; // une page à la place du fichier : rien n'est demandé
  const groupes = []; let g = null, apres = false;
  for (const brut of t.split(/\r?\n/)) {
    const l = brut.replace(/#.*$/, '').trim(), i = l.indexOf(':');
    if (i < 0) continue;
    const k = l.slice(0, i).trim().toLowerCase(), v = l.slice(i + 1).trim();
    if (k === 'user-agent') { if (!g || apres) { g = { agents: [], regles: [], delai: 0 }; groupes.push(g); apres = false; } g.agents.push(v.toLowerCase()); }
    else if (g && (k === 'allow' || k === 'disallow')) { apres = true; if (v) g.regles.push({ ok: k === 'allow', motif: v }); }
    else if (g && k === 'crawl-delay') { apres = true; g.delai = Math.max(g.delai, parseFloat(v.replace(',', '.')) || 0); }
  }
  const a = agent.toLowerCase(), nomme = groupes.filter(x => x.agents.some(n => n && n !== '*' && a.includes(n)));
  const pris = nomme.length ? nomme : groupes.filter(x => x.agents.includes('*'));
  const re = m => { const fin = m.endsWith('$'), c = (fin ? m.slice(0, -1) : m).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*'); return new RegExp(`^${c}${fin ? '$' : ''}`); };
  let mieux = null;
  for (const r of pris.flatMap(x => x.regles)) {
    let va = false; try { va = re(r.motif).test(chemin); } catch { /* règle illisible : ignorée */ }
    if (va && (!mieux || r.motif.length > mieux.motif.length || (r.motif.length === mieux.motif.length && r.ok))) mieux = r;
  }
  return { ok: !mieux || mieux.ok, regle: mieux && !mieux.ok ? `Disallow: ${mieux.motif}` : '', delai: Math.max(0, ...pris.map(x => x.delai)) };
}
