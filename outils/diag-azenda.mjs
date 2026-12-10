// Diagnostic Azenda (10 déc 2026) : lit azenda.re/feed (et ses pages), affiche titre/date/lieu bruts. Ne publie rien.
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const get = async u => { try { const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }); return { s: r.status, t: await r.text() }; } catch (e) { return { s: 0, t: String(e) }; } };
for (const p of ['', '?paged=2', '?paged=3', '?paged=6']) {
  const r = await get(`https://azenda.re/feed/${p}`);
  const items = r.t.split('<item>').slice(1);
  console.log(`== feed${p} HTTP ${r.s}, ${r.t.length} car., ${items.length} articles`);
  if (!p) require_dump(items, r.t);
}
function require_dump(items, raw) {
  console.log('--- début brut\n' + raw.slice(0, 600));
  for (const it of items) {
    const g = t => (it.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [, ''])[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim();
    const txt = g('content:encoded').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    console.log('\n#', g('title'), '|', g('pubDate'), '|', g('link'), '| cat:', [...it.matchAll(/<category>([\s\S]*?)<\/category>/g)].map(m => m[1].replace(/<!\[CDATA\[|\]\]>/g, '')).join(','));
    console.log('  DESC:', g('description').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300));
    console.log('  TEXTE:', txt.slice(0, 700));
  }
}
const w = await get('https://azenda.re/wp-json/wp/v2/posts?per_page=100&_fields=id,date,link,title');
console.log('== wp-json posts HTTP', w.s, w.t.slice(0, 200));
const s = await get('https://azenda.re/robots.txt'); console.log('== robots', s.s, s.t.slice(0, 500));
