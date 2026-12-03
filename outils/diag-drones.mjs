// Diagnostic : valeurs de « limite » et requête par zone (IGN drones). Ne publie rien.
const U = 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=' + encodeURIComponent('TRANSPORTS.DRONES.RESTRICTIONS:carte_restriction_drones_lf') + '&OUTPUTFORMAT=application/json';
const cnt = {}; let bytes = 0;
for (let s = 0; s < 89737; s += 6000) {
  const t0 = Date.now(); const t = await (await fetch(U + `&COUNT=200&STARTINDEX=${s}`)).text(); bytes += t.length;
  for (const f of JSON.parse(t).features) { const k = f.properties.limite + ' | ' + (f.properties.remarque || '').slice(0, 70); cnt[k] = (cnt[k] || 0) + 1; }
  if (!s) console.log('200 objets :', t.length, 'octets', Date.now() - t0, 'ms');
}
console.log(Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 25));
for (const [n, b] of [['lat,lon', '48.20,-4.60,48.30,-4.40'], ['lon,lat', '-4.60,48.20,-4.40,48.30']]) {
  const c = await (await fetch(U + `&BBOX=${b},EPSG:4326`)).json().catch(e => ({ features: [], e: e.message }));
  console.log('Crozon', n, c.features.length, c.e || '');
  for (const f of c.features.slice(0, 8)) console.log(JSON.stringify(f.properties));
}
