// Relevé de ce que donnent à lire les agendas WordPress pas encore lus (26 déc 2026). Ne publie rien : tout va dans le journal du
// workflow (diag-agendas-mairies.yml, entrée « outil » = diag-wordpress-types.mjs).
// Le relevé des agendas WordPress (diag-wordpress-agendas.mjs) a trouvé 1 283 sites dont l'agenda n'est ni un flux Créasit ni
// l'extension « The Events Calendar » : un type d'articles « agenda », « evenement », Events Manager, Modern Events Calendar… Avant
// d'écrire leur lecteur, ce relevé regarde, site par site, où se lisent la date et le lieu d'une sortie.
// Il part de outils/essais/wordpress-types-candidats.txt (une ligne par site : genre|code|population|nom|site|types ; types =
// « type→adresse dans l'interface », séparés par des virgules). Pour chaque site et chacun de ses types d'agenda (deux au plus),
// cinq lectures espacées :
//   INTERFACE : /wp-json/wp/v2/<adresse>?per_page=5 → les champs du premier article qui ressemblent à une date ou à un lieu
//   FLUX      : /feed/?post_type=<type> → les balises propres au site dans le premier article (comme le flux Créasit)
//   ICAL      : le calendrier que l'extension publie, quand son adresse est connue (Events Manager : /events.ics…)
//   FICHE     : la page du premier article, lue par lireFicheLibre (mairies.mjs) → dates et lieu trouvés ou non
//   LISTE     : la page qui range les articles du type (le dossier de la fiche) → nombre de fiches qu'elle annonce
// Lignes : W2|genre|code|population|nom|site|type|adresse|INTERFACE …|FLUX …|ICAL …|FICHE …|LISTE …
// Le relevé lit d'abord le fichier robots.txt du site et ne lit aucune page que ce fichier ferme aux robots (robotsPermet,
// politesse.mjs) : la ligne dit alors « interdit par robots.txt ».
// Un site déclaré par plusieurs communes n'est visité qu'une fois. Politesse par hébergeur (politesse.mjs).
import fs from 'node:fs';
import { ent, lireFicheLibre } from './mairies.mjs';
import { reperer, passe, robotsPermet } from './politesse.mjs';

const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const net = s => String(s ?? '').replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
const compte = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const from = new Date().toISOString().slice(0, 10);
const TEMPS_MIN = +(process.env.TEMPS_MIN || 100);
// Types laissés : journal de Jetpack, modèles de répétition, extensions qui recopient OpenAgenda ou la base du tourisme (lues ailleurs)
const SAUTE = /^(?:jp_act_log_event|event-recurring|open_agenda|stec_cron_event|tribe_events)$|apidae/;
const ORDRE = ['event', 'mec-events', 'agenda', 'evenement', 'evenements', 'ajde_events', 'lsvr_event', 'event_listing'];
const rang = t => { const i = ORDRE.indexOf(t); return i < 0 ? 99 : i; };
// Calendriers ou flux propres à une extension, à essayer dans l'ordre
const ICAL = { event: ['/events.ics', '/?ical=1', '/?feed=eo-events'], 'mec-events': ['/?mec-ical-feed=1'], event_listing: ['/?feed=event_feed'] };

const parSite = new Map();
for (const l of fs.readFileSync(process.env.SITES_FILE || new URL('./essais/wordpress-types-candidats.txt', import.meta.url), 'utf8').split('\n').filter(Boolean)) {
  const [genre, id, pop, nom, site, types] = l.split('|');
  if (!parSite.has(site)) parSite.set(site, { site, qui: [], types: new Map() });
  const s = parSite.get(site); s.qui.push({ genre, id, pop, nom });
  for (const t of (types || '').split(',').filter(Boolean)) { const [type, base] = t.split('→'); if (!SAUTE.test(type) && !(base || '').includes('/')) s.types.set(type, base || type); }
}
const sites = [...parSite.values()].filter(s => s.types.size);

async function get(url, max = 1500000) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
    return { code: r.status, total: r.headers.get('x-wp-total') || '', texte: r.ok ? (await r.text()).slice(0, max) : '' };
  } catch (e) { return { code: String((e.cause && e.cause.code) || e.name).slice(0, 24), total: '', texte: '' }; }
}

