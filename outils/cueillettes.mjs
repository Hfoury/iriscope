// Cueillettes à la ferme (fruits, légumes, fleurs à cueillir soi-même) : OpenStreetMap, balises self_harvesting=yes et pick_your_own=yes.
// Lues UNE fois par semaine, secteur par secteur (le robot réessaie : Overpass est souvent saturé), découpées en tuiles d'un quart de degré et publiées
// sur la branche « cueillettes ». L'appli ne lit JAMAIS Overpass pour cette rubrique. ODbL : © les contributeurs d'OpenStreetMap.
// Usage : node outils/cueillettes.mjs <dossier de sortie>
import fs from 'node:fs';
import path from 'node:path';
const OUT = process.argv[2] || 'sortie';
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
// 21 déc 2026 (Hervé : « plusieurs secteurs concaténés plutôt que la France entière ») : la demande « toute la France d'un coup » était refusée
// chaque semaine (serveurs saturés, 502/504). On demande maintenant secteur par secteur (cadres de 2 à 3 degrés, plus l'outre-mer), on patiente
// entre deux demandes, et on assemble. Si un secteur manque encore après tous les essais, rien n'est publié (jamais de liste à trous).
const BOXES = [];
for (let la = 41; la < 51.5; la += 2.5) for (let lo = -5.5; lo < 9.8; lo += 3.1) BOXES.push([la, lo, Math.min(51.5, la + 2.5), Math.min(9.9, lo + 3.1)]);
BOXES.push([-21.5, 55.1, -20.8, 55.9], [14.3, -61.3, 14.95, -60.7], [15.8, -61.9, 16.6, -60.9], [2.0, -54.7, 5.9, -51.5], [-13.1, 44.9, -12.6, 45.4], [17.8, -63.2, 18.2, -62.7], [46.7, -56.5, 47.2, -56.0]);
const Q = b => `[out:json][timeout:90];(nwr["self_harvesting"="yes"](${b});nwr["pick_your_own"="yes"](${b});nwr["self_harvest"="yes"](${b}););out center tags;`;
const wait = ms => new Promise(r => setTimeout(r, ms));
async function sector(b, n) {
  for (let t = 0; t < 7; t++) {
    const u = SERVERS[(t + n) % SERVERS.length];
    try {
      const r = await fetch(u, { method: 'POST', body: 'data=' + encodeURIComponent(Q(b.join(','))), headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Iriscope/1.0 (https://iriscope-app.fr ; cueillettes hebdomadaires)' }, signal: AbortSignal.timeout(120000) });
      if (r.ok) { const j = await r.json(); if (j.elements) return j.elements; }
      console.log('secteur', n, u, r.status);
    } catch (e) { console.log('secteur', n, u, e.message); }
    await wait(20000 * (t + 1));
  }
  throw new Error(`secteur ${n} (${b.join(',')}) sans réponse`);
}
async function overpass() {
  const all = [];
  for (let n = 0; n < BOXES.length; n++) { const e = await sector(BOXES[n], n); console.log('secteur', n, BOXES[n].join(','), e.length); all.push(...e); await wait(4000); }
  return all;
}
const clean = (v, n = 160) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n);
const web = t => { const w = clean(t.website || t['contact:website'] || t.url, 200); return /^https?:\/\//.test(w) ? w : (w ? 'https://' + w : ''); };
const els = await overpass();
console.log('éléments :', els.length);
const items = [], seen = new Set();
for (const e of els) {
  const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon; if (lat == null) continue;
  const t = e.tags || {}; const id = e.type[0] + e.id; if (seen.has(id)) continue; seen.add(id);
  const prod = clean(t.produce || t['pick_your_own:produce'] || t.crop || t['self_harvesting:produce'] || t.products || '', 120);
  const addr = [t['addr:housenumber'], t['addr:street'], t['addr:postcode'], t['addr:city']].filter(Boolean).join(' ');
  items.push({ i: id, n: clean(t.name || t.operator || t.brand || ''), lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5, p: prod, w: web(t), tel: clean(t.phone || t['contact:phone'], 40), h: clean(t.opening_hours, 160), a: clean(addr, 120), k: clean(t.shop || t.amenity || t.landuse || t.craft || t.tourism, 30) });
}
const by = new Map();
for (const it of items) { const k = `${Math.floor(it.lat * 4)}_${Math.floor(it.lon * 4)}`; if (!by.has(k)) by.set(k, []); by.get(k).push(it); }
// contrôle minimal : une collecte presque vide ne remplace jamais les tuiles en ligne
if (items.length < 50) { console.log('collecte trop petite', items.length); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
let biggest = 0;
for (const [k, arr] of by) { const b = JSON.stringify({ items: arr }); fs.writeFileSync(path.join(OUT, `${k}.json`), b); biggest = Math.max(biggest, b.length); }
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ maj: new Date().toISOString().slice(0, 10), lieux: items.length, tuiles: by.size, source: "OpenStreetMap (ODbL), © les contributeurs d'OpenStreetMap" }));
const named = items.filter(x => x.n).length, withP = items.filter(x => x.p).length, withW = items.filter(x => x.w).length;
console.log(`${items.length} cueillettes (${named} avec nom, ${withP} avec produits, ${withW} avec site), ${by.size} tuiles, la plus lourde ${Math.round(biggest / 1024)} Ko`);
