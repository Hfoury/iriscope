// Diagnostic manuel (25 déc 2026) : combien de temps et de poids coûte chaque source lue par l'appli pendant la mise à jour des données.
// Sert à juger des corrections de vitesse (zones nombreuses) avant de les coder : durée par demande, poids des réponses, variantes de demande.
// Villes d'exemple seulement. N'écrit rien, ne publie rien.
const UA = { Accept: 'application/json, text/xml, application/xml, */*' };
const now = new Date(), day = d => d.toISOString().slice(0, 10), horizon = new Date(now.getTime() + 14 * 86400000);
const ZONES = [['Quimper', 47.996, -4.102, 10], ['Rennes', 48.11, -1.68, 15], ['Vannes', 47.658, -2.76, 20], ['Brest', 48.39, -4.486, 20], ['Nantes', 47.218, -1.553, 15],
  ['Lyon', 45.764, 4.8357, 15], ['Lille', 50.629, 3.057, 15], ['Bordeaux', 44.837, -0.579, 20], ['Toulouse', 43.604, 1.444, 20], ['Strasbourg', 48.573, 7.752, 20],
  ['Grenoble', 45.188, 5.724, 30], ['Carhaix-Plouguer', 48.276, -3.573, 20], ['Fort-de-France', 14.6, -61.07, 20], ['Saint-Denis', -20.882, 55.45, 30]];
async function hit(url, ms = 25000, headers = UA) {
  const t0 = Date.now();
  try { const r = await fetch(url, { headers, signal: AbortSignal.timeout(ms) }); const body = await r.text(); return { ok: r.ok, status: r.status, ms: Date.now() - t0, bytes: Buffer.byteLength(body), body, enc: r.headers.get('content-encoding') || '', len: r.headers.get('content-length') || '' }; }
  catch (e) { return { ok: false, status: 0, ms: Date.now() - t0, bytes: 0, body: '', err: `${e.message} ${e.cause ? e.cause.code || '' : ''}` }; }
}
// file d'attente : au plus n demandes à la fois (le téléphone Android n'en laisse partir que 5 par serveur)
async function pool(urls, n, ms) {
  const out = new Array(urls.length); let k = 0; const t0 = Date.now();
  await Promise.all(Array.from({ length: Math.min(n, urls.length) }, async () => { while (k < urls.length) { const i = k++; out[i] = await hit(urls[i], ms); } }));
  return { total: Date.now() - t0, out };
}
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const stat = l => `médiane ${med(l.map(x => x.ms))} ms, pire ${Math.max(...l.map(x => x.ms))} ms, statuts ${[...new Set(l.map(x => x.status))].join('/')}`;
const ko = n => `${Math.round(n / 1024)} ko`;
const title = t => console.log(`\n===== ${t} =====`);
const PART = process.argv[2] || 'tout', want = p => PART === 'tout' || PART === p;

if (want('geo')) {
  title('1. geo.api.gouv.fr (département d\'un point, communes d\'un département)');
  const pts = [];
  for (const [, la, lo, km] of ZONES) for (const deg of [0, 45, 90, 135, 180, 225, 270, 315]) { const r = deg * Math.PI / 180; pts.push([la + (km * 0.9 * Math.cos(r)) / 111, lo + (km * 0.9 * Math.sin(r)) / (111 * Math.max(0.2, Math.cos(la * Math.PI / 180)))]); }
  const url = ([a, b]) => `https://geo.api.gouv.fr/communes?lat=${a.toFixed(4)}&lon=${b.toFixed(4)}&fields=departement&limit=1`;
  const seq = []; for (const p of pts.slice(0, 10)) seq.push(await hit(url(p), 8000));
  console.log(`10 demandes à la suite : ${stat(seq)}`);
  const p5 = await pool(pts.map(url), 5, 8000);
  console.log(`${pts.length} demandes, 5 à la fois : ${p5.total} ms au total ; ${stat(p5.out)}`);
  const p20 = await pool(pts.map(p => url([p[0] + 0.001, p[1]])), 20, 8000);
  console.log(`${pts.length} demandes, 20 à la fois : ${p20.total} ms au total ; ${stat(p20.out)}`);
  const one = await hit('https://geo.api.gouv.fr/communes?lat=47.996&lon=-4.102&fields=code,nom,codeDepartement,departement&format=json');
  console.log(`une demande « tout en un » (code, département) : HTTP ${one.status}, ${one.ms} ms, ${one.body.slice(0, 200)}`);
  for (const d of ['29', '35', '69', '972']) { const r = await hit(`https://geo.api.gouv.fr/departements/${d}/communes?fields=nom,centre&format=json`); let n = 0; try { n = JSON.parse(r.body).length; } catch (e) { /* */ } console.log(`communes du département ${d} : HTTP ${r.status}, ${r.ms} ms, ${ko(r.bytes)}, ${n} communes, compression « ${r.enc} »`); }
}

