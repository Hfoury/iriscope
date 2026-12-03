// Diagnostic : carte officielle des restrictions drones (IGN/DGAC). Ne publie rien.
const U = 'https://data.geopf.fr/wfs/ows';
async function get(u, n = 1500) {
  const t0 = Date.now();
  try {
    const r = await fetch(u, { headers: { 'User-Agent': 'IriScope-diag' } });
    const t = await r.text();
    console.log(`\n== ${u}\n${r.status} ${r.headers.get('content-type')} ${t.length} octets en ${Date.now() - t0} ms`);
    console.log(t.slice(0, n));
    return t;
  } catch (e) { console.log('ERREUR', u, e.message); }
}
const cap = await get(`${U}?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetCapabilities`, 200);
const names = [...(cap || '').matchAll(/<Name>([^<]*(?:DRONE|UAS)[^<]*)<\/Name>/gi)].map(m => m[1]);
console.log('\nCouches drones :', names);
for (const n of names.slice(0, 4)) {
  await get(`${U}?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=${encodeURIComponent(n)}&COUNT=2&OUTPUTFORMAT=application/json`, 2500);
  await get(`${U}?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=${encodeURIComponent(n)}&RESULTTYPE=hits`, 400);
}
