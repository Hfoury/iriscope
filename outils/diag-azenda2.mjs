// Diagnostic Azenda 2 (10 déc 2026) : où se trouve la date des concerts ? (une page, l'API du site). Ne publie rien.
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const get = async u => { try { const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }); return { s: r.status, t: await r.text(), ct: r.headers.get('content-type') }; } catch (e) { return { s: 0, t: String(e) }; } };
const flat = s => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const pg = await get('https://azenda.re/musique/nathama/');
console.log('PAGE', pg.s, pg.t.length);
const txt = flat(pg.t); const i = txt.search(/NatHaMa en concert/); console.log('TEXTE PAGE:', txt.slice(Math.max(0, i - 300), i + 900));
console.log('MOTS-CLES HTML:', [...new Set((pg.t.match(/(?:class|id|itemprop|property)="[^"]*(?:date|event|agenda|lieu|venue|location|startDate)[^"]*"/gi) || []))].slice(0, 25).join(' | '));
console.log('JSON-LD:', (pg.t.match(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g) || []).map(x => x.slice(0, 700)).join('\n'));
const w = await get('https://azenda.re/wp-json/wp/v2/posts/74694');
console.log('WPJSON', w.s, Object.keys(JSON.parse(w.t || '{}')).join(','));
try { const j = JSON.parse(w.t); console.log('meta:', JSON.stringify(j.meta || null).slice(0, 400), 'acf:', JSON.stringify(j.acf || null).slice(0, 400)); } catch (e) {}
const ns = await get('https://azenda.re/wp-json/');
try { console.log('NAMESPACES', JSON.parse(ns.t).namespaces.join(', ')); } catch (e) { console.log('wp-json racine', ns.s); }
for (const u of ['https://azenda.re/?ical=1', 'https://azenda.re/events/?ical=1', 'https://azenda.re/agenda/', 'https://azenda.re/wp-json/tribe/events/v1/events?per_page=3']) { const r = await get(u); console.log('SONDE', u, r.s, r.ct, r.t.slice(0, 120).replace(/\s+/g, ' ')); }
