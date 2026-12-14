// Robot des applis de paiement du stationnement (12 déc 2026, demande d'Hervé : toute la France, des plus grandes villes aux moyennes).
// Lit le site OFFICIEL de chaque mairie (adresse prise dans l'annuaire de l'administration, Licence Ouverte) et relève l'appli citée
// sur ses pages « stationnement ». RÈGLE : rien n'est deviné ; chaque relevé garde la page, la phrase lue et la date.
// Ne publie rien : écrit une ligne « @@ {json} » par commune dans le journal. Usage : node outils/applis-stationnement.mjs <rang de départ> <nombre>
const FROM = +(process.argv[2] || 0), COUNT = +(process.argv[3] || 100), T0 = Date.now(), BUDGET = 4.6 * 60 * 1000, MAXP = 12;
const UA = 'IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const APPS = [['EasyPark', /easy\s?park/i], ['PayByPhone', /pay\s?by\s?phone/i], ['Flowbird', /flowbird/i], ['Whoosh', /whoosh/i], ['Indigo Neo', /indigo\s?n[eé]o|n[eé]o\s?indigo|opngo/i],
  ['PrestoPark', /presto\s?park/i], ['ParkNow', /parknow/i], ['Seety', /\bseety\b/i], ['TIMO', /\bTIMO\b|appli\w*\s+Timo\b/], ['Q-Park Connect', /q-?park\s?connect/i], ['Zenpark', /zenpark/i], ['Mobile City', /mobile\s?city/i], ['Stationner à', /appli(cation)?\s+(mobile\s+)?«?\s?stationn/i]];
