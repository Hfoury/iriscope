// Diagnostic (ne publie rien) : combien de fermes de cueillette dans DATAtourisme et dans OpenStreetMap (par le nom) ?
const KEY = process.env.DATATOURISME_KEY;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, h = {}) {
  try { const r = await fetch(url, { headers: { 'X-API-Key': KEY, Accept: 'application/json', ...h } }); const t = await r.text(); return { s: r.status, t }; }
  catch (e) { return { s: 0, t: String(e) }; }
}
const fr = v => v == null ? '' : typeof v === 'string' ? v : Array.isArray(v) ? fr(v[0]) : typeof v === 'object' ? fr(v.fr ?? v['@fr'] ?? Object.values(v)[0]) : String(v);
// 1. paramètres du point placeOfInterest
const o = await get('https://api.datatourisme.fr/v1/openapi.json');
try {
  const j = JSON.parse(o.t);
  for (const [p, d] of Object.entries(j.paths || {})) if (/placeOfInterest$|catalog$|^\/v1\/?$/.test(p)) console.log('PATH', p, JSON.stringify((d.get || {}).parameters || []).slice(0, 1500));
  const s = JSON.stringify(j); for (const w of ['like', 'search', 'contains', 'regex', 'match', 'text']) console.log('openapi mot', w, (s.match(new RegExp(w, 'gi')) || []).length);
  const i = s.indexOf('filters'); console.log('FILTERS DOC', s.slice(i, i + 2500));
} catch { console.log('openapi', o.s, o.t.slice(0, 300)); }
// 2. essais de filtres texte
const F = 'uuid,label,type,isLocatedAt.address,hasTheme';
const tries = ['label[like]=cueillette', 'label[like]=*cueillette*', 'label[contains]=cueillette', 'label[regex]=ueillette', 'hasDescription.shortDescription[like]=cueillette'];
for (const f of tries) {
  const r = await get(`https://api.datatourisme.fr/v1/placeOfInterest?page_size=5&lang=fr&fields=${F}&filters=${encodeURIComponent(f)}`);
  console.log('ESSAI', f, r.s, r.t.slice(0, 600)); await sleep(1500);
}
for (const q of ['q=cueillette', 'search=cueillette', 'query=cueillette']) {
  const r = await get(`https://api.datatourisme.fr/v1/placeOfInterest?page_size=5&lang=fr&fields=${F}&${q}`);
  console.log('ESSAI', q, r.s, r.t.slice(0, 600)); await sleep(1500);
}
// 3. OpenStreetMap par le nom (une seule requête, cadre Hexagone + Corse)
const Q = '[out:json][timeout:170];(nwr["name"~"[Cc]ueillette|[Aa]uto-?cueillette|[Ll]ibre[- ]cueillette"](41.2,-5.3,51.2,9.7);nwr["pick_your_own"="yes"](41.2,-5.3,51.2,9.7);nwr["self_harvesting"="yes"](41.2,-5.3,51.2,9.7););out tags;';
for (const srv of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']) {
  try {
    const r = await fetch(srv, { method: 'POST', body: 'data=' + encodeURIComponent(Q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    if (!r.ok) { console.log('OSM', srv, r.status); continue; }
    const j = await r.json(); const els = j.elements || [];
    const tag = k => els.filter(e => e.tags && e.tags[k]).length;
    const nm = els.filter(e => /cueillette/i.test(e.tags?.name || ''));
    const kinds = {}; for (const e of nm) { const k = ['shop', 'amenity', 'landuse', 'place', 'tourism', 'craft', 'leisure', 'highway'].find(x => e.tags[x]); const v = k ? k + '=' + e.tags[k] : 'autre'; kinds[v] = (kinds[v] || 0) + 1; }
    console.log('OSM total', els.length, 'nom cueillette', nm.length, 'pick_your_own', tag('pick_your_own'), 'self_harvesting', tag('self_harvesting'));
    console.log('OSM sortes', JSON.stringify(kinds));
    console.log('OSM exemples', nm.slice(0, 40).map(e => e.tags.name + ' (' + (e.tags['addr:city'] || '') + ')').join(' | '));
    break;
  } catch (e) { console.log('OSM', srv, String(e)); }
}
