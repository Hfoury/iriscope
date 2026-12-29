// Relevé des agendas des villes d'au moins POP_MIN habitants (20 000 par défaut) que le robot ne lit pas encore (27 déc 2026).
// Ordre d'Hervé : lire toutes les villes. Ne publie rien : une ligne « V| » par ville dans le journal, en JSON.
//  1) la page d'accueil, pour trouver la page de l'agenda ; 2) cette page, pour trouver la famille de liens qui mène aux fiches ;
//  3) deux fiches, lues avec le lecteur commun (lireFicheFamille) pour savoir si la date et le lieu en sortent déjà.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { LISTE, lireFicheFamille, texteFiche, norm, ent, ficheDeFamille } from './mairies.mjs';
import { reperer, passe } from './politesse.mjs';
const POP_MIN = +(process.env.POP_MIN || 0) || 20000, UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const sleep = ms => new Promise(r => setTimeout(r, ms)), today = new Date().toISOString().slice(0, 10);
const pris = new Set(LISTE.filter(l => !l.cle).map(l => l.insee));
// Un site qui refuse les robots, ou qui n'a pas répondu au relevé précédent, n'est pas relancé (TOUS=1 pour tout revoir)
if (process.env.TOUS !== '1') for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(new URL('./villes-non-lues.json', import.meta.url), 'utf8')))) if (/refuse les robots|ne répond pas/.test(v.raison)) pris.add(k);
let file;
if (process.env.FORME && /\.json$/.test(process.env.FORME)) { // liste d'agendas déjà repérés (outils/essais/…) : { insee, nom, pop, site, agenda? }
  file = JSON.parse(fs.readFileSync(new URL('./essais/' + process.env.FORME, import.meta.url), 'utf8'));
} else {
const communes = await (await fetch('https://geo.api.gouv.fr/communes?fields=code,nom,population&format=json')).json();
const pop = new Map(communes.map(c => [c.code, c]));
execSync('curl -sfL -o /tmp/annuaire.tar.bz2 https://lecomarquage.service-public.gouv.fr/donnees_locales_v4/all_latest.tar.bz2 && mkdir -p /tmp/annuaire && tar xjf /tmp/annuaire.tar.bz2 -C /tmp/annuaire --wildcards "*local.json"');
const f = fs.readdirSync('/tmp/annuaire', { recursive: true }).find(x => String(x).endsWith('local.json'));
const sites = new Map();
for (const r of JSON.parse(fs.readFileSync(`/tmp/annuaire/${f}`, 'utf8')).service || []) {
  if (!(r.pivot || []).some(p => p.type_service_local === 'mairie')) continue;
  const insee = r.code_insee_commune || '', c = pop.get(insee);
  if (!c || (c.population || 0) < POP_MIN || pris.has(insee) || sites.has(insee)) continue;
  try { sites.set(insee, { insee, nom: c.nom, pop: c.population, site: new URL(((r.site_internet || [])[0] || {}).valeur).origin }); } catch { /* pas de site déclaré */ }
}
file = [...sites.values()].sort((a, b) => b.pop - a.pop);
}
console.log(`Villes à relever : ${file.length} (au moins ${POP_MIN} habitants, pas encore lues)`);
async function get(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'Accept-Language': 'fr-FR,fr;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
    return { code: r.status, url: r.url || url, html: r.ok ? (await r.text()).slice(0, 1500000) : '' };
  } catch (e) { return { code: String((e.cause && e.cause.code) || e.name).slice(0, 25), url, html: '' }; }
}
const MODELES = [['eolas', /jquery\.eolas|\/include\/js\/CMS\//i], ['wordpress', /\/wp-content\//i], ['drupal', /data-drupal-|drupal-settings-json|\/sites\/default\/files/i], ['typo3', /\/typo3conf\/|\/typo3temp\/|\/_assets\/[0-9a-f]{32}\//i], ['joomla', /\/media\/(?:jui|system|vendor)\//i], ['ametys', /ametys/i], ['jahia', /jahia/i], ['liferay', /Liferay\./], ['ezpublish', /\/var\/[a-z0-9_]+\/storage\//i], ['neopse', /neopse/i], ['spip', /spip\.php|\/local\/cache-/]];
const TIERS = [['openagenda', /openagenda\.com/i], ['infolocale', /infolocale/i], ['apidae', /apidae/i], ['tourinsoft', /tourinsoft/i], ['ics', /\.ics\b|webcal:/i], ['jsonld', /"@type"\s*:\s*"[A-Za-z]*Event"/], ['tribe', /tribe-events/i]];
const liensDe = (html, base) => { const out = new Map(); for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) { try { const u = new URL(m[1].replace(/&amp;/g, '&'), base); if (/^http/.test(u.protocol) && !out.has(u.href)) out.set(u.href, ent(m[2]).slice(0, 80)); } catch { /* lien illisible */ } } return out; };
const note = (u, t) => { const c = norm(decodeURIComponent(u.pathname)).replace(/\/$/, ''), x = norm(t);
  if (/\.(pdf|jpg|png|ics)$|\/(rss|feed)/.test(c) || /conseil|municipal|delib|presse|agenda-?(21|2030)/.test(c + x)) return 0;
  const der = c.split('/').pop();
  return (/^(\d+-)?(l-)?agenda(\.html?|s)?$/.test(der) ? 10 : /agenda/.test(der) ? 7 : /agenda/.test(c) ? 3 : 0) + (/^(tout |voir )?.{0,12}agenda.{0,12}$/.test(x) ? 5 : /agenda/.test(x) ? 2 : 0) + (/evenements?$|manifestations?$|sortir$/.test(der) ? 4 : 0) - c.split('/').length * 0.3 - (u.search ? 3 : 0); };
// Page réduite à sa structure (titres, dates, liens, classes), pour étudier les agendas sans page par sortie
const squelette = (h, max) => { let x = h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script(?![^>]*ld\+json)|style|svg|nav|header(?=[^>]*(?:site|main|top|id=))|footer|noscript|form|select)\b[\s\S]*?<\/\1>/gi, '');
  x = x.replace(/<(\/?)([a-z0-9]+)([^>]*)>/gi, (m, f, t, r) => f ? `</${t}>` : `<${t}${((r.match(/\s(?:class|href|datetime|itemprop|content|type)="[^"]*"/gi) || []).map(y => y.slice(0, 110))).join('')}>`).replace(/<\/?(?:span|div|br|img|i|b|strong|em|p|source|picture)>/gi, '¦').replace(/(?:¦\s*)+/g, '¦').replace(/\s+/g, ' ');
  const m = x.search(/<h1/i); return x.slice(m > 0 ? m : 0).slice(0, max); };
