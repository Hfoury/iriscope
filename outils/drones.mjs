// Restrictions de vol des drones (IGN / DGAC, « carte_restriction_drones_lf », Licence Ouverte) : lues UNE fois par semaine,
// simplifiées et découpées en tuiles d'un quart de degré, publiées sur la branche « drones ». L'appli ne lit jamais l'IGN en direct.
// Usage : node outils/drones.mjs <dossier de sortie>
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2] || 'sortie';
const URL = 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326&TYPENAMES='
  + encodeURIComponent('TRANSPORTS.DRONES.RESTRICTIONS:carte_restriction_drones_lf');
const PAGE = 2000, TOL = 0.0003; // environ 30 m
const t0 = Date.now();

async function get(u, n = 4) {
  for (let i = 0; i < n; i++) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'Iriscope/1.0 (https://iriscope-app.fr ; restrictions drones hebdomadaires)' } });
      if (r.ok) return await r.json();
      console.log('HTTP', r.status, u.slice(-60));
    } catch (e) { console.log('erreur', e.message); }
    await new Promise(r => setTimeout(r, 2000 * (i + 1)));
  }
  throw new Error('IGN injoignable');
}

// Douglas-Peucker sur un anneau [[lon,lat],...]
function dp(pts, tol) {
  if (pts.length < 5) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let md = 0, mi = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      let d;
      if (L === 0) d = Math.hypot(px - ax, py - ay);
      else { const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)); d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy)); }
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  const o = pts.filter((_, i) => keep[i]);
  return o.length >= 4 ? o : pts;
}
const enc = ring => { const o = []; let px = 0, py = 0; for (const [x, y] of ring) { const ix = Math.round(x * 1e4), iy = Math.round(y * 1e4); o.push(ix - px, iy - py); px = ix; py = iy; } return o; };
const r4 = v => Math.round(v * 1e4) / 1e4;
const level = s => /interdit/i.test(s) ? 0 : (s.match(/(\d+)\s*m/) || [])[1] ? +s.match(/(\d+)\s*m/)[1] : -1;

const hits = await (await fetch(URL + '&RESULTTYPE=hits')).text();
const total = +(hits.match(/numberMatched="(\d+)"/) || [])[1] || 0;
console.log('zones annoncées :', total);
const tiles = new Map(), remarks = new Map(); let got = 0, bad = 0;
const seen = new Set(), ignored = new Map();
for (let s = 0; s < total; s += PAGE) {
  const j = await get(URL + `&COUNT=${PAGE}&STARTINDEX=${s}`);
  for (const f of j.features || []) {
    if (seen.has(f.id)) continue; seen.add(f.id); got++;
    const l = level(f.properties.limite || ''); if (l < 0 || !f.geometry) { bad++; const k = 'ignorée : ' + (f.properties.limite || '(vide)') + (f.geometry ? '' : ' [sans géométrie]'); ignored.set(k, (ignored.get(k) || 0) + 1); continue; }
    const rem = (f.properties.remarque || '').replace(/\s+/g, ' ').trim();
    if (!remarks.has(rem)) remarks.set(rem, remarks.size);
    const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)
      .map(p => p.map(ring => dp(ring, TOL).map(([x, y]) => [r4(x), r4(y)])).filter(r => r.length >= 4));
    // anneau encodé en entiers (1e-4 degré) : [x0, y0, dx1, dy1, dx2, dy2…] ; l'appli le relit avec decodeRing()
    for (const poly of polys) {
      if (!poly.length) continue;
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const [x, y] of poly[0]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      for (let ty = Math.floor(y0 * 4); ty <= Math.floor(y1 * 4); ty++) for (let tx = Math.floor(x0 * 4); tx <= Math.floor(x1 * 4); tx++) {
        const k = `${ty}_${tx}`; if (!tiles.has(k)) tiles.set(k, []);
        tiles.get(k).push({ l, r: remarks.get(rem), g: poly.map(enc), b: [x0, y0, x1, y1] });
      }
    }
  }
  console.log(`page ${s / PAGE + 1}/${Math.ceil(total / PAGE)} : ${got} zones, ${tiles.size} tuiles, ${Math.round((Date.now() - t0) / 1000)} s`);
}
// contrôle minimal : une collecte incomplète ne remplace jamais les tuiles en ligne
if (!total || got < total * 0.98) { console.log('collecte incomplète', got, '/', total); process.exit(1); }

fs.mkdirSync(OUT, { recursive: true });
const rl = [...remarks.keys()];
let biggest = 0, bytes = 0;
for (const [k, arr] of tiles) {
  const body = JSON.stringify({ r: rl, f: arr.map(({ l, r, g }) => ({ l, r, g })) });
  fs.writeFileSync(path.join(OUT, `${k}.json`), body); bytes += body.length; biggest = Math.max(biggest, body.length);
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ maj: new Date().toISOString().slice(0, 10), zones: got, tuiles: tiles.size, source: 'IGN / DGAC, carte des restrictions UAS, Licence Ouverte' }));
for (const [k, n] of [...ignored].sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(n, k);
console.log(`${got} zones (${bad} ignorées), ${tiles.size} tuiles, total ${Math.round(bytes / 1024)} Ko, la plus lourde ${Math.round(biggest / 1024)} Ko, ${Math.round((Date.now() - t0) / 1000)} s`);
