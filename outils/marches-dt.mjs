// Marchés publiés par les offices de tourisme dans DATAtourisme (Licence Ouverte 2.0, usage commercial permis, source à citer).
// 22 déc 2026 (Hervé : « des sources valables », vérifier commune par commune) : relevé brut de TOUS les marchés de type Market,
// avec leurs jours (appliesOnDay), heures, description, date de mise à jour et office qui publie. Le tri et la comparaison
// avec les tuiles osm/marches se font ensuite hors du robot.
// Usage : DATATOURISME_KEY=... node outils/marches-dt.mjs <dossier de sortie>
import fs from 'node:fs';
import path from 'node:path';

const KEY = process.env.DATATOURISME_KEY;
if (!KEY) { console.error('Secret DATATOURISME_KEY absent.'); process.exit(2); }
const OUT = process.argv[2] || 'sortie';
const API = 'https://api.datatourisme.fr/v1/entertainmentAndEvent';
const FIELDS = 'uuid,label,type,isLocatedAt,takesPlaceAt,hasDescription,hasContact,lastUpdate,hasBeenCreatedBy,hasBeenPublishedBy';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url) {
  for (let k = 0; ; k++) {
    const r = await fetch(url, { headers: { 'X-API-Key': KEY, Accept: 'application/json' } });
    if (r.ok) return r.json();
    const body = (await r.text()).slice(0, 300);
    if ((r.status === 429 || r.status >= 500) && k < 4) { await sleep(5000 * (k + 1)); continue; }
    throw new Error(`HTTP ${r.status} ${body}`);
  }
}
const build = (q) => { const u = new URL(API); u.searchParams.set('page_size', '100'); u.searchParams.set('lang', 'fr'); u.searchParams.set('fields', FIELDS); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v); return u.toString(); };

// syntaxe du filtre de type : on essaie, on garde la première qui répond avec des marchés
const TRIES = [{ filters: 'type[in]=Market' }, { filters: 'type=Market' }, { filters: 'type[eq]=Market' }, { type: 'Market' }, { search: 'marché' }];
let start = null;
for (const q of TRIES) {
  try {
    const j = await get(build(q));
    const n = (j.objects || []).filter(o => [].concat(o.type || []).includes('Market')).length;
    console.log('essai', JSON.stringify(q), 'total', j.meta?.total, 'marchés page 1', n, '/', (j.objects || []).length);
    if (n >= 50 && !start) start = { q, j };
  } catch (e) { console.log('essai', JSON.stringify(q), 'refusé', e.message); }
  await sleep(800);
}
if (!start) { console.error('aucune syntaxe ne donne de marchés'); process.exit(1); }
const all = new Map();
let page = start.j, req = 1;
while (page) {
  for (const o of page.objects || []) if ([].concat(o.type || []).includes('Market') && o.uuid) all.set(o.uuid, o);
  const next = page.meta?.next;
  if (!next || req >= 900) break;
  await sleep(300);
  page = await get(String(next).replace(/^http:/, 'https:').replace(/([?&])api_key=[^&]*&?/, '$1')); req++;
  if (req % 25 === 0) console.log(req, 'requêtes,', all.size, 'marchés');
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'marches-dt-brut.json'), JSON.stringify([...all.values()]));
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ maj: new Date().toISOString(), marches: all.size, requetes: req, syntaxe: start.q }));
console.log('FIN', all.size, 'marchés,', req, 'requêtes');
console.log('EXEMPLE', JSON.stringify([...all.values()][0], null, 1).slice(0, 3000));
