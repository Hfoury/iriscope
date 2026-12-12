// Essai (12 déc 2026, Hervé : « 53 villes, c'est pas assez ») : robot qui lit la page « stationnement » des sites officiels des mairies
// et y relève l'appli de paiement citée. Ne publie rien. Respecte robots.txt, 1 site à la fois par domaine, 4 pages au plus par mairie.
// Sources : geo.api.gouv.fr (communes, population), annuaire de l'administration (service-public, Licence Ouverte) pour l'adresse du site.
// RÈGLE : on ne retient que ce que la mairie écrit elle-même ; rien n'est deviné. Sortie : une ligne par commune + bilan.
const DEPTS = (process.env.DEPTS || '29,22,56,35').split(','), MINPOP = +(process.env.MINPOP || 5000), T0 = Date.now(), BUDGET = 5 * 60 * 1000;
const UA = 'IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const APPS = [['EasyPark', /easy\s?park/i], ['PayByPhone', /pay\s?by\s?phone/i], ['Flowbird', /flowbird|whoosh/i], ['Indigo Neo', /indigo\s?neo|opngo/i], ['PrestoPark', /presto\s?park/i], ['Yespark', /yespark/i], ['ParkNow', /parknow/i], ['Mobile City', /mobile\s?city/i], ['Seety', /\bseety\b/i], ['Stationnement intelligent', /park\s?&\s?pay|parkeon/i]];
const get = async (u, ms = 12000) => { const r = await fetch(u, { headers: { 'user-agent': UA, accept: 'text/html,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(ms) }); return r; };
const text = h => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&eacute;/g, 'é').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
async function allowed(origin) { try { const r = await get(origin + '/robots.txt', 6000); if (!r.ok) return true; const t = await r.text(); let on = false; for (const l of t.split('\n')) { const m = l.trim().match(/^(user-agent|disallow)\s*:\s*(.*)$/i); if (!m) continue; if (m[1].toLowerCase() === 'user-agent') on = m[2].trim() === '*'; else if (on && m[2].trim() === '/') return false; } return true; } catch (e) { return true; } }
async function site(insee) {
  const u = `https://api-lannuaire.service-public.gouv.fr/api/explore/v2.1/catalog/datasets/api-lannuaire-administration/records?where=${encodeURIComponent(`code_insee_commune="${insee}" and pivot like "mairie"`)}&limit=5`;
  const j = await (await get(u)).json(); for (const r of j.results || []) { let s = r.site_internet; try { if (typeof s === 'string') s = JSON.parse(s); } catch (e) { } const v = Array.isArray(s) ? s[0] && s[0].valeur : s && s.valeur; if (v) return v; } return null;
}
async function one(c) {
  const out = { c: c.nom, insee: c.code, pop: c.population, site: null, etat: '', applis: [], page: null, payant: null, extrait: null };
  try {
    out.site = await site(c.code); if (!out.site) { out.etat = 'pas de site dans l’annuaire'; return out; }
    const origin = new URL(out.site).origin; if (!(await allowed(origin))) { out.etat = 'robots.txt interdit'; return out; }
    const r = await get(out.site); if (!r.ok) { out.etat = 'site ' + r.status; return out; }
    const home = await r.text(); const base = r.url; const links = new Map();
    for (const m of home.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) { const lab = text(m[2]); if (/stationn|parking|se garer|horodat/i.test(m[1] + ' ' + lab)) { try { const a = new URL(m[1], base); if (a.origin === new URL(base).origin && !/\.(pdf|jpg|png)$/i.test(a.pathname)) links.set(a.href, lab); } catch (e) { } } }
    const pages = [[base, home]];
    for (const href of [...links.keys()].sort((a, b) => (/stationn/i.test(b) ? 1 : 0) - (/stationn/i.test(a) ? 1 : 0)).slice(0, 3)) { try { const p = await get(href); if (p.ok) pages.push([href, await p.text()]); } catch (e) { } }
    out.etat = links.size ? `${links.size} lien(s) stationnement` : 'aucun lien stationnement sur l’accueil';
    for (const [href, h] of pages.slice(1).concat(pages.slice(0, 1))) { const t = text(h); for (const [n, re] of APPS) { const m = t.match(re); if (m && !out.applis.includes(n)) { out.applis.push(n); if (!out.page) { out.page = href; out.extrait = t.slice(Math.max(0, m.index - 140), m.index + 160).trim(); } } }
      if (out.payant == null && href !== base) { if (/stationnement (est )?(entièrement |totalement )?gratuit|pas de stationnement payant/i.test(t) && !/payant/i.test(t.replace(/pas de stationnement payant/ig, ''))) out.payant = false; else if (/zone (payante|orange|rouge|verte)|horodateur|stationnement payant|tarif/i.test(t)) out.payant = true; } }
  } catch (e) { out.etat = 'erreur ' + String(e.message).slice(0, 60); }
  return out;
}
let communes = [];
for (const d of DEPTS) { const j = await (await get(`https://geo.api.gouv.fr/departements/${d}/communes?fields=nom,code,population`)).json(); communes.push(...j.filter(c => (c.population || 0) >= MINPOP)); }
communes.sort((a, b) => b.population - a.population); console.log(`${communes.length} communes de ${MINPOP} habitants et plus (${DEPTS.join(', ')})`);
const res = []; const q = [...communes];
await Promise.all(Array.from({ length: 8 }, async () => { while (q.length && Date.now() - T0 < BUDGET) { const o = await one(q.shift()); res.push(o); console.log([o.c, o.pop, o.applis.join('+') || '-', o.payant === true ? 'payant' : o.payant === false ? 'gratuit' : '?', o.etat, o.page || o.site || ''].join(' | ')); if (o.extrait) console.log('    « ' + o.extrait + ' »'); } }));
const n = res.length, k = f => res.filter(f).length;
console.log('\nBILAN', JSON.stringify({ lues: n, nonLues: q.length, avecSite: k(o => o.site), siteLisible: k(o => /lien|aucun/.test(o.etat)), avecLienStationnement: k(o => /lien\(s\)/.test(o.etat)), appliTrouvee: k(o => o.applis.length), payantSansAppli: k(o => o.payant === true && !o.applis.length), ditGratuit: k(o => o.payant === false), robotsInterdit: k(o => /robots/.test(o.etat)), erreurs: k(o => /erreur|site \d/.test(o.etat)) }));
