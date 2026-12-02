// Diagnostic (3 déc 2026) : quels extraits Geofabrik existent pour les territoires que le robot osm-lieux doit encore lire ?
// Ne publie rien : HEAD sur chaque adresse candidate.
const C = ['europe/andorra', 'europe/guernsey-jersey', 'europe/isle-of-man', 'australia-oceania/new-caledonia', 'australia-oceania/french-polynesia',
  'australia-oceania/wallis-et-futuna', 'australia-oceania/wallis-and-futuna', 'north-america/saint-pierre-et-miquelon', 'europe/france/saint-pierre-et-miquelon',
  'central-america/saint-barthelemy', 'central-america/saint-martin', 'north-america/saint-martin', 'europe/france/saint-barthelemy', 'europe/france/saint-martin',
  'europe/france/guadeloupe', 'europe/france/reunion', 'australia-oceania', 'central-america', 'north-america'];
for (const p of C) {
  try { const r = await fetch(`https://download.geofabrik.de/${p}-latest.osm.pbf`, { method: 'HEAD', redirect: 'follow' }); console.log(String(r.status).padEnd(4), p, r.headers.get('content-length') ? Math.round(r.headers.get('content-length') / 1048576) + ' Mio' : ''); }
  catch (e) { console.log('ERR ', p, e.message); }
}
// index des sous-régions publiées (pour repérer les bons noms)
try { const j = await (await fetch('https://download.geofabrik.de/index-v1-nogeom.json')).json(); const names = j.features.map(f => f.properties.id + ' ← ' + (f.properties.parent || '')).filter(x => /andorra|guernsey|jersey|caledon|polynes|wallis|miquelon|barth|martin|saint-pierre/.test(x)); console.log(names.join('\n')); } catch (e) { console.log('index illisible', e.message); }
