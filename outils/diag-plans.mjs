// Relevé des villes non lues, deuxième passage (29 déc 2026). Ne publie rien : une ligne « W| » par ville.
//  1) la page de l'agenda : familles de liens (images, rubriques, « prévention » écartées), liens à numéro dans l'adresse (?id=), cadres et
//     adresses de données que la page charge par script ;  2) le plan du site (sitemap.xml) : familles d'adresses d'agenda et leur fraîcheur ;
//  3) deux fiches de chaque meilleure famille, lues avec le lecteur commun.
import fs from 'node:fs';
import { lireFicheFamille, texteFiche, ent, ficheDeFamille } from './mairies.mjs';
import { reperer, passe } from './politesse.mjs';
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)', sleep = ms => new Promise(r => setTimeout(r, ms)), today = new Date().toISOString().slice(0, 10);
const file = JSON.parse(fs.readFileSync(new URL('./essais/' + process.env.FORME, import.meta.url), 'utf8'));
async function get(url, max = 3000000) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,application/xml,*/*;q=0.8', 'Accept-Language': 'fr-FR,fr;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
    return { code: r.status, url: r.url || url, html: r.ok && /text|xml|json/.test(r.headers.get('content-type') || 'text') ? (await r.text()).slice(0, max) : '' };
  } catch (e) { return { code: String((e.cause && e.cause.code) || e.name).slice(0, 25), url, html: '' }; }
}
const AGENDA = /(?:^|[\/_-])(?:l-)?(?:agendas?|ev[eè]nements?|events?|manifestations?|sorties?|spectacles?|animations?|rendez-vous|festivites)(?=[\/_*-]|$)/i;
const NON = /\.(?:jpe?g|png|gif|webp|pdf|docx?|svg|ics|xml)(?:$|\?)|\/(?:uploads?|medias?|files|tag|tags|categor[a-z_-]*|categories?[a-z_-]*|type[a-z_-]*|author|feed|lieux?|location|venue|organi[sz][a-z-]*)\//i;
const decode = s => { try { return decodeURIComponent(s); } catch { return s; } };
const familles = (urls, sansAgenda) => { const g = {};
  for (const h of urls) { let u; try { u = new URL(h); } catch { continue; } if (NON.test(u.pathname)) continue;
    const seg = decode(u.pathname).replace(/\/$/, '').split('/').slice(0, -1).map(x => x.replace(/\d+/g, '9')), ks = [seg.join('/') + '/'];
    seg.forEach((x, n) => { if (n && n < seg.length - 1 && AGENDA.test('/' + x)) ks.push(seg.slice(0, n + 1).join('/') + '/**'); });
    for (const k of ks) { try { if ((sansAgenda || AGENDA.test(k.replace(/\*+$/, ''))) && ficheDeFamille(u, k)) (g[k] ||= new Set()).add(u.origin + u.pathname); } catch { /* adresse illisible */ } } }
  return Object.entries(g).map(([k, s]) => ({ k, l: [...s], n: s.size + (AGENDA.test(k) ? 300 : 0) + (k.endsWith('**') ? 0.5 : 0) })).filter(x => x.l.length > 1).sort((a, b) => b.n - a.n); };
const essayer = async l => { const out = []; for (const lien of l) { await sleep(900); const p = await get(lien), x = p.html ? lireFicheFamille(p.html, lien, today) : { titre: '', p: [] };
  out.push({ lien, code: p.code, t: (x.titre || '').slice(0, 60), p: x.p.slice(0, 2).map(q => `${q.s} ${q.st}>${q.e} ${q.et}`), lieu: (x.lieu || x.adresse || '').slice(0, 50), ...(x.p.length ? {} : { texte: p.html ? texteFiche(p.html, x.titre).slice(0, 300) : '' }) }); } return out; };
