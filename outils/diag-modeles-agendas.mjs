// Relevé des MODÈLES de sites des mairies, des intercommunalités et des offices de tourisme (25 déc 2026). Ne publie rien :
// tout va dans le journal du workflow (diag-agendas-mairies.yml, entrée « outil »).
// Ordre d'Hervé du 25 déc 2026 : un lecteur se fait pour TOUTES les villes d'un même modèle d'agenda (« pas juste Quimper »), et quand
// un modèle n'est pas lu, on s'y attaque à son tour. Il faut donc savoir quels modèles existent et combien de sites chacun fait tourner.
//  1) UNE seule page lue par site (sa page d'accueil) : l'outil qui fait tourner le site, l'adresse de sa page « agenda »,
//     les agendas d'un tiers qu'il intègre (OpenAgenda, Infolocale, IntraMuros…).
//  2) Pour le modèle Eolas (celui de la Ville de Quimper, outils/mairies.mjs) : la page de l'agenda, le nombre d'événements, l'essai d'une fiche.
// Sites : annuaire officiel de l'administration (service-public, Licence Ouverte) pour les mairies et les intercommunalités,
// branche « sources » (offices.json, tiré de DATAtourisme) pour les offices de tourisme.
// POP_MIN = population minimale des communes (0 = toutes). SITES_FILE = liste JSON toute faite, pour un essai sur quelques sites.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { lireListeEolas, lireFicheEolas } from './mairies.mjs';

const POP_MIN = +(process.env.POP_MIN || 0), PAR = 64, UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const jour = d => d.toISOString().slice(0, 10), fr = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const from = jour(new Date()), to = jour(new Date(Date.now() + 30 * 86400000));
const net = s => String(s || '').replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();

// ——— Les sites à visiter ———
let sites = [];
if (process.env.SITES_FILE) sites = JSON.parse(fs.readFileSync(process.env.SITES_FILE, 'utf8'));
else {
  const communes = await (await fetch('https://geo.api.gouv.fr/communes?fields=code,nom,population&format=json')).json();
  const pop = new Map(communes.map(c => [c.code, c]));
  execSync('curl -sfL -o /tmp/annuaire.tar.bz2 https://lecomarquage.service-public.gouv.fr/donnees_locales_v4/all_latest.tar.bz2 && mkdir -p /tmp/annuaire && tar xjf /tmp/annuaire.tar.bz2 -C /tmp/annuaire --wildcards "*local.json"', { stdio: 'inherit' });
  const f = fs.readdirSync('/tmp/annuaire', { recursive: true }).find(x => String(x).endsWith('local.json'));
  const raw = JSON.parse(fs.readFileSync(`/tmp/annuaire/${f}`, 'utf8'));
  const vus = new Set();
  for (const r of raw.service || []) {
    const type = ['mairie', 'epci'].find(t => (r.pivot || []).some(p => p.type_service_local === t));
    if (!type) continue;
    const insee = r.code_insee_commune || '', c = pop.get(insee);
    if (type === 'mairie' && (!c || (c.population || 0) < POP_MIN)) continue;
    let site = ((r.site_internet || [])[0] || {}).valeur || '';
    if (!/^https?:\/\//i.test(site)) continue;
    try { site = new URL(site).origin; } catch { continue; }
    if (vus.has(`${type}${site}`)) continue;
    vus.add(`${type}${site}`);
    sites.push({ type, id: insee, nom: type === 'mairie' ? c.nom : r.nom, pop: type === 'mairie' ? c.population || 0 : 0, site });
  }
  try {
    const o = await (await fetch('https://raw.githubusercontent.com/Hfoury/iriscope/sources/sources/offices.json')).json();
    for (const x of Object.values(o.tuiles || {}).flat()) {
      let site = ''; try { site = new URL(x.u).origin; } catch { continue; }
      if (vus.has(`office${site}`)) continue;
      vus.add(`office${site}`);
      sites.push({ type: 'office', id: x.i || '', nom: x.n || '', pop: 0, site });
    }
  } catch (e) { console.log('Offices de tourisme illisibles :', e.message); }
}
const par = t => sites.filter(s => s.type === t).length;
console.log(`Sites à visiter : ${sites.length} (mairies ${par('mairie')}, intercommunalités ${par('epci')}, offices de tourisme ${par('office')}) · communes ≥ ${POP_MIN} hab.`);

async function get(url, ms = 12000) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(ms) });
    if (!r.ok) return { code: r.status, html: '', url: r.url || url };
    return { code: 200, html: (await r.text()).slice(0, 900000), url: r.url || url };
  } catch (e) { return { code: 0, html: '', url, err: String((e.cause && e.cause.code) || e.name || e.message).slice(0, 30) }; }
}

