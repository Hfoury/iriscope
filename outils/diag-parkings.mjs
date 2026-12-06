// Diagnostic parkings (6 déc 2026, demande d'Hervé) : ne publie rien.
// 1) pour chaque commune des zones d'Hervé : parkings OSM (Overpass) et couverture des balises de gabarit, d'interdiction,
//    de tarif/paiement et de recharge ; bornes de recharge posées sur ou contre un parking ;
// 2) jeux data.gouv.fr (tarifs, horodateurs, stationnement) : titre, licence, ressources, date.
const COMMUNES = [['Châteauneuf-du-Faou', '29'], ['Quimper', '29'], ['Albiès', '09'], ['Baden', '56'], ['Briançon', '05'], ['Châteaulin', '29'],
  ['La Ciotat', '13'], ['Rennes', '35'], ['Troyes', '10'], ['Cestas', '33'], ['Saint-Denis', '974'], ['Saint-Pierre', '974'], ['Saint-Paul', '974']];
const OVP = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function overpass(q) {
  for (let round = 0; round < 2; round++) for (const u of OVP) {
    try {
      const r = await fetch(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'iriscope-diag' }, signal: AbortSignal.timeout(60000) });
      if (r.ok) return (await r.json()).elements;
    } catch (e) { /* suivant */ }
    await sleep(2000);
  }
  return null;
}
const dist = (a, b) => { const R = 6371000, p = Math.PI / 180, dl = (b.lat - a.lat) * p, dn = (b.lon - a.lon) * p;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * p) * Math.cos(b.lat * p) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const pt = e => e.type === 'node' ? { lat: e.lat, lon: e.lon } : e.center && { lat: e.center.lat, lon: e.center.lon };
const has = (t, ...k) => k.some(x => t[x] !== undefined);
const tot = {};
for (const [nom, dep] of COMMUNES) {
  let c;
  try {
    const j = await (await fetch(`https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(nom)}&codeDepartement=${dep}&fields=centre,population&boost=population&limit=1`)).json();
    c = j[0] && j[0].centre && j[0].centre.coordinates;
  } catch (e) { /* */ }
  if (!c) { console.log(`\n## ${nom} (${dep}) : commune introuvable`); continue; }
  const [lon, lat] = c;
  const q = `[out:json][timeout:50];(nwr["amenity"="parking"](around:4000,${lat},${lon});nwr["amenity"="charging_station"](around:4000,${lat},${lon});nwr["barrier"="height_restrictor"](around:4000,${lat},${lon}););out center tags;`;
  const els = await overpass(q);
  if (!els) { console.log(`\n## ${nom} (${dep}) : Overpass sans réponse`); continue; }
  const P = els.filter(e => e.tags && e.tags.amenity === 'parking'), B = els.filter(e => e.tags && e.tags.amenity === 'charging_station'), H = els.filter(e => e.tags && e.tags.barrier === 'height_restrictor');
  const pub = P.filter(e => !['private', 'no', 'customers'].includes(e.tags.access) && !['lane', 'street_side', 'on_kerb', 'half_on_kerb', 'layby'].includes(e.tags.parking));
  const n = f => pub.filter(e => f(e.tags)).length;
  const cnt = {
    parkings_osm: P.length, publics_hors_voirie: pub.length, nommes: n(t => t.name), capacite: n(t => t.capacity),
    hauteur_maxheight: n(t => has(t, 'maxheight', 'maxheight:physical')), longueur_maxlength: n(t => has(t, 'maxlength')),
    interdit_ou_permis_camping_car: n(t => has(t, 'motorhome', 'capacity:motorhome', 'motor_vehicle:motorhome')),
    caravanes: n(t => has(t, 'caravans', 'caravan')), poids_lourds_hgv: n(t => has(t, 'hgv', 'capacity:hgv')),
    gratuit_payant_fee: n(t => has(t, 'fee')), tarif_charge: n(t => has(t, 'charge', 'fee:conditional', 'charge:conditional')),
    paiement_payment: n(t => Object.keys(t).some(k => k.startsWith('payment:'))), horaires: n(t => t.opening_hours), pmr: n(t => has(t, 'capacity:disabled')),
    recharge_capacity_charging: n(t => has(t, 'capacity:charging')), barrieres_hauteur_isolees: H.length, bornes_osm: B.length,
  };
  // bornes sur ou contre un parking (moins de 60 m du centre du parking) ou dans un parking nommé par la balise parking
  let sur = 0; const ex = [];
  for (const b of B) { const pb = pt(b); if (!pb) continue; const p = pub.find(e => { const pp = pt(e); return pp && dist(pb, pp) < 60; }); if (p) { sur++; if (ex.length < 2) ex.push(`${b.tags.operator || b.tags.name || 'borne'} @ ${p.tags.name || 'parking'}`); } }
  cnt.bornes_sur_un_parking = sur;
  const bn = f => B.filter(e => f(e.tags)).length;
  cnt.bornes_operator = bn(t => t.operator || t.brand || t.network); cnt.bornes_capacity = bn(t => t.capacity); cnt.bornes_puissance_output = bn(t => Object.keys(t).some(k => /^socket:.*:output$/.test(k)) || t['charging_station:output']);
  cnt.bornes_prises_socket = bn(t => Object.keys(t).some(k => /^socket:[a-z0-9_]+$/.test(k))); cnt.bornes_tesla = bn(t => /tesla/i.test((t.operator || '') + (t.brand || '') + (t.network || '')) || Object.keys(t).some(k => /tesla/.test(k)));
  console.log(`\n## ${nom} (${dep}) centre ${lat.toFixed(4)},${lon.toFixed(4)} rayon 4 km`); console.log(JSON.stringify(cnt)); if (ex.length) console.log('  ex. bornes :', ex.join(' ; '));
  const sample = pub.filter(e => has(e.tags, 'maxheight', 'motorhome', 'caravans', 'hgv', 'maxlength', 'charge', 'payment:cash')).slice(0, 3).map(e => JSON.stringify({ n: e.tags.name, mh: e.tags.maxheight, ml: e.tags.maxlength, mo: e.tags.motorhome, ca: e.tags.caravans, hgv: e.tags.hgv, fee: e.tags.fee, ch: e.tags.charge, op: e.tags.operator }));
  if (sample.length) console.log('  exemples :\n   ' + sample.join('\n   '));
  for (const k in cnt) tot[k] = (tot[k] || 0) + cnt[k];
  await sleep(1500);
}
console.log('\n## TOTAL toutes communes'); console.log(JSON.stringify(tot));