const ODS = 'https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/evenements-publics-openagenda';
const SELECT = ['uid', 'slug', 'canonicalurl', 'title_fr', 'description_fr', 'keywords_fr', 'conditions_fr', 'timings', 'firstdate_begin', 'firstdate_end', 'lastdate_begin', 'lastdate_end', 'location_coordinates', 'location_name', 'location_city', 'location_postalcode', 'originagenda_title'];
if (want('agenda')) {
  title('2. Agenda public (OpenAgenda sur Opendatasoft) : pages, poids, variantes');
  let shown = false;
  for (const [name, la, lo, km] of ZONES.slice(0, 6)) {
    const geo = `within_distance(location_coordinates, geom'POINT(${lo} ${la})', ${Math.ceil(2 * km)}km)`;
    const where = `${geo} AND lastdate_end >= date'${day(now)}' AND firstdate_begin <= date'${day(horizon)}'`;
    const page = (o, extra = '') => `${ODS}/records?limit=100&offset=${o}&order_by=firstdate_begin&where=${encodeURIComponent(where)}${extra}`;
    const p0 = await hit(page(0)); let j0 = {}; try { j0 = JSON.parse(p0.body); } catch (e) { /* */ }
    const total = j0.total_count;
    if (!shown && j0.results && j0.results[0]) { shown = true; const rec = j0.results[0]; console.log(`champs d'une fiche (${Object.keys(rec).length}) : ${Object.keys(rec).join(', ')}`);
      console.log(`poids par champ sur la première page : ${Object.keys(rec).map(k => [k, j0.results.reduce((n, x) => n + JSON.stringify(x[k] ?? null).length, 0)]).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${k} ${ko(n)}`).join(', ')}`); }
    const rest = await pool([page(100), page(200)], 2);
    console.log(`${name} (cercle de ${2 * km} km, ${total} fiches) : page 1 = ${p0.ms} ms, ${ko(p0.bytes)} (HTTP ${p0.status}, compression « ${p0.enc} ») ; pages 2 et 3 ensemble = ${rest.total} ms, ${rest.out.map(x => ko(x.bytes)).join(' + ')}`);
    const sel = await hit(page(0, `&select=${encodeURIComponent(SELECT.join(','))}`));
    let js = {}; try { js = JSON.parse(sel.body); } catch (e) { /* */ }
    const same = (js.results || []).length === (j0.results || []).length && (js.results || []).every((x, i) => x.uid === j0.results[i].uid);
    console.log(`   avec la liste des champs utiles : HTTP ${sel.status}, ${sel.ms} ms, ${ko(sel.bytes)}, mêmes fiches dans le même ordre : ${same ? 'oui' : 'NON'}${sel.ok ? '' : ` · ${sel.body.slice(0, 200)}`}`);
    const exp = await hit(`${ODS}/exports/json?limit=300&order_by=firstdate_begin&where=${encodeURIComponent(where)}`, 40000);
    let je = []; try { je = JSON.parse(exp.body); } catch (e) { /* */ }
    console.log(`   export en une seule demande (300 fiches) : HTTP ${exp.status}, ${exp.ms} ms, ${ko(exp.bytes)}, ${Array.isArray(je) ? je.length : '?'} fiches, 100 premières identiques : ${Array.isArray(je) && (j0.results || []).every((x, i) => je[i] && je[i].uid === x.uid) ? 'oui' : 'NON'}`);
    const exps = await hit(`${ODS}/exports/json?limit=300&order_by=firstdate_begin&select=${encodeURIComponent(SELECT.join(','))}&where=${encodeURIComponent(where)}`, 40000);
    console.log(`   export + champs utiles : HTTP ${exps.status}, ${exps.ms} ms, ${ko(exps.bytes)}${exps.ok ? '' : ` · ${exps.body.slice(0, 200)}`}`);
  }
  // 14 zones comme dans l'appli : premières pages, 4 zones à la fois
  const firsts = ZONES.map(([, la, lo, km]) => `${ODS}/records?limit=100&offset=0&order_by=firstdate_begin&where=${encodeURIComponent(`within_distance(location_coordinates, geom'POINT(${lo} ${la})', ${Math.ceil(2 * km)}km) AND lastdate_end >= date'${day(now)}' AND firstdate_begin <= date'${day(horizon)}'`)}`);
  const a = await pool(firsts, 4); console.log(`14 premières pages, 4 à la fois : ${a.total} ms ; ${stat(a.out)}`);
  const b = await pool(firsts.map(u => `${u}&select=${encodeURIComponent(SELECT.join(','))}`), 4); console.log(`les mêmes avec la liste des champs utiles : ${b.total} ms ; ${stat(b.out)} ; poids ${ko(b.out.reduce((n, x) => n + x.bytes, 0))} contre ${ko(a.out.reduce((n, x) => n + x.bytes, 0))}`);
}

if (want('actus')) {
  title('3. Google Actualités (recherches par zone)');
  const q = t => `https://news.google.com/rss/search?q=${encodeURIComponent(`"${t}" when:4d`)}&hl=fr&gl=FR&ceid=FR:fr`;
  const q2 = t => `https://news.google.com/rss/search?q=${encodeURIComponent(`"${t}" (route OR travaux OR déviation OR circulation OR accident OR fermeture OR pont) when:4d`)}&hl=fr&gl=FR&ceid=FR:fr`;
  const seq = []; for (const [n] of ZONES.slice(0, 6)) seq.push(await hit(q(n), 15000));
  console.log(`6 recherches à la suite : ${stat(seq)}, poids médian ${ko(med(seq.map(x => x.bytes)))}`);
  const p4 = await pool(ZONES.flatMap(([n]) => [q(n), q2(n)]), 4, 15000);
  console.log(`28 recherches, 4 à la fois : ${p4.total} ms au total ; ${stat(p4.out)}`);
}

if (want('eau')) {
  title('4. Restrictions d\'eau (VigiEau)');
  const l = [];
  for (const [n, la, lo] of ZONES.slice(0, 8)) {
    const c = await hit(`https://geo.api.gouv.fr/communes?lat=${la}&lon=${lo}&fields=code&format=json`, 10000); let code = null; try { code = JSON.parse(c.body)[0].code; } catch (e) { /* */ }
    const r = await hit(`https://api.vigieau.gouv.fr/api/zones?lon=${lo}&lat=${la}&commune=${code}&profil=particulier`, 15000); l.push(r);
    console.log(`${n} (commune ${code}) : HTTP ${r.status}, ${r.ms} ms, ${ko(r.bytes)}${r.err ? ` · ${r.err}` : ''}${r.ok ? '' : ` · ${r.body.slice(0, 120)}`}`);
  }
  console.log(`8 zones à la suite : ${l.reduce((n, x) => n + x.ms, 0)} ms`);
}

if (want('fichiers')) title('5. Fichiers uniques (vigilance, séismes, risques, tuiles des offices de tourisme, météo, vacances)');
if (want('fichiers')) for (const [n, u] of [['vigilance MeteoAlarm (direct)', 'https://feeds.meteoalarm.org/api/v1/warnings/feeds-france'],
  ['vigilance (copie horaire du dépôt)', 'https://raw.githubusercontent.com/Hfoury/iriscope/risques/risques/vigilance.json'],
  ['risques (fichier préparé)', 'https://raw.githubusercontent.com/Hfoury/iriscope/risques/risques/index.json'],
  ['séismes USGS', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson'],
  ['chef des sources', 'https://raw.githubusercontent.com/Hfoury/iriscope/sources/sources/etat.json'],
  ['tuile offices de tourisme 95_-9 (Quimper)', 'https://raw.githubusercontent.com/Hfoury/iriscope/donnees/evenements/t/95_-9.json'],
  ['tuile offices de tourisme 96_-4 (Rennes)', 'https://raw.githubusercontent.com/Hfoury/iriscope/donnees/evenements/t/96_-4.json'],
  ['tuile absente (mer)', 'https://raw.githubusercontent.com/Hfoury/iriscope/donnees/evenements/t/95_-12.json'],
  ['météo MET Norway (une zone)', 'https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=47.9960&lon=-4.1020'],
  ['air et pollens (14 zones, une demande)', `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${ZONES.map(z => z[1].toFixed(3)).join(',')}&longitude=${ZONES.map(z => z[2].toFixed(3)).join(',')}&current=european_aqi,alder_pollen,birch_pollen,grass_pollen&timezone=Europe%2FParis`]]) {
  const r = await hit(u, 25000, n.startsWith('météo') ? { Accept: 'application/json', 'User-Agent': 'IriScope-diagnostic/1.0 github.com/Hfoury/iriscope' } : UA);
  console.log(`${n} : HTTP ${r.status}, ${r.ms} ms, ${ko(r.bytes)}, compression « ${r.enc} »${r.err ? ` · ${r.err}` : ''}`);
}
if (want('fichiers')) {
  // tuiles des offices de tourisme pour 14 zones, comme l'appli les demande (5 à la fois)
  const keys = new Set();
  for (const [, la, lo, km] of ZONES) { const dLat = km / 111, dLon = km / (111 * Math.max(0.2, Math.cos(la * Math.PI / 180))), xLat = 2 * dLat, xLon = 2 * dLon;
    for (let a = Math.floor((la - xLat) * 2); a <= Math.floor((la + xLat) * 2); a++) for (let b = Math.floor((lo - xLon) * 2); b <= Math.floor((lo + xLon) * 2); b++) keys.add(`${a}_${b}`); }
  const r = await pool([...keys].map(k => `https://raw.githubusercontent.com/Hfoury/iriscope/donnees/evenements/t/${k}.json`), 5, 15000);
  console.log(`${keys.size} tuiles pour 14 zones, 5 à la fois : ${r.total} ms ; ${stat(r.out)} ; poids total ${ko(r.out.reduce((n, x) => n + x.bytes, 0))} ; absentes ${r.out.filter(x => x.status === 404).length}`);
}

// Partie « export » : l'agenda en UNE demande par zone (au lieu de 3 pages) et avec les seuls champs utiles. Avant de s'en servir dans l'appli :
// mêmes fiches, même ordre, mêmes valeurs que les pages d'aujourd'hui ? Le serveur freine-t-il les exports répétés ?
if (want('export')) {
  title('6. Agenda : export en une demande contre pages (14 zones + Paris), valeurs comparées champ par champ');
  const USED = ['title_fr', 'description_fr', 'keywords_fr', 'conditions_fr', 'timings', 'firstdate_begin', 'firstdate_end', 'lastdate_end', 'location_coordinates', 'location_name', 'location_city', 'location_postalcode', 'canonicalurl', 'slug', 'originagenda_title'];
  const weights = {}; let allBytes = 0;
  const zones = [...ZONES, ['Paris', 48.8566, 2.3522, 10]];
  const urls = [];
  for (const [name, la, lo, km] of zones) {
    const where = `within_distance(location_coordinates, geom'POINT(${lo} ${la})', ${Math.ceil(2 * km)}km) AND lastdate_end >= date'${day(now)}' AND firstdate_begin <= date'${day(horizon)}'`;
    const page = o => `${ODS}/records?limit=100&offset=${o}&order_by=firstdate_begin&where=${encodeURIComponent(where)}`;
    const t0 = Date.now(); const pages = []; let bytesP = 0;
    for (const o of [0, 100, 200]) { const r = await hit(page(o)); bytesP += r.bytes; let j = {}; try { j = JSON.parse(r.body); } catch (e) { /* */ } pages.push(...(j.results || [])); if ((j.results || []).length < 100) break; }
    const msP = Date.now() - t0;
    for (const rec of pages) for (const k of Object.keys(rec)) { const n = JSON.stringify(rec[k] ?? null).length; weights[k] = (weights[k] || 0) + n; allBytes += n; }
    const eu = `${ODS}/exports/json?limit=300&order_by=firstdate_begin&select=${encodeURIComponent(SELECT.join(','))}&where=${encodeURIComponent(where)}`; urls.push(eu);
    const ex = await hit(eu, 40000); let je = []; try { je = JSON.parse(ex.body); } catch (e) { /* */ }
    const sameOrder = Array.isArray(je) && je.length === pages.length && je.every((x, i) => x.uid === pages[i].uid);
    const sameSet = Array.isArray(je) && je.length === pages.length && new Set(je.map(x => x.uid)).size === new Set([...je.map(x => x.uid), ...pages.map(x => x.uid)]).size;
    const byUid = new Map(pages.map(x => [x.uid, x])); const diff = {};
    if (Array.isArray(je)) for (const x of je) { const y = byUid.get(x.uid); if (!y) continue; for (const k of USED) if (JSON.stringify(x[k] ?? null) !== JSON.stringify(y[k] ?? null)) diff[k] = (diff[k] || 0) + 1; }
    const dupP = pages.length - new Set(pages.map(x => x.uid)).size;
    console.log(`${name} : pages ${pages.length} fiches en ${msP} ms (${ko(bytesP)}, doublons entre pages ${dupP}) ; export HTTP ${ex.status} ${Array.isArray(je) ? je.length : '?'} fiches en ${ex.ms} ms (${ko(ex.bytes)}) ; même ordre ${sameOrder ? 'oui' : 'NON'}, mêmes fiches ${sameSet ? 'oui' : 'NON'}, champs différents ${Object.keys(diff).length ? JSON.stringify(diff) : 'aucun'}${ex.ok ? '' : ` · ${ex.body.slice(0, 200)}`}`);
    if (name === 'Quimper' && Array.isArray(je) && je[0]) console.log(`   forme des champs à l'export : timings ${typeof je[0].timings}${Array.isArray(je[0].timings) ? ' (liste)' : ''}, location_coordinates ${JSON.stringify(je[0].location_coordinates)}, keywords_fr ${JSON.stringify(je[0].keywords_fr).slice(0, 80)} ; aux pages : timings ${typeof pages[0].timings}, location_coordinates ${JSON.stringify(pages[0].location_coordinates)}, keywords_fr ${JSON.stringify(pages[0].keywords_fr).slice(0, 80)}`);
  }
  console.log(`poids par champ, toutes zones : ${Object.entries(weights).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `${k} ${Math.round(100 * n / allBytes)} %`).join(', ')}`);
  for (let round = 1; round <= 3; round++) { const r = await pool(urls, 4, 40000); console.log(`tour ${round} : 15 exports, 4 à la fois : ${r.total} ms ; ${stat(r.out)} ; poids ${ko(r.out.reduce((n, x) => n + x.bytes, 0))}`); }
  const h = await fetch(urls[0], { headers: UA }); console.log(`en-têtes de l'export : ${[...h.headers.entries()].filter(([k]) => /rate|limit|quota|retry|cache|age|x-/.test(k)).map(([k, v]) => `${k}=${v}`).join(' ; ')}`); await h.text();
  const h2 = await fetch(`${ODS}/records?limit=1`, { headers: UA }); console.log(`en-têtes d'une page : ${[...h2.headers.entries()].filter(([k]) => /rate|limit|quota|retry|cache|age|x-/.test(k)).map(([k, v]) => `${k}=${v}`).join(' ; ')}`); await h2.text();
  // champ inconnu demandé : que répond le serveur ? (l'appli doit alors revenir à l'ancienne demande)
  const bad = await hit(`${ODS}/exports/json?limit=5&select=uid,champ_qui_n_existe_pas`); console.log(`champ inconnu : HTTP ${bad.status} · ${bad.body.slice(0, 160)}`);
}
console.log('\nFin du diagnostic.');
