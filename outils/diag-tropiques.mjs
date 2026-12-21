// Diagnostic (21 déc 2026) : site de Tropiques Atrium (accord écrit du 10 déc 2026). Ne publie rien.
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
async function get(u) {
  try { const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }); const t = await r.text(); console.log(`\n=== ${u} → HTTP ${r.status} ${t.length} car.`); return t; }
  catch (e) { console.log(`\n=== ${u} → ERREUR ${e.message}`); return ''; }
}
// Logo (pour l'appli) : imprimé en base64 entre deux repères
try { const r = await fetch('https://tropiques-atrium.fr/scene-nationale/wp-content/uploads/sites/13/2023/11/Logo-Tropiques-Atrium-1020x620-1.png', { headers: { 'User-Agent': UA } });
  const b = Buffer.from(await r.arrayBuffer()); console.log('LOGO', r.status, b.length); console.log('LOGO64-DEBUT'); console.log(b.toString('base64')); console.log('LOGO64-FIN'); } catch (e) { console.log('LOGO ERREUR', e.message); }
const ev = await get('https://tropiques-atrium.fr/scene-nationale/wp-json/wp/v2/ajde_events?per_page=20&_fields=id,link,title,content,class_list,modified');
try { for (const e of JSON.parse(ev)) { const t = e.content.rendered.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); console.log('EV', e.id, e.title.rendered, '|', (e.class_list || []).filter(c => /event_location|event_type/.test(c)).join(','), '|', t.slice(0, 400)); } } catch (x) { console.log(ev.slice(0, 300)); }
const pg = await get('https://tropiques-atrium.fr/scene-nationale/events/musique-raul-paz/');
for (const m of pg.matchAll(/(evo_[a-z_]*time[a-z_]*|evcal_[a-z_]+|data-[a-z_]*(?:time|date|unix)[a-z_]*)="?([^"\s>]{0,60})/gi)) console.log('ATTR', m[1], m[2]);
const k = pg.indexOf('GMT'); console.log('AUTOUR GMT', pg.slice(Math.max(0, k - 1500), k + 200).replace(/\s+/g, ' '));