console.log('\n\n=== data.gouv.fr ===');
const seen = new Set();
for (const q of ['stationnement tarifs parkings', 'horodateurs', 'parkings tarifs', 'parking paiement', 'stationnement payant commune application', 'fichier unique national stationnement', 'parkings gabarit hauteur', 'stationnement voirie']) {
  try {
    const r = await fetch(`https://www.data.gouv.fr/api/1/datasets/?q=${encodeURIComponent(q)}&page_size=12`, { signal: AbortSignal.timeout(30000) });
    const j = await r.json();
    for (const d of j.data) { if (seen.has(d.id)) continue; seen.add(d.id);
      console.log(`${d.id} | ${d.title.slice(0, 80)} | ${d.license} | maj ${String(d.last_modified).slice(0, 10)} | ${(d.organization || {}).name || '-'} | ${d.resources.length} res (${[...new Set(d.resources.map(x => x.format))].join(',')})`); }
  } catch (e) { console.log('data.gouv', q, 'ERR', e.message); }
}


console.log('\n\n=== IRVE (bornes de recharge, base consolidée data.gouv.fr) ===');
try {
  const d = await (await fetch('https://www.data.gouv.fr/api/1/datasets/5448d3e0c751df01f85d0572/')).json();
  console.log(d.title, '|', d.license, '| maj', String(d.last_modified).slice(0, 10));
  for (const r of d.resources.slice(0, 12)) console.log(' -', r.title, r.format, r.filesize || '', r.url);
  const res = d.resources.find(r => /consolid/i.test(r.title) && r.format === 'csv' && !/schema|doc/i.test(r.title)) || d.resources.find(r => r.format === 'csv');
  if (res) {
    const txt = await (await fetch(res.url, { signal: AbortSignal.timeout(120000) })).text();
    const lines = txt.split('\n'); const head = lines[0].split(',');
    console.log('Fichier :', res.title, '| lignes', lines.length - 1, '\nColonnes :', head.join(' | '));
    console.log('Exemple :', lines[1] && lines[1].slice(0, 600));
    const col = n => head.findIndex(h => h.replace(/"/g, '') === n);
    const iO = col('nom_operateur'), iP = col('puissance_nominale'), iN = col('nbre_pdc'), iT = ['prise_type_ef', 'prise_type_2', 'prise_type_combo_ccs', 'prise_type_chademo'].map(col), iC = col('code_insee_commune'), iA = col('station_deux_roues');
    console.log('indices', { iO, iP, iN, iT, iC });
    const ops = {}; for (const l of lines.slice(1, 400000)) { const c = l.split(','); const o = (c[iO] || '').replace(/"/g, ''); ops[o] = (ops[o] || 0) + 1; }
    console.log('Opérateurs les plus fréquents :', Object.entries(ops).sort((a, b) => b[1] - a[1]).slice(0, 15).map(x => x.join(':')).join(' ; '));
    console.log('Lignes Tesla :', Object.entries(ops).filter(([k]) => /tesla/i.test(k)).map(x => x.join(':')).join(' ; '));
  }
} catch (e) { console.log('IRVE ERR', e.message); }