// Toutes les valeurs simples d'un article de l'interface, avec leur chemin (« acf.date_debut », « meta._event_start[0] »)
const HORS = new Set(['_links', 'content', 'excerpt', 'yoast_head', 'yoast_head_json', 'guid', 'class_list']);
function feuilles(o, chemin = '', out = [], prof = 0) {
  if (o == null || prof > 5 || out.length > 500) return out;
  if (Array.isArray(o)) { o.slice(0, 2).forEach((v, i) => feuilles(v, `${chemin}[${i}]`, out, prof + 1)); return out; }
  if (typeof o === 'object') { for (const [k, v] of Object.entries(o)) if (!HORS.has(k)) feuilles(v, chemin ? `${chemin}.${k}` : k, out, prof + 1); return out; }
  out.push([chemin, o]); return out;
}
const MOIS = /\b\d{1,2}(?:er)? (?:janv|f[ée]vr|mars|avr|mai|juin|juil|ao[uû]t|sept|oct|nov|d[ée]c)/i;
function enDate(v) {
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2})?/.test(s) || /^(?:20[12]\d)(?:0[1-9]|1[0-2])(?:[0-2]\d|3[01])$/.test(s) || /^\d{1,2}\/\d{1,2}\/\d{4}/.test(s)) return true;
  if (/^\d{10}$/.test(s) && +s > 1420070400 && +s < 2082758400) return true;
  return s.length < 60 && MOIS.test(s);
}
const STD = /^(?:date|date_gmt|modified|modified_gmt)$/;
const CLES_STD = new Set(['id', 'date', 'date_gmt', 'guid', 'modified', 'modified_gmt', 'slug', 'status', 'type', 'link', 'title', 'content', 'excerpt', 'author', 'featured_media', 'comment_status', 'ping_status', 'template', 'meta', 'class_list', 'acf', '_links', 'parent', 'menu_order', 'format', 'sticky', 'categories', 'tags', 'yoast_head', 'yoast_head_json']);
function lireInterface(r) {
  let j = null; try { j = JSON.parse(r.texte); } catch { /* pas du JSON */ }
  if (!Array.isArray(j)) return { dit: `INTERFACE ${r.code}${typeof r.code === 'number' ? ' fermée' : ''}`, ok: false };
  if (!j.length) return { dit: `INTERFACE ${r.code} vide`, ok: false };
  const a = j[0], f = feuilles(a);
  const dates = f.filter(([c, v]) => !STD.test(c) && enDate(v)).slice(0, 8).map(([c, v]) => `${c}=${String(v).slice(0, 25)}`);
  const lieux = f.filter(([c, v]) => /lieu|location|adresse|address|venue|place|ville|city|commune|salle|lat|lng|lon/i.test(c) && String(v).trim() && String(v).length < 120).slice(0, 6).map(([c, v]) => `${c}=${String(v).slice(0, 40)}`);
  const cles = o => (o && typeof o === 'object' && !Array.isArray(o) ? Object.keys(o) : []);
  const autres = Object.keys(a).filter(k => !CLES_STD.has(k)).slice(0, 14);
  return {
    ok: true, dates: dates.length, lien: a.link || '',
    dit: `INTERFACE ${r.code} ${j.length} sur ${r.total || '?'} ; publié ${String(a.date || '').slice(0, 10)} ; dates: ${dates.join(' ; ') || 'aucune'} ; lieux: ${lieux.join(' ; ') || 'aucun'} ; acf: ${cles(a.acf).slice(0, 14).join(',') || '-'} ; meta: ${cles(a.meta).slice(0, 14).join(',') || '-'} ; autres: ${autres.join(',') || '-'}`,
  };
}
const BAL_STD = /^(?:title|link|comments|pubDate|dc:creator|category|guid|description|content:encoded|wfw:commentRss|slash:comments|post-id|enclosure|source|media:[a-z]+|atom:[a-z]+)$/i;
function lireFlux(r) {
  const it = (r.texte.match(/<item\b[^>]*>([\s\S]*?)<\/item>/) || [])[1];
  if (!it) return { dit: `FLUX ${r.code}${typeof r.code !== 'number' ? '' : /<rss|<feed/.test(r.texte) ? ' vide' : ' fermé'}`, ok: false, dates: 0 };
  const sans = it.replace(/<(description|content:encoded)\b[^>]*>[\s\S]*?<\/\1>/g, '');
  const propres = [...sans.matchAll(/<([A-Za-z_][\w:.-]*)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)].filter(m => !BAL_STD.test(m[1])).map(m => [m[1], ent(m[2])]);
  const lien = ent((it.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '');
  return { ok: true, lien, dates: propres.filter(([, v]) => enDate(v)).length, dit: `FLUX ${r.code} ${(r.texte.match(/<item\b/g) || []).length} articles ; balises propres: ${propres.slice(0, 14).map(([k, v]) => `${k}=${v.slice(0, 25)}`).join(' ; ') || 'aucune'}` };
}
function lireIcal(chemin, r) {
  const n = (r.texte.match(/BEGIN:VEVENT/g) || []).length;
  if (!/BEGIN:VCALENDAR/.test(r.texte)) { const f = /<rss/.test(r.texte) ? lireFlux(r) : null; return f && f.ok ? { ok: f.dates > 0, dit: `ICAL ${chemin} = ${f.dit}` } : { ok: false, dit: `ICAL ${chemin} ${r.code} non` }; }
  const ev = (r.texte.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/) || [''])[0], l = k => (ev.match(new RegExp(`^${k}[^\\r\\n]*`, 'm')) || [''])[0].slice(0, 60);
  return { ok: n > 0, dit: `ICAL ${chemin} ${r.code} ${n} sorties ; ${l('DTSTART')} ; ${l('DTEND')} ; ${l('LOCATION') ? 'lieu' : 'sans lieu'} ; ${l('GEO') ? 'point' : 'sans point'} ; ${l('URL') ? 'lien' : 'sans lien'} ; ${l('SUMMARY')}` };
}
function lireFiche(lien, r) {
  if (!r.texte) return { ok: false, dit: `FICHE ${r.code} illisible ${lien}` };
  const f = lireFicheLibre(r.texte, lien, from), ld = /"@type"\s*:\s*\[?\s*"[A-Za-z]*Event"/.test(r.texte), tm = (r.texte.match(/<time\b[^>]*datetime="([^"]+)"/) || [])[1] || '';
  return {
    ok: f.p.length > 0, ld,
    dit: `FICHE ${lien} ; titre: ${f.titre.slice(0, 50)} ; dates lues: ${f.p.length}${f.p[0] ? ` (${f.p[0].s}${f.p[0].e !== f.p[0].s ? `→${f.p[0].e}` : ''} ${f.p[0].st})` : ''} ; lieu: ${[f.lieu, f.adresse, f.cp, f.commune].filter(Boolean).join(', ').slice(0, 70) || 'aucun'}${f.lat ? ' ; point' : ''} ; données Event: ${ld ? 'oui' : 'non'} ; time: ${tm.slice(0, 25) || 'non'} ; startDate: ${/itemprop="startDate"/.test(r.texte) ? 'oui' : 'non'}`,
  };
}

// La page qui range les articles d'un type : combien de fiches annonce-t-elle ? (liens rangés dans son dossier, hors pages suivantes et flux)
const hote = u => u.hostname.replace(/^www\./, '');
function lireListe(url, r) {
  if (!r.texte) return { n: 0, premier: '', dit: `LISTE ${url} ${r.code}` };
  const dossier = new URL(url).pathname, vus = new Set();
  for (const m of r.texte.matchAll(/href="([^"#]+)"/g)) {
    let u; try { u = new URL(m[1].replace(/&amp;/g, '&'), url); } catch { continue; }
    if (hote(u) !== hote(new URL(url)) || !u.pathname.startsWith(dossier) || u.pathname === dossier) continue;
    if (/^(?:page|feed)\//.test(u.pathname.slice(dossier.length)) || /\.(?:jpe?g|png|pdf|ics|xml|css|js)$/i.test(u.pathname)) continue;
    vus.add(u.origin + u.pathname);
  }
  return { n: vus.size, premier: [...vus][0] || '', dit: `LISTE ${url} ${r.code} ${vus.size} fiches annoncées` };
}

await reperer(sites);
console.log(`Sites WordPress à agenda pas encore lu : ${sites.length} (déclarés par ${[...parSite.values()].reduce((n, s) => n + s.qui.length, 0)} communes, intercommunalités ou offices)`);
const bilan = {};
const reste = await passe(sites, { par: 24, max24: 2, max16: 4, ecart: 300 }, async s => {
  const types = [...s.types.entries()].sort((a, b) => rang(a[0]) - rang(b[0])).slice(0, 2);
  // Ce que le site demande aux robots : une page fermée n'est pas lue
  const rb = await get(`${s.site}/robots.txt`, 300000), regles = rb.code === 200 ? rb.texte : '';
  const lit = async (url, max) => {
    const u = new URL(url);
    if (!robotsPermet(regles, u.pathname + u.search).ok) return { code: 'interdit par robots.txt', total: '', texte: '' };
    await sleep(700); return get(url, max);
  };
  for (const [type, base] of types) {
    // Beaucoup de sites ferment aux robots toute adresse à paramètres (« Disallow: /*? ») : l'interface se lit alors sans paramètre
    const avec = `/wp-json/wp/v2/${base}?per_page=5`, nue = `/wp-json/wp/v2/${base}`, sansParam = !robotsPermet(regles, avec).ok && robotsPermet(regles, nue).ok;
    const i = lireInterface(await lit(`${s.site}${sansParam ? nue : avec}`));
    if (sansParam) i.dit = i.dit.replace('INTERFACE', 'INTERFACE sans paramètre');
    const x = lireFlux(await lit(`${s.site}/feed/?post_type=${type}`));
    let c = { ok: false, dit: 'ICAL -' };
    for (const chemin of ICAL[type] || []) { c = lireIcal(chemin, await lit(`${s.site}${chemin}`)); if (c.ok) break; }
    // La liste : le dossier de la fiche (« /agenda/loto/ » → « /agenda/ ») ; sans fiche connue, le dossier au nom du type
    let lien = [i.lien, x.lien].find(l => l && l.startsWith('http')) || '', l = { n: 0, premier: '', dit: 'LISTE -' };
    const dossier = lien ? new URL('.', lien.replace(/\/$/, '')).href : `${s.site}/${type}/`;
    if (new URL(dossier).pathname !== '/') l = lireListe(dossier, await lit(dossier));
    lien = lien || l.premier;
    let f = { ok: false, dit: 'FICHE -' };
    if (lien) f = lireFiche(lien, await lit(lien));
    for (const q of s.qui) console.log(['W2', q.genre, q.id, q.pop, net(q.nom), s.site, type, base, net(i.dit), net(x.dit), net(c.dit), net(f.dit), net(l.dit)].join('|'));
    const voie = i.ok && i.dates ? 'dates dans l’interface' : c.ok ? 'calendrier de l’extension' : x.ok && x.dates ? 'dates dans le flux' : f.ok ? `fiche lisible${f.ld ? ' (données Event)' : ''}${l.n > 1 ? '' : ', sans liste'}` : i.ok || x.ok || l.n ? 'articles sans date lisible' : 'fermé';
    compte(bilan, `${type} : ${voie}`); compte(bilan, `TOUS : ${voie}`);
    for (const [k, d] of [['interface', i.dit], ['flux', x.dit], ['fiche', f.dit], ['liste', l.dit]]) if (/interdit par robots/.test(d)) compte(bilan, `ROBOTS : ${k} interdit`);
  }
}, { finAvant: Date.now() + TEMPS_MIN * 60000, suivi: (f, n) => { if (f % 200 === 0) console.log(`… ${f}/${n}`); } });
if (reste) console.log(`ARRÊT AU BOUT DE ${TEMPS_MIN} MINUTES : ${reste} sites non visités sur ${sites.length}`);
console.log('BILAN par type et par voie de lecture', JSON.stringify(Object.fromEntries(Object.entries(bilan).sort())));
