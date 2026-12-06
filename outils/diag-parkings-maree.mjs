// Diagnostic (6 déc 2026, Hervé) : parkings submersibles à marée haute (ex. Poulafret, Kérity, Paimpol). Ne publie rien.
const OVP = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function ovp(q) { for (let i = 0; i < 2; i++) for (const u of OVP) { try { const r = await fetch(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'iriscope-diag' }, signal: AbortSignal.timeout(120000) }); if (r.ok) return (await r.json()).elements; } catch (e) { } await sleep(2000); } return null; }
const show = e => `${e.type}/${e.id} ${JSON.stringify(e.tags)}`.slice(0, 700);
console.log('=== 1) Tous les parkings à moins de 2 km de Poulafret (Paimpol) avec leurs balises ===');
let r = await ovp('[out:json][timeout:60];(nwr["amenity"="parking"](around:2000,48.7770,-3.0390););out center tags;');
console.log(r ? r.length + ' parkings' : 'Overpass sans réponse'); (r || []).filter(e => /poulafr|k[ée]rity|port|plage|cale/i.test(JSON.stringify(e.tags)) || e.tags.fee).slice(0, 12).forEach(e => console.log(' ', show(e)));
console.log('\n=== 2) Parkings OSM dont les balises parlent de marée / submersion / inondation (par région littorale) ===');
const REG = ['Bretagne', 'Normandie', 'Pays de la Loire', 'Nouvelle-Aquitaine', 'Occitanie', "Provence-Alpes-Côte d'Azur", 'Hauts-de-France', 'Corse'];
const tot = [];
for (const g of REG) {
  const q = `[out:json][timeout:180];area["name"="${g}"]["boundary"="administrative"]["admin_level"="4"]->.a;nwr["amenity"="parking"](area.a)[~"^(flood_prone|tidal|description|note|inscription|warning|name|access:conditional|description:fr|note:fr)$"~"mar[ée]e|submers|immerg|inond|tidal|flood|[Cc]oefficient|grande?s? mar|recouvr|couvert par"];out center tags;`;
  const e = await ovp(q); if (!e) { console.log(g, ': Overpass sans réponse'); continue; }
  console.log(`${g} : ${e.length} parkings`); e.slice(0, 15).forEach(x => console.log('  ', show(x))); tot.push(...e); await sleep(2000);
}
console.log('TOTAL balises marée/submersion :', tot.length);
console.log('\n=== 3) Géorisques (API) : risque submersion pour Paimpol 22162 ===');
for (const u of ['https://georisques.gouv.fr/api/v1/gaspar/risques?code_insee=22162', 'https://georisques.gouv.fr/api/v1/gaspar/azi?code_insee=22162&page=1&page_size=5', 'https://georisques.gouv.fr/api/v1/gaspar/pprn?code_insee=22162']) {
  try { const x = await fetch(u, { signal: AbortSignal.timeout(30000) }); console.log(x.status, u, (await x.text()).slice(0, 900)); } catch (e) { console.log('ERR', u, e.message); }
}
console.log('\n=== 4) data.gouv.fr : jeux sur la submersion marine / inondations (zonage) ===');
for (const q of ['submersion marine zones basses', 'plan de prévention des risques littoraux Côtes-d Armor', 'parking inondable marée']) {
  try { const j = await (await fetch(`https://www.data.gouv.fr/api/1/datasets/?q=${encodeURIComponent(q)}&page_size=8`)).json(); console.log('-', q); j.data.forEach(d => console.log(`  ${d.id} | ${d.title.slice(0, 80)} | ${d.license} | ${String(d.last_modified).slice(0, 10)} | ${(d.resources.map(x => x.format).filter((v, i, a) => a.indexOf(v) === i)).join(',')}`)); } catch (e) { console.log('ERR', q, e.message); }
}
