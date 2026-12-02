// Essai des constantes FES2022 extraites : pleines et basses mers des 2 et 3 déc. 2026 à Brest, Douarnenez, Trouville-Deauville,
// à comparer à l'annuaire (relevé le 2 déc. 2026 sur Météo Consult, source Shom) : Brest PM 11 h 21 5,93 m, BM 17 h 53 2,39 m ;
// Douarnenez PM 11 h 10 5,54 m, BM 17 h 43 2,23 m ; Trouville-Deauville PM 04 h 43 7,12 m, BM 11 h 43 2,96 m, PM 17 h 07 7,06 m.
import fs from 'fs';
import path from 'path';
import { extremesBetween } from './maree-calcul.mjs';

const dir = process.argv[2] || 'sortie/marees';
const ports = JSON.parse(fs.readFileSync(path.join(dir, 'ports.json'), 'utf8'));
const km = (a, b, c, d) => { const r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r; return 6371 * Math.hypot(x, y); };

function nearest(lat, lon) {
  let best = null;
  for (let dl = -0.25; dl <= 0.25; dl += 0.25) for (let dg = -0.25; dg <= 0.25; dg += 0.25) {
    const k = `${Math.floor((lat + dl) * 4) / 4}_${Math.floor((lon + dg) * 4) / 4}`;
    const f = path.join(dir, `${k}.json`);
    if (!fs.existsSync(f)) continue;
    const t = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const p of t.p) { const d = km(lat, lon, p[0], p[1]); if (!best || d < best.d) best = { d, p, w: t.w }; }
  }
  if (!best) return null;
  const cons = {};
  best.w.forEach((w, i) => { cons[w] = [best.p[2 + 2 * i] / 1000, best.p[3 + 2 * i] / 10]; });
  return { cons, d: best.d, lat: best.p[0], lon: best.p[1] };
}

const PLACES = [['Brest', 48.3829, -4.4948], ['Douarnenez', 48.0985, -4.3297], ['Trouville-Deauville', 49.3660, 0.0812]];
const t0 = Date.UTC(2026, 11, 1, 23), t1 = Date.UTC(2026, 11, 3, 23);
for (const [nom, la, lo] of PLACES) {
  const n = nearest(la, lo);
  if (!n) { console.log(nom, ': aucun point FES'); continue; }
  const port = ports.map(p => ({ p, d: km(la, lo, p[1], p[2]) })).sort((a, b) => a.d - b.d)[0];
  const z0 = port && port.d < 40 ? port.p[3] : 0;
  console.log(`\n${nom} : point FES à ${n.d.toFixed(1)} km (${n.lat}, ${n.lon}) ; niveau moyen ${z0} m (${port ? port.p[0] + ', ' + port.d.toFixed(1) + ' km' : 'aucun port'})`);
  for (const e of extremesBetween(n.cons, t0, t1, z0)) {
    const loc = new Date(new Date(e.time).getTime() + 3600000).toISOString().slice(0, 16).replace('T', ' ');
    console.log(`  ${e.type === 'haute' ? 'PM' : 'BM'} ${loc} ${e.height.toFixed(2)} m`);
  }
}
