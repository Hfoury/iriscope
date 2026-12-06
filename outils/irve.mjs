// Bornes de recharge (IRVE) en tuiles pour l'appli — 6 déc 2026, demande d'Hervé : puissance, nombre de points, marque/opérateur, type de prise, Tesla ou non.
// Source : « Base nationale des IRVE » (data.gouv.fr, Licence Ouverte 2.0, mise à jour quotidienne), schéma statique v2.3.1.
// RÈGLE : jamais de valeur devinée. Une information absente, ambiguë ou incohérente devient null (l'appli écrit « non renseigné »).
// Sortie : <dossier>/irve/<lat4>_<lon4>.json (tuiles d'un quart de degré, comme les tuiles osm : floor(lat*4)_floor(lon*4)) + <dossier>/irve/index.json
// Usage : node outils/irve.mjs [dossier=sortie]
import { mkdirSync, writeFileSync } from 'node:fs';
const OUT = (process.argv[2] || 'sortie') + '/irve';
const API = 'https://www.data.gouv.fr/api/1/datasets/5448d3e0c751df01f85d0572/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, tries = 4) { for (let i = 1; i <= tries; i++) { try { const r = await fetch(url, { signal: AbortSignal.timeout(300000) }); if (r.ok) return r; } catch (e) { /* nouvel essai */ } await sleep(5000 * i); } throw new Error('indisponible : ' + url); }
const d = await (await get(API)).json();
const res = d.resources.find(r => r.format === 'csv' && /consolidation/i.test(r.title) && /derni|v2\.3|schéma/i.test(r.title)) || d.resources.find(r => r.format === 'csv');
console.log('Fichier :', res.title, res.url);
const txt = await (await get(res.url)).text();
function* rows(s) { let f = [], c = '', q = false; for (let i = 0; i < s.length; i++) { const ch = s[i]; if (q) { if (ch === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"') q = true; else if (ch === ',') { f.push(c); c = ''; } else if (ch === '\n') { f.push(c); c = ''; yield f; f = []; } else if (ch !== '\r') c += ch; } if (c || f.length) { f.push(c); yield f; } }
const bool = v => /^(true|vrai|1)$/i.test(String(v).trim()) ? true : /^(false|faux|0)$/i.test(String(v).trim()) ? false : null;
const clean = (v, n = 120) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n);
// hauteur maximale : seulement une valeur en mètres écrite clairement ; « aucune restriction » seulement si écrit ainsi ; tout le reste = null
function gabarit(v) {
  const s = clean(v, 200);
  const m = s.match(/(\d{1,2})\s*[,.]\s*(\d{1,2})\s*m\b|(\d{1,2})\s*m\b/i);
  if (/(hauteur|max)/i.test(s) && m) { const h = m[3] ? +m[3] : +(m[1] + '.' + m[2]); if (h >= 1.5 && h <= 5) return { h, txt: s }; }
  if (/^(aucune restriction|pas de restriction|aucune|non)$/i.test(s)) return { h: null, aucune: true };
  return null;
}
let head = null, lignes = 0, ignores = 0; const st = new Map();
for (const r of rows(txt)) {
  if (!head) { head = r; continue; } if (r.length < 30) continue; lignes++;
  const o = {}; head.forEach((h, i) => o[h] = r[i]);
  const lat = parseFloat(o.consolidated_latitude), lon = parseFloat(o.consolidated_longitude);
  if (!(lat > -30 && lat < 60 && lon > -180 && lon < 180) || !o.id_station_itinerance) { ignores++; continue; }
  let s = st.get(o.id_station_itinerance);
  if (!s) st.set(o.id_station_itinerance, s = { i: o.id_station_itinerance, lat: +lat.toFixed(5), lon: +lon.toFixed(5), n: clean(o.nom_station), a: clean(o.adresse_station, 160), op: clean(o.nom_operateur, 80) || null, br: clean(o.nom_enseigne, 80) || null, am: clean(o.nom_amenageur, 80) || null, im: clean(o.implantation_station, 60) || null, pts: [], g: o.restriction_gabarit, h: clean(o.horaires, 80) || null, free: bool(o.gratuit), pmr: clean(o.accessibilite_pmr, 60) || null, up: (o.date_maj || '').slice(0, 10) || null, np: +o.nbre_pdc || null, dr: bool(o.station_deux_roues) });
  const kw = parseFloat(o.puissance_nominale);
  s.pts.push({ kw: kw > 0 && kw <= 400 ? kw : null, p: ['prise_type_ef', 'prise_type_2', 'prise_type_combo_ccs', 'prise_type_chademo', 'prise_type_autre'].map(k => bool(o[k])) });
}
const NAMES = ['E/F', 'Type 2', 'CCS Combo', 'CHAdeMO', 'Autre'];
const tiles = new Map(); let nPdc = 0, sansPrise = 0, sansPuissance = 0, nTesla = 0, avecH = 0, sansPos = 0;
for (const s of st.values()) {
  const pts = s.pts, kws = pts.map(p => p.kw).filter(x => x != null);
  // prises : on ne garde que ce qui est écrit « vrai » ; si TOUTES les colonnes sont vides ou fausses pour tous les points, la prise est inconnue (null), pas « aucune »
  const prises = NAMES.filter((_, k) => pts.some(p => p.p[k] === true));
  const g = gabarit(s.g);
  const tesla = /tesla/i.test(`${s.op} ${s.br} ${s.am} ${s.n}`) && /tesla/i.test(`${s.op || ''} ${s.br || ''} ${s.am || ''}`);
  const it = { i: s.i, lat: s.lat, lon: s.lon, n: s.n || null, a: s.a || null, op: s.op, br: s.br, tesla, im: s.im, nb: pts.length || null, nbDecl: s.np, kw: kws.length ? Math.max(...kws) : null, kwMin: kws.length ? Math.min(...kws) : null, prises: prises.length ? prises : null, g: g ? (g.h ? { h: g.h } : { aucune: true }) : null, h: s.h, free: s.free, pmr: s.pmr, up: s.up };
  nPdc += pts.length; if (!prises.length) sansPrise++; if (!kws.length) sansPuissance++; if (tesla) nTesla++; if (g && g.h) avecH++;
  const t = `${Math.floor(it.lat * 4)}_${Math.floor(it.lon * 4)}`; (tiles.get(t) || tiles.set(t, []).get(t)).push(it);
}
mkdirSync(OUT, { recursive: true }); const updated = new Date().toISOString(); let big = 0;
for (const [t, items] of tiles) { const body = JSON.stringify({ updated, source: 'Base nationale des IRVE, data.gouv.fr, Licence Ouverte 2.0', items: items.sort((a, b) => a.i < b.i ? -1 : 1) }); big = Math.max(big, body.length); writeFileSync(`${OUT}/${t}.json`, body); }
const stats = { updated, fichier: res.title, lignes, ignores, stations: st.size, pdc: nPdc, tuiles: tiles.size, plusLourdeKo: Math.round(big / 1024), stationsSansPrise: sansPrise, stationsSansPuissance: sansPuissance, tesla: nTesla, avecHauteur: avecH };
writeFileSync(`${OUT}/index.json`, JSON.stringify(stats)); console.log(JSON.stringify(stats));
export { stats };
