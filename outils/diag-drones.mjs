// Diagnostic : propriétés et volume de la carte des restrictions drones (IGN). Ne publie rien.
const U = 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=' + encodeURIComponent('TRANSPORTS.DRONES.RESTRICTIONS:carte_restriction_drones_lf');
const hits = await (await fetch(U + '&RESULTTYPE=hits')).text();
console.log('hits:', hits.match(/numberMatched="(\d+)"/)?.[1], hits.match(/numberReturned="(\d+)"/)?.[1]);
const j = await (await fetch(U + '&COUNT=300&OUTPUTFORMAT=application/json')).json();
console.log('reçus', j.features.length);
console.log('propriétés 1re :', JSON.stringify(j.features[0].properties));
const cnt = {};
for (const f of j.features) { const k = JSON.stringify([f.properties.limite_alti_m ?? f.properties.limite, f.properties.restriction, f.properties.type]); cnt[k] = (cnt[k] || 0) + 1; }
console.log(Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 15));
// Crozon (BBOX lat,lon pour WFS 2.0 en EPSG:4326)
const c = await (await fetch(U + '&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326&BBOX=48.20,-4.60,48.30,-4.40,EPSG:4326')).json();
console.log('Crozon :', c.features.length);
for (const f of c.features.slice(0, 12)) console.log(JSON.stringify(f.properties));