// ——— Les modèles reconnus à coup sûr (le premier qui répond gagne) ; le reste se lit dans les relevés « hôtes » et « chemins » ———
const MODELES = [
  ['eolas', /jquery\.eolas|\/include\/js\/CMS\/|\/include\/js\/core\.js\.php/i],
  ['wordpress', /\/wp-content\/|\/wp-includes\//i],
  ['drupal', /\/sites\/(?:default|all)\/(?:files|themes|modules)|Drupal\.settings|data-drupal-|drupal-settings-json/i],
  ['typo3', /\/typo3conf\/|\/typo3temp\/|\/fileadmin\/|\/_assets\/[0-9a-f]{32}\//i],
  ['joomla', /\/media\/(?:jui|system|vendor|templates)\/|\/components\/com_|\/templates\/[^"'/]+\/(?:css|js)\/|content="Joomla/i],
  ['spip', /spip\.php|\/local\/cache-|\/squelettes(?:-dist)?\//],
  ['ametys', /ametys|\/_plugins\/|\/plugins\/[a-z-]+\/resources\//i],
  ['jahia', /jahia|\/modules\/[A-Za-z0-9_-]+\/(?:css|javascript|img)\//],
  ['liferay', /Liferay\.|\/o\/[a-z0-9-]+-theme\//],
  ['ezpublish', /ezpublish|\/var\/[a-z0-9_]+\/storage\/|\/extension\/[a-z0-9_]+\/design\//i],
  ['wix', /wixstatic\.com|parastorage\.com/i],
  ['jimdo', /jimdo|jimstatic/i],
  ['e-monsite', /e-monsite\.com/i],
  ['google-sites', /sites\.google\.com|googleusercontent\.com\/sitesv/i],
  ['webflow', /webflow\.(?:com|io)/i], ['squarespace', /squarespace/i], ['weebly', /weebly/i], ['webnode', /webnode/i],
];
const SIGNES = [ // agendas d'un tiers ou formats lisibles, repérés sur la page d'accueil
  ['openagenda', /openagenda\.com|cibul\.net/i], ['infolocale', /infolocale/i], ['intramuros', /intramuros/i], ['apidae', /apidae/i], ['tourinsoft', /tourinsoft/i],
  ['datatourisme', /datatourisme/i], ['ics', /\.ics\b|webcal:/i], ['event-jsonld', /"@type"\s*:\s*"Event"/], ['google-agenda', /calendar\.google\.com/i],
  ['tribe', /tribe-events/i], ['mec', /mec-events|modern-events-calendar/i], ['events-manager', /events-manager/i], ['eventon', /eventon/i],
  ['panneaupocket', /panneaupocket/i], ['illiwap', /illiwap/i], ['citykomi', /citykomi/i], ['cityall', /cityall/i],
];
const BANAL = /(^|\.)(google|gstatic|googleapis|googletagmanager|google-analytics|googleusercontent|doubleclick|facebook|fb|fbcdn|twitter|x|t|instagram|youtube|youtu|youtube-nocookie|linkedin|pinterest|tiktok|whatsapp|snapchat|w3|schema|gmpg|cloudflare|cdnjs|jsdelivr|unpkg|jquery|bootstrapcdn|fontawesome|typekit|adobe|apple|microsoft|bing|service-public|legifrance|ameli|caf|ants|wikipedia|wikimedia|openstreetmap|osm|mapbox|leafletjs|vimeo|dailymotion|calameo|issuu|hcaptcha|recaptcha|matomo|axept|tarteaucitron|cookiebot|didomi|onetrust|addthis|sharethis|addtoany|gravatar|wp|w|wordpress|creativecommons|mozilla|maps|goo|bit|youtu|flickr|soundcloud|spotify|deezer|ausha|messenger|telegram|threads|bsky|mastodon)\.(com|org|net|fr|io|be|gl|ly|app|social|me|tv)$|(^|\.)gouv\.fr$/i;
const AGENDA = /agenda|[ée]v[èeé]nement|evenement|manifestation|sortir|calendrier/i;

function empreinte(html, urlFinale) {
  const u = new URL(urlFinale), racine = u.hostname.replace(/^www\./, '');
  const modele = (MODELES.find(([, re]) => re.test(html)) || ['autre'])[0];
  const gen = net((html.match(/<meta[^>]+name=["']generator["'][^>]*content=["']([^"']*)/i) || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]*name=["']generator["']/i) || [])[1]).slice(0, 40);
  const signes = SIGNES.filter(([, re]) => re.test(html)).map(x => x[0]);
  const hotes = new Set(), chemins = new Set();
  for (const [, a] of html.matchAll(/(?:src|href)\s*=\s*["']([^"'\s>]{4,300})["']/gi)) {
    let x; try { x = new URL(a.replace(/&amp;/g, '&'), urlFinale); } catch { continue; }
    if (!/^https?:$/.test(x.protocol)) continue;
    const h = x.hostname.replace(/^www\./, '');
    if (h === racine || h.endsWith(`.${racine}`)) { if (/\.(?:js|css)(?:$|\?)/i.test(x.pathname + x.search)) { const s = x.pathname.split('/').filter(Boolean); if (s.length > 1) chemins.add(`/${s.slice(0, 2).join('/')}`.replace(/\d+/g, '9').slice(0, 40)); } }
    else if (!BANAL.test(h)) hotes.add(h);
  }
  // Liens « agenda » de la page d'accueil, les plus parlants d'abord
  const liens = new Map();
  for (const [, href, texte] of html.matchAll(/<a\b[^>]*?href\s*=\s*["']([^"'#][^"']{0,300})["'][^>]*>([\s\S]{0,400}?)<\/a>/gi)) {
    if (/^(?:mailto|tel|javascript):/i.test(href)) continue;
    const t = net(texte.replace(/<[^>]+>/g, ' ')), note = (/agenda/i.test(href) ? 4 : 0) + (/agenda/i.test(t) ? 2 : 0) + (AGENDA.test(href) || AGENDA.test(t) ? 1 : 0);
    if (!note) continue;
    let x; try { x = new URL(href.replace(/&amp;/g, '&'), urlFinale); } catch { continue; }
    if (!/^https?:$/.test(x.protocol) || /facebook|instagram|twitter|youtube|\.(?:pdf|jpe?g|png)(?:$|\?)/i.test(x.href)) continue;
    const cle = x.origin + x.pathname;
    if (!liens.has(cle) || liens.get(cle).note < note) liens.set(cle, { note, url: x.href, dehors: x.hostname.replace(/^www\./, '') !== racine ? x.hostname.replace(/^www\./, '') : '' });
  }
  const agendas = [...liens.values()].sort((a, b) => b.note - a.note).slice(0, 6);
  const forme = agendas[0] ? `${agendas[0].dehors ? `→${agendas[0].dehors}` : ''}${new URL(agendas[0].url).pathname.toLowerCase().replace(/\d+/g, '9').slice(0, 50)}` : '';
  return { modele, gen, signes, hotes: [...hotes].slice(0, 10), chemins: [...chemins].slice(0, 8), agendas, forme };
}

// ——— 1) La page d'accueil de chaque site ———
const compte = (o, k) => { o[k] = (o[k] || 0) + 1; };
const bilan = {}, bilanType = {}, gens = {}, hotesN = {}, cheminsN = {}, formes = {}, signesN = {}, eolas = [];
async function visite(s) {
  let r = await get(s.site);
  // Second essai en https seulement quand le site a répondu vite par un refus : après un nom introuvable ou un délai dépassé, on n'insiste pas
  if (!r.html && /^http:/.test(s.site) && !['ENOTFOUND', 'TimeoutError', 'AbortError'].includes(r.err)) r = await get(s.site.replace(/^http:/, 'https:'));
  if (!r.html) { compte(bilan, 'muet'); compte(bilanType, `${s.type} muet`); console.log(['S', s.type, s.id, s.pop, net(s.nom), s.site, r.code || r.err || 0, '', 'muet'].join('|')); return; }
  let e; try { e = empreinte(r.html, r.url); } catch (x) { compte(bilan, 'illisible'); return; }
  compte(bilan, e.modele); compte(bilanType, `${s.type} ${e.modele}`); if (e.gen) compte(gens, e.gen.replace(/[\d.]+/g, '').trim() || e.gen);
  for (const h of e.hotes) compte(hotesN, h);
  for (const c of e.chemins) compte(cheminsN, `${e.modele} ${c}`);
  for (const g of e.signes) compte(signesN, g);
  if (e.forme) compte(formes, `${e.modele} ${e.forme}`);
  console.log(['S', s.type, s.id, s.pop, net(s.nom), s.site, r.code, new URL(r.url).hostname, e.modele, e.gen, e.forme, e.signes.join(','), e.hotes.join(','), e.chemins.join(',')].join('|'));
  if (e.modele === 'eolas') eolas.push({ ...s, final: new URL(r.url).origin, agendas: e.agendas, accueil: r.html.length });
}
// PAR visites à la fois, chacune à son rythme : un site lent ne retient pas les autres (par lots, chaque lot attendait son site le plus lent).
// TEMPS_MIN = minutes accordées à cette première partie : passé ce temps on s'arrête, pour que les bilans et la partie 2 sortent toujours.
const TEMPS_MIN = +(process.env.TEMPS_MIN || 70), fin1 = Date.now() + TEMPS_MIN * 60000;
let rang = 0, faits = 0;
await Promise.all(Array.from({ length: PAR }, async () => {
  while (rang < sites.length && Date.now() < fin1) {
    const s = sites[rang++];
    try { await visite(s); } catch (x) { compte(bilan, 'erreur'); }
    if (++faits % 1600 === 0) console.log(`… ${faits}/${sites.length}`, JSON.stringify(bilan));
  }
}));
if (rang < sites.length) console.log(`ARRÊT AU BOUT DE ${TEMPS_MIN} MINUTES : ${sites.length - rang} sites non visités sur ${sites.length} (à partir du rang ${rang})`);
const haut = (o, min, n) => Object.entries(o).filter(x => x[1] >= min).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v} ${k}`).join(' ; ');
console.log('BILAN modèles', JSON.stringify(bilan));
console.log('BILAN par type', JSON.stringify(bilanType));
console.log('BILAN outils déclarés (generator)', haut(gens, 3, 80));
console.log('BILAN agendas de tiers et formats', haut(signesN, 1, 40));
console.log('BILAN hôtes extérieurs (nombre de sites)', haut(hotesN, 6, 220));
console.log('BILAN chemins des scripts et des feuilles de style', haut(cheminsN, 6, 220));
console.log('BILAN formes de la page agenda', haut(formes, 5, 220));

// ——— 2) Le modèle Eolas : la page de l'agenda, le nombre d'événements, une fiche ———
async function sondeEolas(s) {
  const out = ['EOLAS', s.type, s.id, s.pop, net(s.nom), s.site];
  const essais = s.agendas.filter(a => !a.dehors).slice(0, 5);
  let trouve = null; const vus = [];
  for (const a of essais) {
    await sleep(1000);
    const r = await get(a.url, 20000), l = lireListeEolas(r.html);
    const marques = [...new Set([...(r.html.match(/TPL_[A-Z_]*AGENDA[A-Z_]*/g) || []), ...(r.html.match(/AGD_[A-Z]+/g) || [])])].slice(0, 8).join(',');
    vus.push(`${new URL(a.url).pathname.slice(0, 60)} → ${l.arts.length}/${l.total} [${marques}]`);
    if (l.arts.length) { trouve = { r, l }; break; }
    if (!trouve && /\/evenement\/\d+\/|TPL_[A-Z_]*AGENDA|AGD_/.test(r.html)) trouve = { r, l, autre: true };
  }
  if (!trouve) { console.log([...out, 'PAS D’AGENDA RECONNU', vus.join(' ; ') || 'aucun lien « agenda » sur la page d’accueil'].join('|')); return 'sans agenda reconnu'; }
  const fin = new URL(trouve.r.url), agenda = `${fin.origin}/${fin.pathname.split('/').filter(Boolean).pop() || ''}`;
  if (trouve.autre && !trouve.l.arts.length) {
    // Agenda Eolas d'une autre facture : on relève de quoi écrire sa variante
    const h = trouve.r.html, classes = [...new Set((h.match(/class="[^"]*(?:agenda|event|evenement)[^"]*"/gi) || []).map(x => x.toLowerCase()))].slice(0, 12).join(' ');
    const liensN = {}; for (const [, p] of h.matchAll(/href="(?:https?:\/\/[^"/]+)?(\/[^"?#]*\d[^"?#]*)"/g)) compte(liensN, p.replace(/\d+/g, '9').replace(/9-[a-z0-9-]+/g, '9-x').slice(0, 50));
    console.log([...out, 'AGENDA D’UNE AUTRE FACTURE', agenda, vus.join(' ; '), classes, haut(liensN, 3, 8)].join('|'));
    return 'agenda d’une autre facture';
  }
  await sleep(1000);
  const f = lireListeEolas((await get(`${agenda}?Find=1&AGD_PERIODE=PERIODE_DUAU&AGD_DATEDEBUT=${encodeURIComponent(fr(from))}&AGD_DATEFIN=${encodeURIComponent(fr(to))}&mp=100`, 25000)).html);
  await sleep(1000);
  const lien = (f.arts[0] || trouve.l.arts[0]).lien, fh = (await get(lien, 20000)).html, fiche = lireFicheEolas(fh);
  const ok = fiche.p.length > 0;
  const bloc = ok ? '' : net((fh.match(/class="infosPratiques">([\s\S]{0,1500})/) || fh.match(/<h1[\s\S]{0,1800}/) || [''])[0].replace(/<script[\s\S]*?<\/script>/g, ' ')).slice(0, 900);
  console.log([...out, ok ? 'LU' : 'FICHE NON LUE', agenda, `tout : ${trouve.l.arts.length}/${trouve.l.total}`, `30 jours : ${f.arts.length}/${f.total} en ${f.pages} p.`,
    `fiche : ${JSON.stringify({ t: fiche.titre.slice(0, 40), cat: fiche.cat.slice(0, 30), p: fiche.p.slice(0, 2), c: fiche.commune, a: fiche.adresse.slice(0, 40), l: fiche.lieu.slice(0, 30), pt: fiche.lat != null })}`, lien, bloc].join('|'));
  return ok ? 'lu' : 'fiche non lue';
}
const bilanE = {};
console.log(`Sites Eolas : ${eolas.length}`);
let rangE = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (rangE < eolas.length) {
    const s = eolas[rangE++];
    compte(bilanE, await sondeEolas(s).catch(e => { console.log(['EOLAS', s.type, s.id, s.pop, net(s.nom), s.site, 'ERREUR', String(e.message).slice(0, 80)].join('|')); return 'erreur'; }));
  }
}));
console.log('BILAN Eolas', JSON.stringify(bilanE));
