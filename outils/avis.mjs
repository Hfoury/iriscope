// Avis de la communauté Iriscope : regroupe toutes les 3 heures les avis envoyés sur le sujet ntfy public (gardés 12 h par ntfy)
// dans un fichier durable, publié sur la branche « avis » (avis/index.json) et lu par l'appli.
// Un avis par téléphone et par sortie (le plus récent remplace l'ancien, gardé replié en « prev »). Un avis signalé par deux téléphones différents est masqué.
// Usage : node outils/avis.mjs sortie [--ancien ancien-index.json]
import fs from 'node:fs';
import path from 'node:path';

const TOPIC = 'iriscope-avis-c35db7675af9';
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const OUT = path.join(args[0] && !args[0].startsWith('--') ? args[0] : 'sortie', 'avis');
let idx = { items: {}, hidden: [], reports: {}, titles: {}, where: {} };
try { if (opt('--ancien')) idx = { ...idx, ...JSON.parse(fs.readFileSync(opt('--ancien'), 'utf8')) }; } catch (e) { /* premier passage */ }
const res = await fetch(`https://ntfy.sh/${TOPIC}/json?poll=1&since=all`, { headers: { 'User-Agent': 'iriscope-avis/1.0' } });
if (!res.ok) throw new Error(`ntfy : HTTP ${res.status}`);
const lines = (await res.text()).split('\n').filter(Boolean);
let added = 0, reports = 0, removed = 0;
const hidden = new Set(idx.hidden);
for (const line of lines) {
  let m, r; try { m = JSON.parse(line); r = JSON.parse(m.message); } catch (e) { continue; }
  if (m.event !== 'message' || !r || r.v !== 1) continue;
  const dev = String(r.d || '').slice(0, 40);
  // 4 déc 2026 : retrait par le responsable, seulement si le code envoyé est celui du secret AVIS_ADMIN du dépôt
  if (r.remove) { if (process.env.AVIS_ADMIN && r.key === process.env.AVIS_ADMIN) { hidden.add(String(r.remove)); removed++; } continue; }
  if (r.report) {
    const list = new Set(idx.reports[r.report] || []); list.add(dev || m.id);
    idx.reports[r.report] = [...list]; reports++;
    if (list.size >= 2) hidden.add(r.report);
    continue;
  }
  if (!r.k || !(r.s >= 1 && r.s <= 5) || !dev) continue;
  const key = String(r.k).slice(0, 120), rid = `${key}|${dev}`;
  const b = idx.items[key] || (idx.items[key] = { list: [] });
  const old = b.list.find(x => x.id === rid);
  const t = Number(r.t) || m.time * 1000;
  if (old && old.t >= t) continue;
  const nw = { id: rid, s: Math.round(r.s), c: String(r.c || '').replace(/\s+/g, ' ').trim().slice(0, 280), n: String(r.n || '').trim().slice(0, 30), t, d: dev, ...(r.l ? { l: String(r.l).replace(/\s+/g, ' ').trim().slice(0, 50) } : {}), ...(r.p >= 1 && r.p <= 3 ? { p: Math.round(r.p) } : {}) };
  // 4 déc 2026 (Hervé) : quand un membre modifie son avis, l'ancien est gardé replié sous le nouveau (« avis précédent »), un seul niveau
  if (old && (old.s !== nw.s || old.c !== nw.c)) nw.prev = { s: old.s, c: old.c, t: old.t, ...(old.p ? { p: old.p } : {}) };
  else if (old && old.prev) nw.prev = old.prev;
  b.list = [nw, ...b.list.filter(x => x.id !== rid)].slice(0, 200);
  if (r.ti) idx.titles[key] = String(r.ti).slice(0, 80);
  // 4 déc 2026 : où se trouve le lieu noté (carte « Avis près de chez toi ») et fin de la sortie (avis de sorties passées écartés)
  if (r.la != null && r.lo != null && !((idx.where || {})[key] || {}).m) { idx.where = idx.where || {}; idx.where[key] = { la: Number(r.la), lo: Number(r.lo), ...(r.ci ? { ci: String(r.ci).slice(0, 50) } : {}), ...(r.en ? { en: Number(r.en) } : {}) }; }
  added++;
}
for (const [k, b] of Object.entries(idx.items)) {
  b.list = b.list.filter(x => !hidden.has(x.id)).sort((x, y) => y.t - x.t);
  if (!b.list.length) { delete idx.items[k]; continue; }
  b.n = b.list.length; b.avg = Math.round(b.list.reduce((s, x) => s + x.s, 0) / b.n * 10) / 10;
  // 0.55.0 : prix ressenti (1 à 3) des bonnes adresses
  const ps = b.list.filter(x => x.p); if (ps.length) b.pr = Math.round(ps.reduce((s, x) => s + x.p, 0) / ps.length * 10) / 10; else delete b.pr;
}
idx.hidden = [...hidden];
idx.updated = new Date().toISOString();
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(idx));
console.log(`${lines.length} messages lus, ${added} avis ajoutés ou mis à jour, ${reports} signalements, ${removed} retraits par le responsable ; ${Object.keys(idx.items).length} sorties ou parcours notés, ${idx.hidden.length} avis masqués`);
