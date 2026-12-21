// Diagnostic (ne publie rien) : combien de fermes de cueillette dans DATAtourisme (recherche plein texte) et dans OpenStreetMap (par le nom) ?
const KEY = process.env.DATATOURISME_KEY;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fr = v => v == null ? '' : typeof v === 'string' ? v : Array.isArray(v) ? fr(v[0]) : typeof v === 'object' ? fr(v.fr ?? v['@fr'] ?? Object.values(v)[0]) : String(v);
const arr = v => v == null ? [] : Array.isArray(v) ? v : [v];
async function get(url) {
  for (let k = 0; k < 4; k++) {
    const r = await fetch(url, { headers: { 'X-API-Key': KEY, Accept: 'application/json' } });
    if (r.ok) return r.json();
    if (r.status === 429 || r.status >= 500) { await sleep(4000 * (k + 1)); continue; }
    return { err: r.status + ' ' + (await r.text()).slice(0, 300) };
  }
  return { err: 'trop d\'essais' };
}
const F = 'uuid,label,type,isLocatedAt.address,hasTheme,hasDescription.shortDescription,hasContact.homepage';
const all = new Map(); let firstKeys = null;
async function sweep(name, params) {
  let url = `https://api.datatourisme.fr/v1/placeOfInterest?page_size=100&lang=fr&fields=${F}&${params}`, n = 0, pages = 0;
  while (url && pages < 40) {
    const j = await get(url); pages++;
    if (j.err) { console.log('BALAYAGE', name, 'erreur', j.err); return; }
    if (!firstKeys) { firstKeys = Object.keys(j); console.log('CLES', JSON.stringify(firstKeys), JSON.stringify(j.meta || j.pagination || {}).slice(0, 400)); }
    for (const o of j.objects || []) { n++; if (!all.has(o.uuid)) all.set(o.uuid, { o, via: name }); }
    const next = j.meta?.next || j.next || j.links?.next;
    url = next ? String(next).replace(/^http:/, 'https:').replace(/([?&])api_key=[^&]*&?/, '$1') : null;
    await sleep(800);
  }
  console.log('BALAYAGE', name, n, 'objets,', pages, 'pages');
}
for (const s of ['cueillette', 'autocueillette', 'cueillir', 'cueillez', '"libre cueillette"', '"auto-cueillette"']) await sweep('search=' + s, 'search=' + encodeURIComponent(s));
// tri : vraie ferme de cueillette = « cueill » dans le nom ou la description, et pas un restaurant / sortie nature / champignons
const NOT = /restaurant|champignon|plantes sauvages|balade|randonn|atelier|stage|sortie nature|cueilleur de|thé|tisane/i;
const rows = [];
for (const { o, via } of all.values()) {
  const label = fr(o.label), desc = arr(o.hasDescription).map(d => fr(d.shortDescription)).join(' ');
  const types = arr(o.type).filter(t => !/^(PointOfInterest|PlaceOfInterest|schema:)/.test(t));
  const ad = arr(arr(o.isLocatedAt)[0]?.address)[0] || {}; const dep = ad.hasAddressCity?.isPartOfDepartment?.insee || String(ad.postalCode || '').slice(0, 2);
  const inName = /cueill/i.test(label), inDesc = /cueill|ramass(ez|er) vous|r[ée]coltez vous/i.test(desc);
  const STRICT = /cueillette (à|a) la ferme|libre[- ]cueillette|auto-?cueillette|cueillez[- ]vous[- ]m[eê]me|venez cueillir|cueillir (vous-m[eê]me|soi-m[eê]me|vos|ses)|cueillette (de|des) (fraises|fruits|l[ée]gumes|pommes|framboises|fleurs|tulipes|cerises|myrtilles|potirons|citrouilles|asperges)|cueillette en libre/i;
  const t = types.join(' ');
  const farm = (/cueillette/i.test(label) || STRICT.test(desc)) && !NOT.test(label) && !/Restaurant|FoodEstablishment|LodgingBusiness|Accommodation|Library|Course|Tour|ReligiousSite|Museum/.test(t);
  rows.push({ label, dep, types: types.join(','), inName, inDesc, farm, via });
}
const ok = rows.filter(r => r.farm);
console.log('TOTAL objets distincts', rows.length, '| probables fermes de cueillette', ok.length, '| dont « cueill » dans le nom', ok.filter(r => r.inName).length);
const byDep = {}; for (const r of ok) byDep[r.dep] = (byDep[r.dep] || 0) + 1;
console.log('PAR DEPARTEMENT', Object.keys(byDep).length, 'départements', JSON.stringify(Object.fromEntries(Object.entries(byDep).sort((a, b) => b[1] - a[1]))));
const byType = {}; for (const r of ok) for (const t of r.types.split(',')) byType[t] = (byType[t] || 0) + 1;
console.log('TYPES', JSON.stringify(byType));
console.log('EXEMPLES OUI', ok.slice(0, 60).map(r => `${r.label} (${r.dep})`).join(' | '));
console.log('EXEMPLES ECARTES', rows.filter(r => !r.farm).slice(0, 40).map(r => `${r.label} (${r.dep}) [${r.types}]`).join(' | '));
// OpenStreetMap par le nom
const Q = '[out:json][timeout:170];(nwr["name"~"[Cc]ueillette"](41.2,-5.3,51.2,9.7);nwr["pick_your_own"="yes"](41.2,-5.3,51.2,9.7);nwr["self_harvesting"="yes"](41.2,-5.3,51.2,9.7););out tags;';
for (const srv of ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']) {
  try {
    const r = await fetch(srv, { method: 'POST', body: 'data=' + encodeURIComponent(Q), headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'IriScope-diagnostic/1.0', Accept: 'application/json' } });
    if (!r.ok) { console.log('OSM', srv, r.status, (await r.text()).slice(0, 200)); await sleep(20000); continue; }
    const j = await r.json(); const els = j.elements || [];
    const nm = els.filter(e => /cueillette/i.test(e.tags?.name || ''));
    const kinds = {}; for (const e of nm) { const k = ['shop', 'amenity', 'landuse', 'place', 'tourism', 'craft', 'leisure', 'highway'].find(x => e.tags[x]); const v = k ? k + '=' + e.tags[k] : 'autre'; kinds[v] = (kinds[v] || 0) + 1; }
    console.log('OSM total', els.length, 'nom cueillette', nm.length, 'pick_your_own', els.filter(e => e.tags?.pick_your_own).length, 'self_harvesting', els.filter(e => e.tags?.self_harvesting).length);
    console.log('OSM sortes', JSON.stringify(kinds));
    console.log('OSM exemples', nm.slice(0, 50).map(e => e.tags.name + ' (' + (e.tags['addr:city'] || '') + ')').join(' | '));
    break;
  } catch (e) { console.log('OSM', srv, String(e)); }
}