await reperer(file, 24);
const bilan = {};
await passe(file, { par: 24, max24: 2, max16: 4 }, async v => {
  const o = { insee: v.insee, nom: v.nom, pop: v.pop, site: v.site, ...(v.agenda ? { repere: v.agenda } : {}) }, dit = etat => { o.etat = etat; bilan[etat] = (bilan[etat] || 0) + 1; console.log('V|' + JSON.stringify(o)); };
  try {
    const a = await get(v.site + '/'); o.code = a.code;
    if (!a.html) return dit('muet');
    if (a.html.length < 1000 && /\/redirect_[A-Z0-9]{20}/.test(a.html)) return dit('refuse les robots'); // page de contrôle contre les robots : on n'insiste pas
    o.modele = (MODELES.find(([, re]) => re.test(a.html)) || ['autre'])[0];
    const hote = new URL(a.url).hostname.replace(/^www\./, ''), racine = hote.split('.').slice(-2).join('.');
    const cand = [...liensDe(a.html, a.url)].map(([h, t]) => ({ h, t, n: note(new URL(h), t) })).filter(x => x.n >= 3 && new URL(x.h).hostname.endsWith(racine)).sort((x, y) => y.n - x.n);
    if (v.agenda) cand.unshift({ h: v.agenda, t: '', n: 99 });
    // Pas de lien vers l'agenda sur l'accueil (menu dessiné par un script) : les adresses les plus courantes
    if (!cand.length) for (const c of ['/agenda', '/evenements', '/sortir/agenda']) { await sleep(1000); const p = await get(new URL(a.url).origin + c); if (p.html && !/<title[^>]*>[^<]*(?:introuvable|404|not found)/i.test(p.html) && new URL(p.url).pathname !== '/') { cand.push({ h: p.url, t: '', n: 5 }); o.devine = c; break; } }
    if (!cand.length) { o.tiers = TIERS.filter(([, re]) => re.test(a.html)).map(x => x[0]); return dit('agenda introuvable'); }
    let mieux = null;
    for (const c of cand.slice(0, 2)) {
      await sleep(1000);
      const p = await get(c.h); if (!p.html) { o.agendaCode = p.code; continue; }
      const u0 = new URL(p.url), g = {};
      for (const [h] of liensDe(p.html, p.url)) { const u = new URL(h); if (u.hostname !== u0.hostname || /addtocal|\/(?:rss|feed|print)\b|\.(?:pdf|ics)$/i.test(u.pathname)) continue; const seg = u.pathname.replace(/\/$/, '').split('/').slice(0, -1).map(x => x.replace(/\d+/g, '9')), lien = u.origin + u.pathname + (/[?&](id|uid|tx_)/.test(u.search) ? u.search : '');
        // Le dossier du lien, et chaque dossier d'agenda au-dessus de lui (« /evenement/** »)
        const ks = [seg.join('/') + '/']; seg.forEach((x, n) => { if (n && n < seg.length - 1 && /^(?:l-)?(?:agendas?|evenements?|events?|manifestations?|sorties?)\b/i.test(x)) ks.push(seg.slice(0, n + 1).join('/') + '/**'); });
        for (const k of ks) if (ficheDeFamille(u, k)) (g[k] ||= new Set()).add(lien); }
      // La famille des fiches : un chemin d'agenda, ou le plus fourni qui ne se retrouve pas déjà sur la page d'accueil
      const acc = new Set([...liensDe(a.html, a.url).keys()].map(h => { const u = new URL(h); return u.origin + u.pathname; }));
      const fam = Object.entries(g).map(([k, s]) => ({ k, l: [...s], neufs: [...s].filter(x => !acc.has(x)).length })).map(x => ({ ...x, n: x.neufs - (x.k === '/' ? 12 : 0) - (x.k.endsWith('**') ? 1 : 0) + (/agenda|evenement|event|manifestation|sorti/i.test(x.k) ? 200 : 0) })).filter(x => /agenda|evenement|event|manifestation|sorti/i.test(x.k) ? x.l.length >= 2 : x.l.length >= 3 && x.neufs >= 2).sort((x, y) => y.n - x.n);
      const r = { agenda: p.url, page: p.html, fam, brut: [...liensDe(p.html, p.url).keys()].filter(h => !acc.has(h.split('?')[0])).map(h => h.replace(u0.origin, '').slice(0, 90)), tiers: TIERS.filter(([, re]) => re.test(p.html)).map(x => x[0]), suite: [...liensDe(p.html, p.url).keys()].find(h => /[?&]page=\d|\/page\/\d|currentPage|[?&]p=\d/i.test(h)) || '' };
      if (!mieux || (fam[0] || { n: 0 }).n > (mieux.fam[0] || { n: 0 }).n) mieux = r;
      if (fam[0] && fam[0].n >= 202) break;
    }
    if (!mieux) return dit('agenda illisible');
    Object.assign(o, { agenda: mieux.agenda, tiers: mieux.tiers, suite: mieux.suite });
    if (file.length && process.env.FORME) o.page = squelette(mieux.page, 14000);
    if (!mieux.fam.length) { o.liens = [...new Set(mieux.brut)].slice(0, 25); return dit('pas de fiches'); }
    o.famille = mieux.fam[0].k; o.fiches = mieux.fam[0].l.length; o.essais = [];
    const l = mieux.fam[0].l;
    for (const lien of [l[1], l[l.length - 1]]) { await sleep(1000); const p = await get(lien); const x = p.html ? lireFicheFamille(p.html, lien, today) : { titre: '', p: [] };
      o.essais.push({ lien, code: p.code, t: (x.titre || '').slice(0, 60), p: x.p.slice(0, 2).map(q => `${q.s} ${q.st}>${q.e} ${q.et}`), lieu: (x.lieu || x.adresse || '').slice(0, 50), ...(x.p.length ? {} : { texte: texteFiche(p.html, x.titre).slice(0, 350) }) }); }
    dit(o.essais.every(x => x.p.length) ? 'lisible' : o.essais.some(x => x.p.length) ? 'lisible à moitié' : 'dates non lues');
  } catch (e) { o.err = String(e.message).slice(0, 80); dit('erreur'); }
});
console.log('Bilan', JSON.stringify(bilan));
