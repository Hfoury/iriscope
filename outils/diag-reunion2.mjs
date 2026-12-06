// Diagnostic manuel (6 déc 2026) : sources directes de sorties à La Réunion (hors azenda.re, interdit sans accord écrit). N'écrit rien.
const UA = { 'User-Agent': 'Mozilla/5.0 (diagnostic sources ouvertes)', Accept: '*/*' };
const get = async u => { try { const r = await fetch(u, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(25000) }); return { s: r.status, u: r.url, t: await r.text() }; } catch (e) { return { s: 0, u, t: `ECHEC ${e.message}` }; } };
const text = h => String(h || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const SITES = {
  'reunion.fr (CRT/IRT)': 'https://www.reunion.fr',
  'Nord': 'https://www.tourismenordreunion.re',
  'Ouest': 'https://www.ouest-lareunion.com',
  'Sud (sauvage)': 'https://www.sudreunion.com',
  'Est': 'https://www.reunionestoutetoile.com',
  'Musées Réunion': 'https://museesreunion.fr',
  'Saint-Paul mairie': 'https://www.mairie-saintpaul.re',
  'Saint-Denis mairie': 'https://www.saintdenis.re',
  'Saint-Pierre mairie': 'https://www.saintpierre.re',
  'Le Port mairie': 'https://www.ville-port.re',
  'CINOR': 'https://www.cinor.re',
  'Département': 'https://www.departement974.fr',
  'Région': 'https://www.regionreunion.com',
  'Sakifo': 'https://www.sakifo.com',
  'Leu Tempo Festival': 'https://www.leutempo.re',
  'Léspas / Téat': 'https://www.theatreluxembourg.re',
  'Cité des arts': 'https://www.citedesarts.re',
  'Kélonia': 'https://www.kelonia.org',
  'Théâtre Sout\'Terre': 'https://www.theatre-sudreunion.re',
  'Théâtre Champ Fleuri': 'https://www.theatrechampfleuri.re',
  'Sud mairie Saint-Joseph': 'https://www.saintjoseph.re',
};
for (const [nom, base] of Object.entries(SITES)) {
  console.log(`\n## ${nom} ${base}`);
  const h = await get(base + '/'); console.log(`  accueil ${h.s} ${h.u} ${h.t.length} o`);
  if (h.s !== 200) continue;
  const feeds = [...new Set([...h.t.matchAll(/(?:type="application\/(?:rss|atom)\+xml"[^>]*href="([^"]+)"|href="([^"]+)"[^>]*type="application\/(?:rss|atom)\+xml")/g)].map(m => m[1] || m[2]))];
  console.log('  flux déclarés :', feeds.slice(0, 5).join(' ') || '-');
  const ag = [...new Set([...h.t.matchAll(/href="([^"#]*(?:agenda|evenement|manifestation|sortir|programme)[^"#]*)"/gi)].map(m => m[1]))].slice(0, 6);
  console.log('  liens agenda :', ag.join(' ') || '-');
  console.log('  openagenda/ics :', [...new Set(h.t.match(/(?:openagenda\.com\/[^"'\s<)]{0,60}|[^"'\s]+\.ics)/g) || [])].slice(0, 5).join(' ') || '-');
  const rb = await get(base + '/robots.txt'); console.log(`  robots ${rb.s}:`, rb.s === 200 ? rb.t.replace(/\s+/g, ' ').slice(0, 300) : '-');
  for (const p of ['/wp-json/tribe/events/v1/events?per_page=3', '/wp-json/wp/v2/posts?per_page=1', '/feed/', '/agenda/feed/', '/?post_type=tribe_events&ical=1']) {
    const r = await get(base + p); if (r.s === 200 && !/^\s*<!doctype html/i.test(r.t)) console.log(`  OK ${p} : ${r.t.replace(/\s+/g, ' ').slice(0, 220)}`);
  }
  for (const p of ['/mentions-legales', '/mentions-legales/', '/mentions-legales-2/']) {
    const r = await get(base + p); if (r.s === 200) { const t = text(r.t); for (const m of [...t.matchAll(/[^.]{0,200}(reproduction|réutilisation|extraction|commercial|licence|robots)[^.]{0,260}\./gi)].slice(0, 4)) console.log('  > ' + m[0].trim().slice(0, 420)); break; }
  }
}
// OpenAgenda via la copie Opendatasoft : sorties à venir sur 974
const OA = 'https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/evenements-publics-openagenda/records';
const today = new Date().toISOString().slice(0, 10);
const q = await get(`${OA}?limit=0&where=${encodeURIComponent(`location_postalcode like "974*" AND lastdate_end >= "${today}"`)}`);
console.log('\nOA sorties à venir 974 :', q.t.slice(0, 120));
const g = await get(`${OA}?limit=40&select=originagenda_title,count(*)%20as%20n&group_by=originagenda_title&order_by=n%20desc&where=${encodeURIComponent(`location_postalcode like "974*" AND lastdate_end >= "${today}"`)}`);
console.log(g.t.slice(0, 1500));
