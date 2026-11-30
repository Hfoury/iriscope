// Diagnostic manuel (30 nov 2026) : portail Open Data de la Région Réunion et agendas OpenAgenda de l'île. N'écrit rien, ne publie rien.
const UA = { 'User-Agent': 'Mozilla/5.0 (diagnostic sources ouvertes)', Accept: 'application/json,*/*' };
const get = async u => { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(25000) }); return { s: r.status, t: await r.text() }; } catch (e) { return { s: 0, t: `ECHEC ${e.message}` }; } };
const text = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const H = 'https://data.regionreunion.com/api/explore/v2.1/catalog/datasets';
let all = [];
for (let off = 0; off < 600; off += 100) { const r = await get(`${H}?limit=100&offset=${off}`); let j; try { j = JSON.parse(r.t); } catch (e) { console.log('catalogue', r.s, r.t.slice(0, 300)); break; } if (!off) console.log('Jeux au catalogue :', j.total_count); all.push(...(j.results || [])); if ((j.results || []).length < 100) break; }
const meta = d => (d.metas || {}).default || {};
const hit = all.filter(d => /agenda|v[ée]nement|manifest|sortir|touris|f[eê]te|cultur|march|loisir|spectacle|remarquable|tourinsoft|anim|brocante|festival/i.test(`${d.dataset_id} ${meta(d).title} ${(meta(d).keyword || []).join(' ')}`));
for (const d of hit) console.log(`* ${d.dataset_id} | ${meta(d).title} | licence ${meta(d).license} | ${meta(d).records_count} lignes | modifié ${String(meta(d).modified).slice(0, 10)} | ${meta(d).publisher} | champs date : ${(d.fields || []).filter(f => /date/.test(f.type)).map(f => f.name).join(',')}`);
for (const d of hit.filter(d => /agenda|v[ée]nement|manifest|f[eê]te|anim|sortir|festival|brocante/i.test(`${d.dataset_id} ${meta(d).title}`)).slice(0, 10)) {
  console.log(`\n-- ${d.dataset_id} : ${text(meta(d).description).slice(0, 500)}`);
  console.log('   champs :', (d.fields || []).map(f => `${f.name}:${f.type}`).join(', ').slice(0, 1200));
  const rec = await get(`${H}/${d.dataset_id}/records?limit=2`); console.log('   exemple :', rec.t.slice(0, 1800));
}
const lic = await get('https://data.regionreunion.com/page/mentions-legales/'); console.log('\nMentions légales du portail :', lic.s, text(lic.t).slice(0, 100));
for (const m of [...text(lic.t).matchAll(/[^.]{0,200}(licence|réutilisation|commercial)[^.]{0,260}\./gi)].slice(0, 8)) console.log('  >', m[0].trim().slice(0, 420));
// Événements à venir dans la copie OpenAgenda du portail
const today = new Date().toISOString().slice(0, 10);
for (const id of ['evenements-publics-cibulpublic']) {
  const info = await get(`${H}/${id}`); let f = []; try { f = JSON.parse(info.t).fields.map(x => x.name); } catch (e) {}
  console.log(`\n${id} champs :`, f.join(', ').slice(0, 900));
  const dateF = f.find(x => /lastdate_end|date_end|lastdate|date_fin/.test(x)) || f.find(x => /date/.test(x));
  const tot = await get(`${H}/${id}/records?limit=0`); console.log('  total :', tot.t.slice(0, 120));
  if (dateF) { const up = await get(`${H}/${id}/records?limit=0&where=${encodeURIComponent(`${dateF} >= "${today}"`)}`); console.log(`  à venir (${dateF}) :`, up.t.slice(0, 160)); }
}
// OpenAgenda : agendas dont le titre parle de La Réunion, toutes sorties à venir
const OA = 'https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/evenements-publics-openagenda/records';
const g = await get(`${OA}?limit=60&select=originagenda_title,originagenda_uid,count(*)%20as%20n&group_by=originagenda_title,originagenda_uid&order_by=n%20desc&where=${encodeURIComponent('(location_postalcode like "974*" OR location_region="La Réunion")')}`);
try { console.log('\nAgendas OpenAgenda ayant des sorties à La Réunion (toutes dates) :\n  ' + JSON.parse(g.t).results.map(x => `${x.originagenda_title} [${x.originagenda_uid}] (${x.n})`).join('\n  ')); } catch (e) { console.log(g.t.slice(0, 300)); }
for (const u of ['https://www.tourismenordreunion.re/les-rendez-vous/agenda', 'https://azenda.re/mentions-legales', 'https://azenda.re/feed/', 'https://www.ouest-lareunion.com/mentions-legales', 'https://www.tourismenordreunion.re/mentions-legales']) {
  const r = await get(u); const t = text(r.t);
  console.log(`\n## ${r.s} ${u} (${r.t.length} o)`);
  console.log('  openagenda :', [...new Set(r.t.match(/openagenda\.com\/[^"'\s<)]{0,80}/g) || [])].slice(0, 8).join(' '));
  for (const m of [...t.matchAll(/[^.]{0,220}(reproduction|réutilisation|commercial|propriété intellectuelle|extraction|flux RSS|droits réservés)[^.]{0,280}\./gi)].slice(0, 6)) console.log('  >', m[0].trim().slice(0, 460));
  if (/feed/.test(u)) console.log('  ', r.t.slice(0, 900));
}
