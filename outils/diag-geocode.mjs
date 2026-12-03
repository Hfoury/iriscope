// Diagnostic : cherche les coordonnées d'un lieu (BAN, OpenStreetMap) ; ne publie rien.
const qs = ['Maison des associations Marcel Beaufour Vernon', 'Espace Marcel Beaufour Vernon 27200', 'Place Marcel Beaufour Vernon'];
const get = async u => { try { return await (await fetch(u, { headers: { 'User-Agent': 'IriScope-diag/1.0' } })).json(); } catch (e) { return { erreur: e.message }; } };
for (const q of qs) {
  const b = await get(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(q)}&limit=2`);
  console.log('BAN', q, JSON.stringify((b.features || []).map(f => [f.properties.label, f.geometry.coordinates.slice().reverse().join(',')])));
  const n = await get(`https://nominatim.openstreetmap.org/search?format=json&limit=3&q=${encodeURIComponent(q)}`);
  console.log('OSM', q, JSON.stringify(Array.isArray(n) ? n.map(x => [x.display_name.slice(0, 90), x.lat + ',' + x.lon]) : n));
}
const o = await get('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent('[out:json][timeout:25];(nwr["name"~"Beaufour",i](48.98,1.38,49.18,1.60););out center 10;'));
console.log('OVP', JSON.stringify((o.elements || []).map(e => [e.tags && e.tags.name, e.lat || (e.center && e.center.lat), e.lon || (e.center && e.center.lon)])));