await reperer(file, 24);
await passe(file, { par: 24, max24: 2, max16: 4 }, async v => {
  const o = { insee: v.insee, nom: v.nom, pop: v.pop, site: v.site, agenda: v.agenda || '' };
  try {
    if (v.agenda) {
      const a = await get(v.agenda); o.code = a.code; o.agenda = a.url;
      if (a.html) { const h = a.html, base = a.url, hote = new URL(base).hostname;
        o.taille = h.length;
        o.iframes = [...new Set([...h.matchAll(/<iframe\b[^>]*?src=["']([^"']+)/gi)].map(x => x[1].replace(/&amp;/g, '&')))].filter(x => !/youtube|googletagmanager|facebook|google\.com\/maps/.test(x)).slice(0, 5);
        o.api = [...new Set([...h.matchAll(/["'(]((?:https?:)?\\?\/[^"'\s)<>]*(?:api|ajax|json|agenda|event|evenement|widget)[^"'\s)<>]*)["')]/gi)].map(x => x[1].replace(/\\/g, '')))].filter(x => !/\.(?:css|png|jpe?g|svg|webp|woff2?)(?:\?|$)|oembed|xmlrpc/i.test(x)).slice(0, 25);
        const liens = [...h.matchAll(/<a\b[^>]*href=["']([^"'#]+)/gi)].map(x => { try { return new URL(x[1].replace(/&amp;/g, '&'), base); } catch { return null; } }).filter(u => u && u.hostname.split('.').slice(-2).join('.') === hote.split('.').slice(-2).join('.'));
        const q = {}; for (const u of liens) for (const [k, x] of u.searchParams) if (/^\d+$/.test(x) && !/page|^p$|offset|start|month|year|mois|annee|day|jour/i.test(k)) (q[`${u.pathname.slice(0, 40)}?${k}`] ||= new Set()).add(u.href);
        o.num = Object.entries(q).filter(([, s]) => s.size > 2).map(([k, s]) => [k, s.size, [...s].slice(-1)[0]]).slice(0, 4);
        const f = familles(liens.map(u => u.href))[0]; if (f) { const l = f.l; o.page = { k: f.k, n: l.length, essais: await essayer([...new Set([l[Math.min(1, l.length - 1)], l[l.length - 1]])]) }; }
        // Agenda chargé par script : les titres et les dates sont-ils quand même quelque part dans la page ?
        const nu = h.replace(/<style[\s\S]*?<\/style>/gi, ''), k = nu.search(/["'](?:start(?:_?date)?|date_?debut|dateStart|debut|startDate)["']\s*:/i); if (k > 0) o.donnees = nu.slice(Math.max(0, k - 300), k + 500).replace(/\s+/g, ' ');
      }
    }
    if (!o.page || !o.page.essais.some(e => e.p.length)) {
      const org = new URL(o.agenda || v.site).origin, rb = await get(org + '/robots.txt', 60000), decl = [...(rb.html || '').matchAll(/^\s*sitemap:\s*(\S+)/gim)].map(x => x[1]);
      let plans = [...new Set([...decl, org + '/sitemap.xml', org + '/wp-sitemap.xml'])].slice(0, 4), locs = [], vus = 0; const fresh = {};
      for (let i = 0; i < plans.length && vus < 7; i++) { await sleep(700); const p = await get(plans[i], 6000000); vus++; if (!/<loc>/i.test(p.html)) continue;
        const e = [...p.html.matchAll(/<(?:url|sitemap)>([\s\S]*?)<\/(?:url|sitemap)>/gi)].map(x => [ent((x[1].match(/<loc>([\s\S]*?)<\/loc>/i) || [])[1] || '').trim(), (x[1].match(/<lastmod>\s*([\d-]{10})/i) || [])[1] || '']);
        if (/<sitemapindex/i.test(p.html)) { const s = e.map(x => x[0]), m = s.filter(x => /agenda|even|event|manif|sorti|anim|rdv|rendez/i.test(x) && !/categ|tag|type/i.test(x)); o.sous = s.length; plans = plans.slice(0, i + 1).concat(m.length ? m.slice(-3) : s.slice(0, 4)); }
        else { for (const [u, d] of e) { locs.push(u); if (d) fresh[u] = d; } if (!/<sitemapindex/i.test(p.html) && locs.length > 20000) break; } }
      o.locs = locs.length;
      const f = familles(locs)[0];
      if (f) { const l = f.l.sort((a, b) => (fresh[a] || fresh[a + '/'] || '').localeCompare(fresh[b] || fresh[b + '/'] || '')), dd = l.map(x => fresh[x] || fresh[x + '/'] || '').filter(Boolean);
        o.plan = { k: f.k, n: l.length, plus: dd[dd.length - 1] || '', recents: dd.filter(x => x > '2026-10-15').length, plans: plans.slice(0, 7), essais: await essayer([l[l.length - 1], l[l.length - 2]]) }; }
    }
  } catch (e) { o.err = String(e.message).slice(0, 80); }
  console.log('W|' + JSON.stringify(o));
});
