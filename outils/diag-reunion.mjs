// Diagnostic manuel (30 nov 2026) : pistes de sources de sorties pour La Réunion et les autres DROM. N'écrit rien, ne publie rien.
const KEY = process.env.DATATOURISME_KEY;
const UA = { 'User-Agent': 'Mozilla/5.0 (diagnostic sources ouvertes)', Accept: 'text/html,application/json,*/*' };
const get = async (u, h = {}) => { try { const r = await fetch(u, { headers: { ...UA, ...h }, signal: AbortSignal.timeout(25000) }); return { s: r.status, u: r.url, t: await r.text() }; } catch (e) { return { s: 0, u, t: `ECHEC ${e.message} ${e.cause ? e.cause.code || '' : ''}` }; } };
const text = h => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');

console.log('\n######## 1. DATAtourisme : événements et lieux par DROM');
const DT = 'https://api.datatourisme.fr/v1/';
const today = new Date().toISOString().slice(0, 10);
for (const [nom, cp, insee] of [['La Réunion', '974', '974'], ['Guadeloupe', '971', '971'], ['Martinique', '972', '972'], ['Guyane', '973', '973'], ['Mayotte', '976', '976'], ['Finistère (témoin)', '29', '29']]) {
  for (const ep of ['entertainmentAndEvent', 'placeOfInterest']) {
    for (const f of [`isLocatedAt.address.postalCode[starts]=${cp}`, `isLocatedAt.address.postalCode[like]=${cp}%`, `isLocatedAt.address.hasAddressCity.insee[starts]=${insee}`, `isLocatedAt.address.hasAddressCity.isPartOfDepartment.insee[eq]=${insee}`]) {
      const r = await get(`${DT}${ep}?page_size=3&lang=fr&fields=uuid,label,isLocatedAt.address,takesPlaceAt,hasBeenCreatedBy,lastUpdate&filters=${encodeURIComponent(f)}`, { 'X-API-Key': KEY });
      let tot = '?', ex = '';
      try { const j = JSON.parse(r.t); tot = j.meta && j.meta.total; ex = (j.objects || []).map(o => JSON.stringify(o).slice(0, 420)).join('\n      '); } catch (e) { ex = r.t.slice(0, 200); }
      console.log(`  ${nom} · ${ep} · ${f} → HTTP ${r.s} total ${tot}`);
      if (r.s === 200) { if (ex) console.log('      ' + ex); break; }
    }
  }
}
const r0 = await get(`${DT}entertainmentAndEvent?page_size=1&lang=fr&filters=${encodeURIComponent(`takesPlaceAt.endDate[gte]=${today}`)}`, { 'X-API-Key': KEY });
console.log('  Tous événements à venir, France :', r0.s, (() => { try { return JSON.parse(r0.t).meta.total; } catch (e) { return r0.t.slice(0, 200); } })());

console.log('\n######## 2. Portail Open Data de la Région Réunion (Opendatasoft)');
for (const host of ['data.regionreunion.com', 'opendata-reunion.opendatasoft.com', 'data.reunion.fr']) {
  const r = await get(`https://${host}/api/explore/v2.1/catalog/datasets?limit=100&select=dataset_id,metas.default.title,metas.default.license,metas.default.records_count,metas.default.modified,metas.default.publisher&order_by=metas.default.records_count%20desc`);
  console.log(`\n## ${host} → HTTP ${r.s}`);
  try {
    const j = JSON.parse(r.t); console.log('  jeux :', j.total_count);
    const all = j.results || [];
    for (const d of all) { const m = (d.metas || {}).default || {}; const hit = /agenda|v[ée]nement|manifest|sortir|touris|f[eê]te|cultur|march|loisir|spectacle|remarquable|tourinsoft|anim/i.test(`${d.dataset_id} ${m.title}`); if (hit) console.log(`  * ${d.dataset_id} | ${m.title} | ${m.license} | ${m.records_count} lignes | ${String(m.modified).slice(0, 10)} | ${m.publisher}`); }
    console.log('  tous les identifiants :', all.map(d => d.dataset_id).join(', ').slice(0, 3000));
    for (const d of all.filter(d => /agenda|v[ée]nement|manifest|sortir|f[eê]te|anim|tourinsoft/i.test(`${d.dataset_id} ${((d.metas || {}).default || {}).title}`)).slice(0, 8)) {
      const info = await get(`https://${host}/api/explore/v2.1/catalog/datasets/${d.dataset_id}`);
      try { const k = JSON.parse(info.t); console.log(`\n  -- ${d.dataset_id} champs :`, (k.fields || []).map(f => `${f.name}:${f.type}`).join(', ').slice(0, 900)); console.log('     description :', text(String(((k.metas || {}).default || {}).description || '')).slice(0, 500)); } catch (e) {}
      const rec = await get(`https://${host}/api/explore/v2.1/catalog/datasets/${d.dataset_id}/records?limit=2`);
      console.log('     exemple :', rec.t.slice(0, 1500));
    }
  } catch (e) { console.log('  ', r.t.slice(0, 300)); }
}

