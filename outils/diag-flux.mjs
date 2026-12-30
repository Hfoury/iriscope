// Relevé des flux « Rester informé » (RSS, Atom, calendrier) des agendas de mairies pas encore lus (30 déc 2026). Ne publie rien.
// Pour chaque ville : la page de l'agenda (et l'accueil), les flux et calendriers qu'elle annonce, et, pour un site WordPress, le flux
// /feed/?post_type=<type> de chaque type d'agenda (le modèle de Saint-Gilles-Croix-de-Vie). Une ligne « F| » par ville : nombre
// d'articles, balises propres au site qui portent une date, dates à venir. Les sites qui refusent les robots ne sont pas essayés.
import fs from 'node:fs';
import { ent, dateWp } from './mairies.mjs';
import { reperer, passe } from './politesse.mjs';
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)', sleep = ms => new Promise(r => setTimeout(r, ms)), today = new Date().toISOString().slice(0, 10);
const file = JSON.parse(fs.readFileSync(new URL('./essais/' + process.env.FORME, import.meta.url), 'utf8'));
async function get(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/rss+xml,application/xml,text/calendar,*/*;q=0.8', 'Accept-Language': 'fr-FR,fr;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
    return { code: r.status, url: r.url || url, t: r.ok ? (await r.text()).slice(0, 4000000) : '' };
  } catch (e) { return { code: String((e.cause && e.cause.code) || e.name).slice(0, 25), url, t: '' }; }
}
const AG = /agenda|event|evenement|manifestation|sortie|animation|rendez|spectacle|festiv/i;
const jour = v => { try { return (dateWp(v) || {}).j || ''; } catch { return ''; } };
function lit(t) {
  if (/BEGIN:VCALENDAR/.test(t)) { const d = [...t.matchAll(/^DTSTART[^:\r\n]*:(\d{4})(\d{2})(\d{2})/gm)].map(m => `${m[1]}-${m[2]}-${m[3]}`); return { genre: 'ical', n: d.length, avenir: d.filter(x => x >= today).length }; }
  const items = [...t.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/g)].map(m => m[2]); if (!items.length) return /<(?:rss|feed)\b/.test(t.slice(0, 2000)) ? { genre: 'flux', n: 0 } : null;
  const cles = {}, dit = s => ent(String(s).replace(/<!\[CDATA\[|\]\]>/g, '')).trim(); let avenir = 0, clair = 0;
  for (const it of items) {
    const sans = it.replace(/<(description|content:encoded|content|summary)\b[^>]*>[\s\S]*?<\/\1>/g, ''); let bon = false;
    for (const [, k, v] of sans.matchAll(/<([A-Za-z_][\w:.-]*)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)) { if (/^(?:pubDate|published|updated|dc:date|title|link|guid|id|.*(?:publi|expir|modif).*)$/i.test(k)) continue; const j = jour(dit(v)); if (j) { cles[k] = (cles[k] || 0) + 1; if (j >= today) bon = true; } }
    if (bon) avenir++;
    const txt = dit(it).replace(/<[^>]+>/g, ' '); if (/\b\d{1,2}(?:er)?\s+(?:janvier|f[ée]vrier|mars|avril)\b(?:\s+2027)?|\b\d{1,2}[/.]0[1-4][/.](?:20)?27\b/i.test(txt)) clair++;
  }
  const mieux = items.find(x => /2027/.test(x)) || items[0];
  return { genre: 'flux', n: items.length, avenir, clair, cles, titre: dit((mieux.match(/<title\b[^>]*>([\s\S]*?)<\/title>/) || [])[1] || '').slice(0, 70), pub: dit((items[0].match(/<(?:pubDate|updated|published)>([^<]*)/) || [])[1] || '').slice(0, 30),
    ex: dit(mieux.replace(/<(?:title|link|guid|dc:creator)\b[^>]*>[\s\S]*?<\/(?:title|link|guid|dc:creator)>/g, '')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 260) };
}
await reperer(file, 24);
await passe(file, { par: 24, max24: 2, max16: 4 }, async v => {
  const o = { insee: v.insee, nom: v.nom, site: v.site, flux: [] };
  try {
    const cand = new Map(), pages = []; let wp = false;
    for (const u of [...new Set([v.agenda, v.site].filter(Boolean))]) {
      const p = await get(u); pages.push(p.code); await sleep(700); if (!p.t) continue; wp ||= /wp-content|wp-json/.test(p.t); o.org ||= new URL(p.url).origin;
      for (const [b] of p.t.matchAll(/<(?:a|link)\b[^>]*>/gi)) { const h = ent((b.match(/href=["']([^"']+)/i) || [])[1] || ''); if (!h) continue;
        if (/rss|\/feed|atom|\.ics|ical|webcal/i.test(h + ' ' + ((b.match(/type=["']([^"']+)/i) || [])[1] || '')) && !/\/comments\/|oembed|outlook|google\.com|\.css|\.png|\.svg|facebook|vertical|medical/i.test(h)) {
          try { const a = new URL(h.replace(/^webcal:/, 'https:'), p.url).href; if (!cand.has(a)) cand.set(a, (AG.test(a) ? 2 : 0) + (u === v.agenda ? 1 : 0)); } catch { /* adresse illisible */ } } }
    }
    o.pages = pages; o.wp = wp;
    if (wp && o.org) {
      const t = await get(`${o.org}/wp-json/wp/v2/types`); await sleep(700); let types = [];
      try { types = Object.keys(JSON.parse(t.t)).filter(k => AG.test(k) && !/recurr|elementor|template|venue|organi|location/i.test(k)); } catch { /* interface fermée */ }
      o.types = types; for (const k of [...new Set([...types.slice(0, 3), 'agenda', 'evenement'])]) cand.set(`${o.org}/feed/?post_type=${k}`, types.includes(k) ? 5 : 3);
    }
    for (const [u] of [...cand].sort((a, b) => b[1] - a[1]).slice(0, 7)) { const p = await get(u); await sleep(900); const r = p.t && lit(p.t); if (r) o.flux.push({ u, ...r }); else o.flux.push({ u, code: p.code }); }
  } catch (e) { o.err = String(e.message).slice(0, 80); }
  console.log('F|' + JSON.stringify(o));
});