const CTX = /stationn|horodat|parking|parcm|se garer|paiement|payer|ticket/i;
const KEY = /stationn|parking|se[- ]garer|horodat|parcm|voirie|deplace|mobilit|circul|voiture/i, KEY1 = /stationn|horodat|se[- ]garer|parcm/i;
const get = (u, ms = 12000) => fetch(u, { headers: { 'user-agent': UA, accept: 'text/html,*/*', 'accept-language': 'fr' }, redirect: 'follow', signal: AbortSignal.timeout(ms) });
const ent = s => s.replace(/&nbsp;|&#160;/g, ' ').replace(/&eacute;|&#233;/g, 'é').replace(/&egrave;/g, 'è').replace(/&agrave;/g, 'à').replace(/&ecirc;/g, 'ê').replace(/&rsquo;|&#8217;|&#039;|&#39;/g, '’').replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&amp;/g, '&').replace(/&[a-z]+;|&#\d+;/g, ' ');
const text = h => ent(h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
const reg = h => h.replace(/^www\./, '').split('.').slice(-2).join('.');
async function allowed(origin) { try { const r = await get(origin + '/robots.txt', 6000); if (!r.ok) return true; const t = await r.text(); let on = false; for (const l of t.split('\n')) { const m = l.trim().match(/^(user-agent|disallow)\s*:\s*(.*)$/i); if (!m) continue; if (m[1].toLowerCase() === 'user-agent') on = m[2].trim() === '*'; else if (on && m[2].trim() === '/') return false; } return true; } catch (e) { return true; } }
async function site(insee) {
  const u = `https://api-lannuaire.service-public.gouv.fr/api/explore/v2.1/catalog/datasets/api-lannuaire-administration/records?where=${encodeURIComponent(`code_insee_commune="${insee}" and pivot like "mairie"`)}&limit=10`;
  const j = await (await get(u)).json(); const rs = (j.results || []).sort((a, b) => (/arrondissement|annexe|délégu/i.test(a.nom) ? 1 : 0) - (/arrondissement|annexe|délégu/i.test(b.nom) ? 1 : 0));
  for (const r of rs) { let s = r.site_internet; try { if (typeof s === 'string') s = JSON.parse(s); } catch (e) { } const v = Array.isArray(s) ? s[0] && s[0].valeur : s && s.valeur; if (v) return v; } return null;
}
function links(html, base, dom) { const m = new Map(); for (const a of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) { const lab = text(a[2]).trim().slice(0, 80); if (!KEY.test(a[1] + ' ' + lab)) continue; try { const u = new URL(a[1], base); if (!/^https?:/.test(u.protocol) || reg(u.hostname) !== dom || /\.(pdf|jpe?g|png|zip|docx?|xlsx?)$/i.test(u.pathname)) continue; u.hash = ''; if (!m.has(u.href)) m.set(u.href, lab); } catch (e) { } } return m; }
const score = (u, lab) => (KEY1.test(lab) ? 4 : 0) + (KEY1.test(u) ? 3 : 0) + (/pay|tarif|horodat|abonn/i.test(u + lab) ? 2 : 0) - (/actualit|agenda|travaux|arrete|conseil-municipal|compte-rendu/i.test(u) ? 3 : 0);
async function one(c) {
  const o = { c: c.nom, insee: c.code, dep: c.codeDepartement, pop: c.population, homo: c.homo, site: null, etat: '', applis: [], payant: null, pages: 0 };
  try {
    o.site = await site(c.code); if (!o.site) { o.etat = 'pas de site'; return o; }
    if (!/^https?:/.test(o.site)) o.site = 'https://' + o.site;
    if (!(await allowed(new URL(o.site).origin))) { o.etat = 'robots interdit'; return o; }
    const r = await get(o.site); if (!r.ok) { o.etat = 'site ' + r.status; return o; }
    const home = await r.text(), base = r.url, dom = reg(new URL(base).hostname), seen = new Set([base]), todo = [];
    const add = (html, from, depth) => { for (const [u, lab] of links(html, from, dom)) if (!seen.has(u)) { seen.add(u); todo.push({ u, lab, s: score(u, lab) - depth, depth }); } };
    add(home, base, 0); const first = todo.length; const pages = [];
    if (!first) { try { const sm = await get(new URL('/sitemap.xml', base).href, 8000); if (sm.ok) { const x = await sm.text(); let n = 0; for (const m of x.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) { if (KEY1.test(m[1]) && !/\.xml$/.test(m[1]) && n < 6) { n++; if (!seen.has(m[1])) { seen.add(m[1]); todo.push({ u: m[1], lab: 'plan', s: 5, depth: 1 }); } } } } } catch (e) { } }
    for (const g of ['/?s=stationnement+payant', '/recherche?q=stationnement']) todo.push({ u: new URL(g, base).href, lab: 'recherche', s: 1, depth: 1, search: true });
    while (todo.length && pages.length < MAXP && Date.now() - T0 < BUDGET) { todo.sort((a, b) => b.s - a.s); const t = todo.shift(); if (t.s < 0 && pages.length > 2) break;
      try { const p = await get(t.u, 10000); if (!p.ok || !/html/.test(p.headers.get('content-type') || '')) continue; const h = await p.text(); if (!t.search) pages.push([p.url, h]); if (t.depth < 2) add(h, p.url, t.depth + 1); } catch (e) { } }
    o.pages = pages.length; o.etat = first ? 'lu' : 'aucun lien sur l’accueil';
    for (const [href, h] of pages) { const t = text(h), title = (h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
      for (const [n, re] of APPS) { const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'); let m, best = null;
        while ((m = g.exec(t))) { const ex = t.slice(Math.max(0, m.index - 200), m.index + 220).trim(); if (CTX.test(ex)) { best = ex; break; } }
        if (best) { let a = o.applis.find(x => x.n === n); if (!a) o.applis.push(a = { n, src: [] }); if (a.src.length < 2) a.src.push({ u: href, t: title ? text(title).trim().slice(0, 90) : '', ex: best }); } }
      if (KEY1.test(href)) { if (/horodateur|stationnement (est )?payant|zone[s]? payante|tarif/i.test(t)) o.payant = true; else if (o.payant == null && /stationnement (y )?(est )?(entièrement |totalement )?gratuit/i.test(t)) o.payant = false; } }
  } catch (e) { o.etat = 'erreur ' + String(e.message).slice(0, 50); }
  return o;
}
let all = await (await get('https://geo.api.gouv.fr/communes?fields=nom,code,population,codeDepartement', 60000)).json();
all = all.filter(c => c.population).sort((a, b) => b.population - a.population); const nz = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ''); const cnt = {}; for (const c of all) cnt[nz(c.nom)] = (cnt[nz(c.nom)] || 0) + 1; for (const c of all) c.homo = cnt[nz(c.nom)];
if (process.argv[4] === 'homo') { console.log('HOMO ' + JSON.stringify(all.slice(0, +process.argv[3]).filter(c => c.homo > 1).map(c => [c.code, c.nom, c.homo]))); process.exit(0); }
// 13 déc 2026 (Hervé) : sous 10 000 hab., seulement les stations balnéaires et de ski. « ski » : liste les communes des domaines skiables (OpenStreetMap).
if (process.argv[4] === 'ski') {
  const ov = await (await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'user-agent': UA }, body: 'data=' + encodeURIComponent('[out:json][timeout:120];area["ISO3166-1"="FR"][admin_level=2]->.f;(way["landuse"="winter_sports"](area.f);relation["landuse"="winter_sports"](area.f););out center tags;'), signal: AbortSignal.timeout(150000) })).json();
  const seen = new Map();
  for (const e of ov.elements || []) { const c = e.center; if (!c) continue; try { const r = await (await get(`https://geo.api.gouv.fr/communes?lat=${c.lat}&lon=${c.lon}&fields=nom,code,population`)).json(); for (const x of r) if (!seen.has(x.code)) seen.set(x.code, [x.code, x.nom, x.population || 0, e.tags?.name || '']); } catch (er) { } }
  console.log('SKI ' + JSON.stringify([...seen.values()])); process.exit(0);
}
let base = all;
if (process.argv[4] === 'cible') { const fs = await import('node:fs'); const L = JSON.parse(fs.readFileSync(new URL('./cibles-' + (process.argv[5] || 'stationnement') + '.json', import.meta.url), 'utf8')); const want = new Set(L.map(x => Array.isArray(x) ? nz(x[0]) + '|' + x[1] : x)); base = all.filter((c, i) => (process.argv[5] === 'retry' || i >= 2185) && (want.has(c.code) || want.has(nz(c.nom) + '|' + c.codeDepartement))); console.log('CIBLES ' + base.length); }
const lot = base.slice(FROM, FROM + COUNT);
console.log(`Lot : rangs ${FROM + 1} à ${FROM + lot.length} (${lot[0].nom} ${lot[0].population} hab. → ${lot.at(-1).nom} ${lot.at(-1).population} hab.)`);
const res = [], q = [...lot];
await Promise.all(Array.from({ length: 10 }, async () => { while (q.length && Date.now() - T0 < BUDGET) { const o = await one(q.shift()); res.push(o); console.log('@@ ' + JSON.stringify(o)); } }));
const k = f => res.filter(f).length;
console.log('BILAN ' + JSON.stringify({ lues: res.length, nonLues: q.map(c => c.nom), appli: k(o => o.applis.length), payantSansAppli: k(o => o.payant === true && !o.applis.length), gratuit: k(o => o.payant === false), sansSite: k(o => /pas de site/.test(o.etat)), robots: k(o => /robots/.test(o.etat)), erreurs: k(o => /erreur|site \d/.test(o.etat)) }));