console.log('\n######## 3. OpenAgenda (copie Opendatasoft) : sorties à venir par DROM, et agendas qui les publient');
const OA = 'https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/evenements-publics-openagenda/records';
for (const [nom, w] of [['La Réunion', 'location_postalcode like "974*" OR location_region="La Réunion"'], ['Guadeloupe', 'location_postalcode like "971*" OR location_region="Guadeloupe"'], ['Martinique', 'location_postalcode like "972*" OR location_region="Martinique"'], ['Guyane', 'location_postalcode like "973*" OR location_region="Guyane"'], ['Mayotte', 'location_postalcode like "976*" OR location_region="Mayotte"']]) {
  const where = `(${w}) AND lastdate_end >= "${today}"`;
  const r = await get(`${OA}?limit=0&where=${encodeURIComponent(where)}`);
  const g = await get(`${OA}?limit=40&select=originagenda_title,count(*)%20as%20n&group_by=originagenda_title&order_by=n%20desc&where=${encodeURIComponent(where)}`);
  let tot = '?'; try { tot = JSON.parse(r.t).total_count; } catch (e) { tot = r.t.slice(0, 200); }
  console.log(`\n## ${nom} : ${tot} sorties à venir`);
  try { console.log('  ' + JSON.parse(g.t).results.map(x => `${x.originagenda_title} (${x.n})`).join(' ; ')); } catch (e) { console.log('  ', g.t.slice(0, 300)); }
}

console.log('\n######## 4. Sites locaux : accessibilité, flux RSS, mentions légales');
const SITES = ['https://www.guide-reunion.fr/', 'https://www.guide-reunion.fr/agenda/', 'https://www.ouest-lareunion.com/', 'https://www.reunionest.fr/', 'https://www.sudreuniontourisme.fr/', 'https://www.lebeaupays.com/', 'https://www.reunion.fr/', 'https://www.monticket.re/', 'https://www.departement974.fr/', 'https://www.azenda.re/', 'https://www.agendaculturel.re/', 'https://www.billetweb.fr/', 'https://shotgun.live/fr/cities/la-reunion'];
for (const u of SITES) {
  const r = await get(u);
  const t = r.s ? text(r.t) : r.t;
  console.log(`\n## ${r.s} ${u} -> ${r.u} (${r.t.length} o) ${(r.t.match(/<title[^>]*>([^<]*)/i) || [])[1] || ''}`);
  if (r.s !== 200) { console.log('  ', t.slice(0, 200)); continue; }
  console.log('  flux :', [...new Set([...r.t.matchAll(/<link[^>]+(rss|atom)[^>]*>/gi)].map(m => (m[0].match(/href="([^"]+)"/) || [])[1]))].slice(0, 8).join(' '));
  console.log('  technique :', ['tourinsoft', 'apidae', 'openagenda', 'datatourisme', 'wp-content', 'raccourci', 'ingenie', 'schema.org/Event', '"@type":"Event"'].filter(k => r.t.toLowerCase().includes(k.toLowerCase())).join(', '));
  const links = [...r.t.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
  console.log('  liens agenda :', [...new Set(links.filter(l => /agenda|evenement|sortir|rss|feed/i.test(l)))].slice(0, 12).join(' '));
  const legal = [...new Set(links.filter(l => /mention|legal|cgu|condition/i.test(l)))].slice(0, 3);
  console.log('  liens légaux :', legal.join(' '));
  for (const l of legal) {
    let lu; try { lu = new URL(l, r.u).href; } catch (e) { continue; }
    const p = await get(lu); if (p.s !== 200) { console.log('   ', p.s, lu); continue; }
    const pt = text(p.t);
    console.log('   --', lu);
    for (const m of [...pt.matchAll(/[^.]{0,200}(reproduction|réutilisation|commercial|propriété intellectuelle|extraction|base de données|robots?|aspiration|flux RSS)[^.]{0,260}\./gi)].slice(0, 6)) console.log('    >', m[0].trim().slice(0, 420));
  }
  for (const f of ['feed/', 'rss', 'agenda/feed/', 'robots.txt']) { const p = await get(new URL(f, r.u).href); console.log(`  ${f} → ${p.s} ${p.t.slice(0, 160).replace(/\s+/g, ' ')}`); }
}
