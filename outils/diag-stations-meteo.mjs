// Mesure en lecture seule (5 déc 2026) : liste officielle des stations Météo-France (data.gouv.fr) et distance de quelques zones à la station la plus proche.
// Ne publie rien, n'écrit rien. Usage : node outils/diag-stations-meteo.mjs
const DS = '67792c7d376ab98b62b5a83f';
const J = async (u) => { const r = await fetch(u, { headers: { 'User-Agent': 'iriscope-diag' } }); if (!r.ok) throw new Error(u + ' HTTP ' + r.status); return r; };
const km = (a, b, c, d) => { const R = 6371, p = Math.PI / 180, x = (c - a) * p, y = (d - b) * p; const h = Math.sin(x / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin(y / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const PTS = { 'Châteauneuf-du-Faou': [48.19, -3.82], Quimper: [47.996, -4.102], Châteaulin: [48.19, -4.09], Baden: [47.62, -2.92], Albiès: [42.76, 1.6], Briançon: [44.9, 6.64], 'La Ciotat': [43.17, 5.6], Rennes: [48.11, -1.68], Troyes: [48.3, 4.08], Cestas: [44.75, -0.68], 'Saint-Denis (974)': [-20.88, 55.45], 'Saint-Pierre (974)': [-21.34, 55.48], 'Saint-Paul (974)': [-21.01, 55.27], 'Cilaos (974)': [-21.13, 55.47], 'Fort-de-France': [14.6, -61.07], Cayenne: [4.93, -52.33] };
const ds = await (await J(`https://www.data.gouv.fr/api/1/datasets/${DS}/`)).json();
console.log('Jeu :', ds.title, '| licence', ds.license, '| maj', ds.last_modified);
for (const r of ds.resources || []) console.log(' -', r.title, '|', r.format, '|', r.filesize, 'o |', r.url);
// observations : quels jeux existent ?
try { const s = await (await J('https://www.data.gouv.fr/api/1/datasets/?q=observations%20meteo-france%20stations&organization=534fff75a3a7292c64a77de4&page_size=10')).json(); console.log('\nJeux Météo-France « observations » :'); for (const d of s.data || []) console.log(' -', d.title, '|', d.id, '| maj', d.last_modified); } catch (e) { console.log('recherche observations :', e.message); }
// liste des stations
const res = (ds.resources || []).find(r => /csv|json|geojson/i.test(r.format || '') ) || (ds.resources || [])[0];
if (!res) { console.log('aucune ressource'); process.exit(0); }
const txt = await (await J(res.url)).text();
console.log('\nRessource lue :', res.title, txt.length, 'caractères');
console.log(txt.slice(0, 400));
let rows = [];
if (/^\s*[\[{]/.test(txt)) { const j = JSON.parse(txt); const arr = Array.isArray(j) ? j : (j.features || j.data || []); rows = arr.map(x => x.properties || x); }
else { const lines = txt.split(/\r?\n/).filter(Boolean); const sep = lines[0].includes(';') ? ';' : ','; const h = lines[0].split(sep).map(s => s.replace(/"/g, '').trim()); rows = lines.slice(1).map(l => { const c = l.split(sep); const o = {}; h.forEach((k, i) => o[k] = (c[i] || '').replace(/"/g, '').trim()); return o; }); }
const keys = rows[0] ? Object.keys(rows[0]) : [];
console.log('\nColonnes :', keys.join(' | '), '| lignes :', rows.length);
const kl = keys.find(k => /^lat(itude)?$/i.test(k)), ko = keys.find(k => /^lon(gitude)?$/i.test(k)), kn = keys.find(k => /nom|name|usuel/i.test(k)), kc = keys.find(k => /fin|close|ferm|date_fin/i.test(k));
if (!kl || !ko) { console.log('pas de latitude/longitude reconnues'); process.exit(0); }
const OPEN = r => String(r.is_open || 'true') === 'true' && String(r.is_public || 'true') === 'true';
const st = rows.filter(OPEN).map(r => ({ n: r[kn] || '', la: parseFloat(String(r[kl]).replace(',', '.')), lo: parseFloat(String(r[ko]).replace(',', '.')), fin: kc ? r[kc] : '', h: String(r.is_hourly) === 'true', m: String(r.is_minutely) === 'true' })).filter(s => isFinite(s.la) && isFinite(s.lo));
console.log('Stations avec coordonnées :', st.length);
console.log('Ouvertes et publiques :', st.length, '| horaires :', st.filter(s => s.h).length, '| à la minute :', st.filter(s => s.m).length);
const H = st.filter(s => s.h);
console.log('\nStation horaire la plus proche :');
for (const [n, [la, lo]] of Object.entries(PTS)) { let b = null, d = 1e9; for (const s of H) { const x = km(la, lo, s.la, s.lo); if (x < d) { d = x; b = s; } } console.log(` ${n} : ${d.toFixed(1)} km (${b ? b.n : '?'})`); }
