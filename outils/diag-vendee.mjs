// Mesure seulement (15 déc 2026), ne publie rien : les 41 sorties de l'agenda de la mairie de Saint-Gilles-Croix-de-Vie
// servent de LISTE DE CONTRÔLE (idée d'Hervé). On cherche si d'autres sites ouverts (office de tourisme, département) les ont.
import { MAIRIES, lireMairie } from './mairies.mjs';
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const get = async u => { try { const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(20000) }); return { st: r.status, url: r.url, txt: r.ok ? await r.text() : '' }; } catch (e) { return { st: String(e.cause?.code || e.message).slice(0, 40), url: u, txt: '' }; } };
const { events } = await lireMairie(MAIRIES[0], '2026-12-15', '2027-03-15');
const cles = events.map(e => { const t = norm(e.t.split(/ par | avec /)[0]); return { t: e.t, k: t.length > 28 ? t.slice(0, 28) : t }; });
console.log('Liste de contrôle :', events.length, 'sorties');
const SITES = [
  'https://www.payssaintgilles-tourisme.fr/', 'https://www.saint-gilles-tourisme.com/', 'https://www.paysdesaintgilles-tourisme.fr/',
  'https://www.payssaintgilles.fr/', 'https://www.vendee-tourisme.com/', 'https://www.vendee.fr/', 'https://www.saintgillescroixdevie.fr/agenda/',
];
const vus = new Set();
for (const base of SITES) {
  const h = await get(base);
  console.log(`\n== ${base} → ${h.st} ${h.url}`);
  if (!h.txt) continue;
  const host = new URL(h.url).host;
  const liens = [...new Set([...h.txt.matchAll(/href="([^"#]+)"/g)].map(m => { try { return new URL(m[1], h.url).href; } catch (e) { return ''; } })
    .filter(u => u && new URL(u).host === host && /agenda|evenement|événement|sortir|que-faire|manifestation|fetes|noel/i.test(u)))].slice(0, 6);
  const flux = [...h.txt.matchAll(/<link[^>]+(?:rss|atom|calendar|ical)[^>]*>/gi)].map(m => m[0].slice(0, 160));
  console.log('flux annoncés :', flux.length ? flux.join(' | ') : 'aucun');
  for (const u of [h.url, ...liens]) {
    if (vus.has(u)) continue; vus.add(u);
    const p = u === h.url ? h : await get(u);
    const T = norm(p.txt.replace(/<[^>]+>/g, ' '));
    const ld = (p.txt.match(/"@type"\s*:\s*"Event"/g) || []).length;
    const ics = /\.ics\b|webcal:|ical/i.test(p.txt);
    const trouves = cles.filter(c => c.k.length > 6 && T.includes(c.k));
    console.log(`  ${p.st} ${u.slice(0, 110)} | ${Math.round(p.txt.length / 1024)} ko | JSON-LD Event ${ld} | iCal ${ics ? 'oui' : 'non'} | ${trouves.length}/41 : ${trouves.slice(0, 6).map(c => c.t.slice(0, 30)).join(' ; ')}`);
  }
}
