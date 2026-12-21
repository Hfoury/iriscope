// Cueillettes à la ferme (fruits, légumes, fleurs à cueillir soi-même), complément des tuiles « cueillettes » du robot osm-lieux.
// 21 déc 2026 (choix d'Hervé : « Sources libres + Chapeau de Paille ») : OpenStreetMap ne connaît qu'une poignée de fermes balisées
// self_harvesting / pick_your_own ; les fermes nommées « Cueillette de… » sont maintenant prises par osm-lieux (extraits Geofabrik).
// Ce robot ajoute celles de DATAtourisme (base nationale des offices de tourisme, Licence Ouverte 2.0, usage commercial permis, source à citer),
// trouvées par la recherche plein texte de l'API puis triées (nom avec « cueillette » ou phrase claire du type « venez cueillir »).
// Plus d'Overpass ici : il était refusé chaque semaine. Résultat : tuiles d'un quart de degré sur la branche « cueillettes », que l'appli
// réunit avec les tuiles OSM (doublons retirés côté appli).
// Usage : DATATOURISME_KEY=... node outils/cueillettes.mjs <dossier de sortie>
import fs from 'node:fs';
import path from 'node:path';

const KEY = process.env.DATATOURISME_KEY;
if (!KEY) { console.error('Secret DATATOURISME_KEY absent.'); process.exit(2); }
const OUT = process.argv[2] || 'sortie';
const API = 'https://api.datatourisme.fr/v1/placeOfInterest';
const FIELDS = 'uuid,label,type,isLocatedAt.geo,isLocatedAt.address,hasDescription.shortDescription,hasContact.homepage,hasContact.telephone,lastUpdate';
const SEARCHES = ['cueillette', 'autocueillette', 'cueillir', 'cueillez', '"libre cueillette"', '"auto-cueillette"'];
const MIN = 60; // une collecte plus petite ne remplace jamais les tuiles en ligne (le 21 déc : 110)
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fr = v => v == null ? '' : typeof v === 'string' ? v : Array.isArray(v) ? fr(v[0]) : typeof v === 'object' ? fr(v.fr ?? v['@fr'] ?? Object.values(v)[0]) : String(v);
const arr = v => v == null ? [] : Array.isArray(v) ? v : [v];
const clean = (v, n = 160) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n);

async function get(url) {
  for (let k = 0; ; k++) {
    const r = await fetch(url, { headers: { 'X-API-Key': KEY, Accept: 'application/json' } });
    if (r.ok) return r.json();
    const body = (await r.text()).slice(0, 300);
    if ((r.status === 429 || r.status >= 500) && k < 4) { await sleep(5000 * (k + 1)); continue; }
    throw new Error(`HTTP ${r.status} ${body}`);
  }
}

const found = new Map();
for (const s of SEARCHES) {
  let url = `${API}?page_size=100&lang=fr&fields=${encodeURIComponent(FIELDS)}&search=${encodeURIComponent(s)}`, pages = 0, n = 0;
  while (url && pages < 40) {
    const j = await get(url); pages++;
    for (const o of j.objects || []) { n++; if (o.uuid && !found.has(o.uuid)) found.set(o.uuid, o); }
    const next = j.meta?.next;
    url = next ? String(next).replace(/^http:/, 'https:').replace(/([?&])api_key=[^&]*&?/, '$1') : null;
    await sleep(800);
  }
  console.log(`recherche ${s} : ${n} objets, ${pages} pages`);
}

// Tri : une vraie ferme où l'on cueille soi-même. Écartés : restaurants « La Cueillette », hébergements, stages et sorties
// « cueillette de plantes sauvages » ou de champignons, boutiques de tisanes.
const STRICT = /cueillette (à|a) la ferme|libre[- ]cueillette|auto-?cueillette|cueillez[- ]vous[- ]m[eê]me|venez cueillir|cueillir (vous-m[eê]me|soi-m[eê]me|vos|ses)|cueillette (de|des) (fraises|fruits|l[ée]gumes|pommes|framboises|fleurs|tulipes|cerises|myrtilles|potirons|citrouilles|asperges)|cueillette en libre/i;
const NOT = /restaurant|bistrot|champignon|sauvages?\b|aromatiques?\b|[àa] l.assiette|balade|randonn|atelier|stage|sortie nature|cueilleur de|th[ée]s?\b|tisane|herboristerie/i;
const BAD_TYPE = /Restaurant|FoodEstablishment|LodgingBusiness|Accommodation|Library|Course|Tour\b|ReligiousSite|Museum/;
const PROD = [['fraises', /fraise/i], ['framboises', /framboise/i], ['myrtilles', /myrtille/i], ['cerises', /cerise/i], ['pommes', /pomme(?!s? de terre)/i], ['poires', /poire/i],
  ['légumes', /l[ée]gume/i], ['pommes de terre', /pommes? de terre/i], ['tomates', /tomate/i], ['asperges', /asperge/i], ['citrouilles', /citrouille|potiron|courge/i],
  ['fleurs', /fleur/i], ['tulipes', /tulipe/i], ['tournesols', /tournesol/i], ['lavande', /lavande/i], ['petits fruits', /petits fruits|groseille|cassis|m[ûu]re/i]];

const items = [], why = { gardés: 0, nom: 0, phrase: 0, sansPosition: 0, écartés: 0 };
for (const o of found.values()) {
  const label = clean(fr(o.label), 120), desc = arr(o.hasDescription).map(d => fr(d.shortDescription)).join(' ');
  const types = arr(o.type).join(' ');
  const byName = /(^|[^a-zà-ÿ])cueillettes?([^a-zà-ÿ]|$)/i.test(label), byText = STRICT.test(desc);
  if (!(byName || byText) || NOT.test(label) || BAD_TYPE.test(types)) { why.écartés++; continue; }
  const loc = arr(o.isLocatedAt)[0] || {}, geo = loc.geo || {};
  const lat = Number(geo.latitude ?? geo.lat), lon = Number(geo.longitude ?? geo.lon ?? geo.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) { why.sansPosition++; continue; }
  const ad = arr(loc.address)[0] || {};
  const city = fr(ad.hasAddressCity?.label) || clean(ad.addressLocality, 80);
  const street = arr(ad.streetAddress).map(fr).map(x => clean(x, 80)).find(x => /\d|rue|route|chemin|lieu-dit|ferme/i.test(x)) || '';
  const contact = arr(o.hasContact)[0] || {};
  const w = clean(arr(contact.homepage)[0], 200);
  const prod = PROD.filter(([, re]) => re.test(label + ' ' + desc)).map(([p]) => p).slice(0, 5).join(', ');
  items.push({ i: 'dt' + o.uuid, n: label, lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5, p: prod,
    w: /^https?:\/\//.test(w) ? w : '', tel: clean(arr(contact.telephone)[0], 40), h: '', a: clean([street, [ad.postalCode, city].filter(Boolean).join(' ')].filter(Boolean).join(', '), 120), k: 'farm', s: 'dt' });
  why.gardés++; if (byName) why.nom++; else why.phrase++;
}
// même ferme publiée par deux offices de tourisme : un seul point (même nom à moins de 300 m)
const key = x => x.n.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const dedup = [];
for (const it of items) if (!dedup.some(d => key(d) === key(it) && Math.abs(d.lat - it.lat) < 0.003 && Math.abs(d.lon - it.lon) < 0.004)) dedup.push(it);
console.log('tri', JSON.stringify(why), '→', dedup.length, 'après doublons');

if (dedup.length < MIN) { console.log('collecte trop petite', dedup.length); process.exit(1); }
const by = new Map();
for (const it of dedup) { const k = `${Math.floor(it.lat * 4)}_${Math.floor(it.lon * 4)}`; if (!by.has(k)) by.set(k, []); by.get(k).push(it); }
fs.mkdirSync(OUT, { recursive: true });
let biggest = 0;
for (const [k, list] of by) { const b = JSON.stringify({ items: list }); fs.writeFileSync(path.join(OUT, `${k}.json`), b); biggest = Math.max(biggest, b.length); }
const depts = new Set(dedup.map(x => (x.a.match(/\b(\d{5})\b/) || [])[1]?.slice(0, 2)).filter(Boolean));
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ maj: new Date().toISOString().slice(0, 10), lieux: dedup.length, tuiles: by.size, source: 'DATAtourisme (Licence Ouverte 2.0)' }));
console.log(`${dedup.length} cueillettes, ${depts.size} départements, ${by.size} tuiles, la plus lourde ${Math.round(biggest / 1024)} Ko`);
console.log('EXEMPLES\n' + dedup.map(x => `${x.n} · ${x.a} · ${x.p}`).join('\n'));
