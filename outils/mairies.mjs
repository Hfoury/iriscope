// Agendas publics des MAIRIES et OFFICES DE TOURISME PUBLICS (règle d'Hervé du 22 déc 2026, remplace celle du 15 déc).
// Base : Code des relations entre le public et l'administration, art. L. 321-1 (information publiée par une administration = réutilisable),
// L. 322-1 (ne pas altérer, citer la source et la date de mise à jour), L. 321-3 (le droit sur les bases de données ne bloque pas).
// Repris même si les mentions légales du site l'interdisent, mais FAITS SEULS : titre, date, heure, lieu, nom de la source, lien.
// Ni texte (d vide), ni photo, ni affiche (droits des tiers, L. 321-2). Retrait dès que la mairie ou l'office le demande : on enlève sa ligne.
// Offices de tourisme en ASSOCIATION et sources privées : jamais ici, accord écrit obligatoire (accords-ecrits-sources).
// Un lecteur par modèle de site (voir LECTEURS, en bas) : flux Créasit, The Events Calendar, Eolas (Quimper).
// Premier lecteur : sites WordPress qui exposent leur agenda en flux (« /feed/?post_type=agenda&paged=N »), comme Saint-Gilles-Croix-de-Vie.
// Le flux ne donne pas de coordonnées : la sortie est posée au centre de la commune, le lieu écrit par la mairie va dans « a ».
// Un lieu situé dans une AUTRE commune (code postal différent) est écarté : on ne devine pas une adresse.
import fs from 'node:fs';
import { reperer, passe } from './politesse.mjs';
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const ent = s => String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ')
  .replace(/&#8211;|&ndash;/g, '–').replace(/&#8217;|&rsquo;/g, '’').replace(/&#038;|&#38;|&amp;/g, '&').replace(/&quot;|&#8220;|&#8221;/g, '"')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
export const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const champ = (it, k) => ent((it.match(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`)) || [])[1]);
const jour = v => { const m = String(v || '').match(/^(\d{4})(\d{2})(\d{2})$/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };
const heure = v => { const m = String(v || '').match(/^(\d{1,2})\s*h\s*(\d{2})?$/i); return m && +m[1] < 24 ? `${m[1].padStart(2, '0')}:${m[2] || '00'}` : ''; };
// Vie municipale qui n'est pas une sortie : conseils, permanences, réunions, cérémonies de vœux réservées…
const HORS = /conseils? municipa|permanence|r[ée]unions? publiques?|r[ée]unions? d.information|commission|enqu[êe]te publique|collecte de sang|dons? (du|de) sang|accompagnement [àa] la scolarit|\bCLAS\b|inscriptions? (scolaire|sur les listes)/i;

// Liste des mairies (outils/mairies-liste.json), relevée par le diagnostic du 22 déc 2026 (outils/diag-agendas-mairies.mjs) :
// forme « creasit » (flux WordPress d'agenda, comme Saint-Gilles) ou « tribe » (extension The Events Calendar).
// RETRAIT sur demande d'une mairie : enlever sa ligne du fichier, rien d'autre.
export const LISTE = JSON.parse(fs.readFileSync(new URL('./mairies-liste.json', import.meta.url), 'utf8'));

export function lireFlux(xml) {
  return [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => ({
    titre: champ(it, 'title'), lien: champ(it, 'link'), cats: [...it.matchAll(/<category>([\s\S]*?)<\/category>/g)].map(m => ent(m[1])),
    s: jour(champ(it, 'date_de_debut_agenda')), e: jour(champ(it, 'date_de_fin_agenda')), st: heure(champ(it, 'heure_de_debut_agenda')), et: heure(champ(it, 'heure_de_fin_agenda')),
    lieu: champ(it, 'lieu_agenda'), img: [...it.matchAll(/<image_a_la_une>([\s\S]*?)<\/image_a_la_une>/g)].map(m => ent(m[1])).filter(u => /^https:\/\//.test(u)).pop() || '',
    num: champ(it, 'id_evenement_agenda'),
  }));
}

// Article du flux → sortie, ou { motif } quand on l'écarte.
export function enSortie(m, a, from, to) {
  if (!a.titre || !a.lien.startsWith(new URL(m.site).origin)) return { motif: 'sans titre ou lien hors du site' };
  if (!a.s) return { motif: 'sans date' };
  const e = a.e && a.e >= a.s ? a.e : a.s;
  if (e < from || a.s > to) return { motif: 'hors période' };
  if (HORS.test(a.titre) || a.cats.some(c => (m.horsCat && m.horsCat.test(c)) || HORS.test(c))) return { motif: 'vie municipale' };
  const cpLieu = (a.lieu.match(/\b\d{5}\b/) || [])[0];
  if (cpLieu && !m.cps.includes(cpLieu)) return { motif: 'lieu dans une autre commune' };
  const k = a.cats.map(norm).filter(x => x.length < 25 && !/^agenda /.test(x)).slice(0, 3);
  const ev = { id: `mairie-${m.insee}-${a.num || a.lien.replace(/\W+/g, '-').slice(-40)}`, t: a.titre.slice(0, 140), lat: m.lat, lon: m.lon, c: m.nom, a: a.lieu.replace(/\s*-?\s*\b\d{5}\b.*$/, '').slice(0, 80), cp: m.cps[0],
    p: [{ s: a.s, e, st: a.st, et: a.et }], d: '', k, u: a.lien, s: m.nomSource };
  // Aucune image : les affiches appartiennent souvent à des tiers (règle du 22 déc 2026).
  return { ev };
}

async function page(url) {
  for (let k = 0; k < 3; k++) {
    try { const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }); if (r.status === 404) return ''; if (r.ok) return await r.text(); } catch (e) { /* nouvel essai */ }
    await sleep(3000 * (k + 1));
  }
  throw new Error(`flux illisible ${url}`);
}

// Lit toutes les pages du flux Créasit d'une mairie (30 au plus, une seconde entre deux pages). Renvoie { events, ecartes: { motif: n } }.
export async function lireMairie(m, from, to) {
  const flux = `${m.site}/feed/?post_type=agenda`, vus = new Set(), events = [], ecartes = {};
  for (let n = 1; n <= 30; n++) {
    const arts = lireFlux(await page(n === 1 ? flux : `${flux}&paged=${n}`));
    if (!arts.length) break;
    for (const a of arts) {
      const cle = `${norm(a.titre)}|${a.s}|${a.st}`; // même titre, même jour, même heure = doublon du site
      if (vus.has(cle)) { ecartes.doublon = (ecartes.doublon || 0) + 1; continue; }
      vus.add(cle);
      const r = enSortie(m, a, from, to);
      if (r.ev) events.push(r.ev); else ecartes[r.motif] = (ecartes[r.motif] || 0) + 1;
    }
    await sleep(1000);
  }
  return { events, ecartes };
}

// Extension WordPress « The Events Calendar » : API publique /wp-json/tribe/events/v1/events (faits seuls, même règle).
export async function lireTribe(m, from, to) {
  const events = [], ecartes = {};
  for (let n = 1; n <= 10; n++) {
    const txt = await page(`${m.site}/wp-json/tribe/events/v1/events?per_page=50&page=${n}&start_date=${from}&end_date=${to}`);
    let j = null; try { j = JSON.parse(txt); } catch { break; }
    for (const x of (j && j.events) || []) {
      const titre = ent(x.title), v = x.venue && !Array.isArray(x.venue) ? x.venue : {};
      if (!titre || !/^\d{4}-\d{2}-\d{2}/.test(x.start_date || '')) { ecartes['sans titre ou date'] = (ecartes['sans titre ou date'] || 0) + 1; continue; }
      if (HORS.test(titre)) { ecartes['vie municipale'] = (ecartes['vie municipale'] || 0) + 1; continue; }
      const vlat = +v.geo_lat, vlon = +v.geo_lng, zip = String(v.zip || '').trim();
      const geo = Number.isFinite(vlat) && Number.isFinite(vlon) && vlat && vlon ? { lat: vlat, lon: vlon } : null;
      if (!geo && /^\d{5}$/.test(zip) && !m.cps.includes(zip)) { ecartes['lieu dans une autre commune'] = (ecartes['lieu dans une autre commune'] || 0) + 1; continue; }
      const s = x.start_date.slice(0, 10), e = (x.end_date || '').slice(0, 10) >= s ? x.end_date.slice(0, 10) : s;
      const st = x.all_day ? '' : x.start_date.slice(11, 16), et = x.all_day ? '' : (x.end_date || '').slice(11, 16);
      events.push({ id: `mairie-${m.insee}-t${x.id}`, t: titre.slice(0, 140), ...(geo || { lat: m.lat, lon: m.lon }), c: !/^\d{5}$/.test(zip) || m.cps.includes(zip) ? m.nom : ent(v.city).toLowerCase().replace(/(^|[\s'-])\p{L}/gu, x => x.toUpperCase()) || m.nom,
        a: ent(v.venue || v.address).slice(0, 80), cp: /^\d{5}$/.test(zip) ? zip : m.cps[0], p: [{ s, e, st, et }], d: '',
        k: (x.categories || []).map(c => norm(ent(c.name))).filter(c => c && c.length < 25).slice(0, 3), u: x.url || '', s: m.nomSource });
    }
    if (!j || !j.next_rest_url) break;
    await sleep(1000);
  }
  return { events, ecartes };
}

// ——— Modèle « Eolas » (25 déc 2026, ordre d'Hervé : « toutes les villes qui sont sous ce même modèle d'agenda ») ———
// Sites faits avec l'outil de l'éditeur Eolas (Grenoble), reconnaissables à leurs scripts /include/js/CMS/jquery.eolas*.js.
// Premier site lu : la Ville de Quimper (https://www.quimper.bzh/151-agenda-des-evenements.htm), ni WordPress ni Créasit.
// LISTE : <page de l'agenda>?Find=1&AGD_PERIODE=PERIODE_DUAU&AGD_DATEDEBUT=jj/mm/aaaa&AGD_DATEFIN=jj/mm/aaaa&mp=100&ip=N
//   (le site trie lui-même la période demandée, 100 lignes par page). Elle ne donne ni l'année, ni l'heure, ni le lieu.
// FICHE : /evenement/<n°>/<page>-<nom>.htm : « Le jj/mm/aaaa » ou « Du … au … », une ligne par période (jour + « De 09:00 à 12:00 »),
//   commune, adresse, nom du lieu et point sur la carte. Une fiche par seconde, jamais plus.
// Faits seuls, comme pour les autres mairies : ni le texte de présentation, ni l'image, ni l'organisateur, ni son téléphone.
const MOIS = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };
const iso = (a, m, j) => `${a}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
const vraie = d => { const t = new Date(`${d}T12:00:00Z`); return !Number.isNaN(+t) && t.toISOString().slice(0, 10) === d; };
const ecart = (a, b) => Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86400000;
const km = (a, b, c, d) => Math.hypot((a - c) * 111, (b - d) * 111 * Math.cos(a * Math.PI / 180));
const jjmmaaaa = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export function lireListeEolas(html) {
  const h = String(html), nav = h.match(/(\d+)\s+r[ée]sultats?\s+sur\s+(\d+)\s*-\s*Page\s*<strong>\s*(\d+)\s*<\/strong>\s*\/\s*(\d+)/);
  const bloc = (h.match(/<ul class="liste agenda[\s\S]*?<\/ul>/) || [''])[0];
  const arts = [...bloc.matchAll(/<li class="item">([\s\S]*?)<\/li>/g)].map(([, li]) => {
    const l = li.match(/href="([^"]*\/evenement\/(\d+)\/[^"]*)"/) || [];
    return { lien: ent(l[1]), num: l[2] || '', titre: ent((li.match(/class="titreEvent">([\s\S]*?)<\/h\d>/) || [])[1]), cat: ent((li.match(/class="theme">([\s\S]*?)<\/span>/) || [])[1]) };
  }).filter(a => a.num && a.titre);
  return { total: nav ? +nav[2] : arts.length, pages: nav ? +nav[4] : 1, arts };
}

// « 27 décembre », « 21 > 28 décembre », « 24 décembre > 03 janvier » : jour et mois sans année. L'année vient de la date du haut de la fiche
// (pour la première période) puis de la période d'avant : on prend l'année qui tombe le plus près. Une fin avant le début = l'année suivante.
function periodeEolas(texte, repere) {
  const m = norm(texte).match(/^(\d{1,2})(?:er)?\s*([a-z]+)?\s*(\d{4})?(?:\s*>\s*(\d{1,2})(?:er)?\s*([a-z]+)?\s*(\d{4})?)?$/);
  if (!m) return null;
  const m1 = MOIS[m[2] || m[5]], m2 = m[4] ? MOIS[m[5] || m[2]] : 0;
  if (!m1 || (m[4] && !m2)) return null;
  const a0 = +repere.slice(0, 4);
  const s = m[3] ? iso(m[3], m1, m[1]) : [a0 - 1, a0, a0 + 1].map(a => iso(a, m1, m[1])).filter(vraie).sort((x, y) => ecart(x, repere) - ecart(y, repere))[0];
  if (!s || !vraie(s)) return null;
  let e = s;
  if (m[4]) { e = iso(m[6] || s.slice(0, 4), m2, m[4]); if (e < s && !m[6]) e = iso(+s.slice(0, 4) + 1, m2, m[4]); }
  return vraie(e) && e >= s ? { s, e } : null;
}
// « De 09:00 à 12:00 » (00:00 à 00:00 = heure non donnée), « À 20:30 », « 20h30 ». Un texte libre de plusieurs horaires n'est pas deviné.
function heuresEolas(texte) {
  const t = norm(texte).replace(/\s+/g, ' ').trim(), hh = (h, mn) => (+h < 24 && +(mn || 0) < 60 ? `${String(h).padStart(2, '0')}:${mn || '00'}` : '');
  const H = '(\\d{1,2})\\s*(?:h|:)\\s*(\\d{2})?';
  let m = t.match(new RegExp(`^(?:de |entre )?${H}\\s*(?:a|-|–|et)\\s*${H}$`));
  if (m) { const st = hh(m[1], m[2]), et = hh(m[3], m[4]); return st === '00:00' && et === '00:00' ? { st: '', et: '' } : { st, et: et > st ? et : '' }; }
  m = t.match(new RegExp(`^(?:a |des |a partir de )?${H}$`));
  const st = m ? hh(m[1], m[2]) : '';
  return { st: st === '00:00' ? '' : st, et: '' }; // « à 00:00 » = heure non donnée, pas minuit
}

export function lireFicheEolas(html) {
  const h = String(html), li = k => ent((h.match(new RegExp(`<li class="${k}">([\\s\\S]*?)</li>`)) || [])[1]);
  const haut = [...ent((h.match(/<span class="date">([\s\S]*?)<\/span>/) || [])[1]).matchAll(/(\d{2})\/(\d{2})\/(\d{4})/g)].map(m => `${m[3]}-${m[2]}-${m[1]}`).filter(vraie);
  const p = []; let repere = haut[0] || '';
  for (const [, x] of ((h.match(/<ul class="periodes">([\s\S]*?)<\/ul>/) || [])[1] || '').matchAll(/<li>([\s\S]*?)<\/li>/g)) {
    const [j, hr = ''] = x.split(/<span class="hour">/), d = repere && periodeEolas(ent(j), repere);
    if (!d) continue;
    p.push({ ...d, ...heuresEolas(ent(hr.replace(/<br\s*\/?>/gi, ' ; ')).replace(/[\s;]+$/, '')) }); repere = d.s;
  }
  // Fiche sans ligne de période lisible : la date du haut suffit (« Le … » ou « Du … au … »), sans heure.
  if (!p.length && haut[0]) p.push({ s: haut[0], e: haut[1] >= haut[0] ? haut[1] : haut[0], st: '', et: '' });
  const pt = h.match(/addMarker\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
  return { titre: ent((h.match(/<div class="fiche[^"]*">\s*<h2>([\s\S]*?)<\/h2>/) || [])[1]), cat: ent((h.match(/<div class="nombre">([\s\S]*?)<\/div>/) || [])[1]), p,
    commune: li('commune'), adresse: li('adresse_localisation'), lieu: li('lieu'), ...(pt && +pt[1] && +pt[2] ? { lat: +pt[1], lon: +pt[2] } : {}) };
}

// Ces agendas reçoivent aussi les annonces des associations : on écarte ce qui n'est pas une sortie.
// 1) Une annonce qui court sur plus de trois mois (« Cours d'aquarelle » de septembre à juin, « Inscription : sport pour tous ») est une
//    annonce de saison, pas une sortie. Seules les expositions durent vraiment aussi longtemps : elles sont gardées.
// 2) Les réunions d'entraide (Alcooliques anonymes, groupes de parole) : utiles, mais ce ne sont pas des sorties.
const EXPO = /exposition|\bexpo\b|mus[ée]e/i;
const ENTRAIDE = /alcooliques? anonymes?|narcotiques? anonymes?|\bal-?anon\b|groupes? de parole/i;
// Une seule règle pour tous les modèles lus fiche par fiche (Eolas, Neopse) : rend le motif d'écart, ou '' quand c'est bien une sortie.
// « p » = les périodes qui tombent dans la fenêtre. Choix d'Hervé à lire dans le catalogue (onglet « Essai sur Quimper »).
export function pasUneSortie(titre, cats, p) {
  if (HORS.test(titre) || cats.some(c => HORS.test(c))) return 'vie municipale';
  if (ENTRAIDE.test(titre)) return "réunion d'entraide";
  if (p.every(x => ecart(x.s, x.e) > 92) && !EXPO.test(`${titre} ${cats.join(' ')}`)) return 'annonce de saison (plus de trois mois)';
  return '';
}

// Ligne de la liste + fiche → sortie, ou { motif } quand on l'écarte.
export function enSortieEolas(m, a, f, from, to) {
  const p = f.p.filter(x => x.e >= from && x.s <= to), titre = a.titre || f.titre, cat = f.cat || a.cat;
  if (!f.p.length) return { motif: 'sans date' };
  if (!p.length) return { motif: 'hors période' };
  const motif = pasUneSortie(titre, [cat], p);
  if (motif) return { motif };
  const ici = !f.commune || norm(f.commune) === norm(m.nom), loin = f.lat != null && km(f.lat, f.lon, m.lat, m.lon) > 60;
  if (loin || (!ici && f.lat == null)) return { motif: 'lieu dans une autre commune, sans point sûr' };
  // « place de la Résistance Quimper », « 1 Rue du Paradis, QUIMPER Quimper » : le site ajoute la commune au bout de l'adresse.
  const bout = new RegExp(`[\\s,-]*${(f.commune || m.nom).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  let rue = f.adresse; while (bout.test(rue)) rue = rue.replace(bout, '');
  rue = rue.trim();
  const ev = { id: `mairie-${m.insee}-e${a.num}`, t: titre.slice(0, 140), ...(f.lat != null ? { lat: f.lat, lon: f.lon } : { lat: m.lat, lon: m.lon }), c: ici ? m.nom : f.commune,
    a: (rue || f.lieu).slice(0, 80), ...(rue && f.lieu ? { n: f.lieu.slice(0, 80) } : {}), cp: ici ? m.cps[0] : '', p: p.slice(0, 6), d: '',
    k: cat.split(',').map(x => norm(x).trim()).filter(x => x && x.length < 25).slice(0, 3), u: a.lien, s: m.nomSource };
  return { ev };
}

// Lit l'agenda d'un site Eolas : la liste de la période (10 pages de 100 au plus), puis chaque fiche, une par seconde (400 au plus par passage).
// « lirePage » se remplace pour les essais (pages gardées sur le disque).
export async function lireEolas(m, from, to, lirePage = page) {
  const base = `${m.agenda}?Find=1&AGD_PERIODE=PERIODE_DUAU&AGD_DATEDEBUT=${encodeURIComponent(jjmmaaaa(from))}&AGD_DATEFIN=${encodeURIComponent(jjmmaaaa(to))}&mp=100`;
  const origine = new URL(m.site).origin, vus = new Set(), arts = [], events = [], ecartes = {}, non = motif => { ecartes[motif] = (ecartes[motif] || 0) + 1; };
  for (let n = 1; n <= 10; n++) {
    const l = lireListeEolas(await lirePage(`${base}&ip=${n}`));
    for (const a of l.arts) if (!vus.has(a.num)) { vus.add(a.num); arts.push(a); }
    if (!l.arts.length || n >= l.pages) break;
    await sleep(1000);
  }
  let lues = 0;
  for (const a of arts) {
    if (!a.lien.startsWith(origine)) { non('lien hors du site'); continue; }
    if (HORS.test(a.titre) || HORS.test(a.cat)) { non('vie municipale'); continue; } // écartée avant de lire sa fiche
    if (lues >= 400) { non('au-delà de 400 fiches'); continue; }
    await sleep(1000); lues++;
    let f; try { f = lireFicheEolas(await lirePage(a.lien)); } catch { non('fiche illisible'); continue; }
    const r = enSortieEolas(m, a, f, from, to);
    if (r.ev) events.push(r.ev); else non(r.motif);
  }
  return { events, ecartes };
}

// ——— Modèle « Neopse » (26 déc 2026) : la plateforme de sites de mairies la plus répandue après WordPress ———
// Sites faits par l'éditeur Neopse (« Réseau des Communes »), reconnaissables à leurs fichiers pris sur static.neopse.com.
// LISTE : <site>/fr/ev/<n° de rubrique>/<nom>-<n°>[?page=N] : toutes les sorties en cours et à venir, de la plus proche à la plus
//   lointaine, 9 ou 10 par page : titre, « 08 Janvier 2027 (19:00) », « 14 Janvier 2027 (14:00 - 17:00) », « 28 - 30 Décembre 2026 »,
//   « 05 Janvier - 31 Décembre 2026 », « 20 Septembre 2026 - 21 Mars 2027 (15:00 - 18:00) », puis la commune et son code postal.
//   Une sortie qui revient a une carte par date (même n°, adresse finie par /aaaa/mm/jj) : elles font UNE sortie à plusieurs dates.
// FICHE : /fr/ev/<rubrique>/<n° de la sortie>/<nom> : catégories, « Lieu » et « Adresse ». Elle ne donne pas de point sur la carte :
//   la sortie est posée au centre de la commune, puis la concordance des adresses du robot (evenements.mjs) la recale sur son adresse.
// Faits seuls, comme pour les autres mairies : ni le texte, ni l'image, ni l'organisateur, ni son téléphone, ni le prix.
export function periodeNeopse(texte) {
  const m = norm(texte).replace(/\s+/g, ' ').trim()
    .match(/^(\d{1,2})(?:er)?(?: ([a-z]+))?(?: (\d{4}))?(?: ?- ?(\d{1,2})(?:er)? ([a-z]+) (\d{4}))?(?: ?\((\d{1,2}):(\d{2})(?: ?- ?(\d{1,2}):(\d{2}))?\))?$/);
  if (!m) return null;
  const hh = (h, mn) => (h != null && +h < 24 && +mn < 60 ? `${h.padStart(2, '0')}:${mn}` : '');
  let s, e;
  if (m[4]) { // « 28 - 30 décembre 2026 », « 05 janvier - 31 décembre 2026 », « 20 septembre 2026 - 21 mars 2027 »
    const m2 = MOIS[m[5]], m1 = m[2] ? MOIS[m[2]] : m2;
    if (!m1 || !m2) return null;
    e = iso(m[6], m2, m[4]); s = iso(m[3] || m[6], m1, m[1]);
    if (!m[3] && s > e) s = iso(+m[6] - 1, m1, m[1]); // « 20 décembre - 05 janvier 2027 » : le début est de l'année d'avant
  } else {
    if (!MOIS[m[2]] || !m[3]) return null;
    s = e = iso(m[3], MOIS[m[2]], m[1]);
  }
  if (!vraie(s) || !vraie(e) || e < s) return null;
  const st = hh(m[7], m[8]), et = hh(m[9], m[10]);
  return { s, e, st: st === '00:00' && !et ? '' : st, et: et > st ? et : '' };
}

export function lireListeNeopse(html, base) {
  const h = String(html);
  const arts = [...h.matchAll(/<a\s+href="([^"]*\/ev\/\d+\/(\d+)\/[^"]*)"\s+class="card-date[^"]*">([\s\S]*?)<\/a>/g)].map(([, lien, num, c]) => {
    const lieu = (c.match(/class="card-text address[^"]*">[\s\S]*?<p class="mb-1">([\s\S]*?)<\/p>/) || [])[1] || '';
    const [commune, reste = ''] = lieu.split(/<br\s*\/?>/i);
    let url = ''; try { url = new URL(ent(lien), base).href; } catch { /* lien illisible */ }
    return { lien: url, num, titre: ent((c.match(/class="card-title[^"]*">([\s\S]*?)<\/h\d>/) || [])[1]), quand: ent((c.match(/<p class="mb-1">([\s\S]*?)<\/p>/) || [])[1]),
      commune: ent(commune), cp: (ent(reste).match(/\b\d{5}\b/) || [''])[0] };
  }).filter(a => a.num && a.titre && a.lien);
  return { arts, pages: Math.max(1, ...[...h.matchAll(/[?&](?:amp;)?page=(\d+)"/g)].map(m => +m[1])) };
}

export function lireFicheNeopse(html) {
  const h = String(html), bloc = (h.match(/id="lieu"[\s\S]*?(?=<div class="modal|<footer|$)/) || [''])[0];
  const sous = k => { const m = bloc.match(new RegExp(`<h3 class="subtitle">\\s*${k}\\s*</h3>([\\s\\S]*?)(?=<h3 class="subtitle">|$)`)); return m ? [...m[1].matchAll(/<p class="h5 info">([\s\S]*?)<\/p>/g)].map(x => ent(x[1])).filter(Boolean) : []; };
  const adr = sous('Adresse'), fin = adr.length && /^\d{5}\b/.test(adr[adr.length - 1]) ? adr.pop() : '';
  return { cats: [...h.matchAll(/<div class="cat [^"]*">([\s\S]*?)<\/div>/g)].map(m => ent(m[1])).filter(Boolean), lieu: sous('Lieu')[0] || '', adresse: adr.join(', '),
    cp: (fin.match(/^\d{5}/) || [''])[0], commune: fin.replace(/^\d{5}\s*/, '') };
}

// Les fiches déjà lues (lieu, adresse, catégories) sont gardées d'une nuit à l'autre : une fiche ne se relit pas. Le robot de nuit les
// reprend sur la branche « donnees » (evenements/mairies-fiches.json) et les y remet à la fin (evenements.mjs). Sans ce fichier, tout
// se relit. FICHES_MAX = nombre de fiches lues par passage, toutes mairies confondues : au-delà, la sortie est quand même publiée, posée
// au centre de la commune sans nom de lieu, et sa fiche sera lue une nuit suivante.
export const FICHES = { lues: {}, reste: +(process.env.FICHES_MAX || 1500) };
export async function chargerFiches(url = 'https://raw.githubusercontent.com/Hfoury/iriscope/donnees/evenements/mairies-fiches.json') {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (r.ok) FICHES.lues = await r.json(); } catch { /* première nuit : rien à reprendre */ }
  return Object.keys(FICHES.lues).length;
}
// Ce qu'on garde pour la nuit suivante : les fiches des sorties encore à venir ou finies depuis moins d'une semaine.
export function fichesAGarder(today) {
  const limite = new Date(Date.parse(`${today}T12:00:00Z`) - 7 * 86400000).toISOString().slice(0, 10);
  return Object.fromEntries(Object.entries(FICHES.lues).filter(([, f]) => (f.fin || today) >= limite));
}

// Carte(s) de la liste + fiche (ou rien, quand elle n'a pas encore été lue) → sortie, ou { motif } quand on l'écarte.
export function enSortieNeopse(m, a, f, from, to) {
  const p = a.ps.filter(x => x.e >= from && x.s <= to).sort((x, y) => x.s.localeCompare(y.s)), cats = (f && f.cats) || [];
  if (!p.length) return { motif: 'hors période' };
  const motif = pasUneSortie(a.titre, cats, p);
  if (motif) return { motif };
  const cp = (f && f.cp) || a.cp;
  if (cp && !m.cps.includes(cp)) return { motif: 'lieu dans une autre commune' };
  // « Adresse : Thônes » : quand la mairie n'a écrit que le nom de la commune, ce n'est pas une adresse.
  const rue = f && f.adresse && norm(f.adresse) !== norm(f.commune || m.nom) && norm(f.adresse) !== norm(m.nom) ? f.adresse : '', lieu = (f && f.lieu) || '';
  return { ev: { id: `mairie-${m.insee}-n${a.num}`, t: a.titre.slice(0, 140), lat: m.lat, lon: m.lon, c: m.nom, a: (rue || lieu).slice(0, 80), ...(rue && lieu ? { n: lieu.slice(0, 80) } : {}),
    cp: cp || m.cps[0], p: p.slice(0, 6), d: '', k: cats.map(norm).filter(x => x && x.length < 25).slice(0, 3), u: a.lien, s: m.nomSource } };
}

// Lit l'agenda d'un site Neopse : la liste (8 pages au plus, on s'arrête dès qu'une page entière tombe après la période), puis la
// fiche de chaque sortie gardée, si elle n'a pas déjà été lue une autre nuit (25 fiches neuves au plus par mairie et par passage).
export async function lireNeopse(m, from, to, lirePage = page) {
  const parNum = new Map(), events = [], ecartes = {}, non = k => { ecartes[k] = (ecartes[k] || 0) + 1; };
  for (let n = 1; n <= 8; n++) {
    const l = lireListeNeopse(await lirePage(n === 1 ? m.agenda : `${m.agenda}?page=${n}`), m.agenda);
    let apres = 0;
    for (const a of l.arts) {
      const p = periodeNeopse(a.quand);
      if (!p) { non('date illisible'); continue; }
      if (p.s > to) { apres++; continue; }
      const deja = parNum.get(a.num);
      if (!deja) parNum.set(a.num, { ...a, ps: [p] }); else if (!deja.ps.some(x => x.s === p.s && x.st === p.st)) deja.ps.push(p);
    }
    if (!l.arts.length || n >= l.pages || apres === l.arts.length) break;
    await sleep(1000);
  }
  let neuves = 0;
  for (const a of parNum.values()) {
    // Écartée sans lire sa fiche quand la liste suffit à le dire
    const avant = enSortieNeopse(m, a, null, from, to);
    if (!avant.ev) { non(avant.motif); continue; }
    const cle = `${m.insee}-${a.num}`;
    let f = FICHES.lues[cle];
    if (!f && FICHES.reste > 0 && neuves < 25) {
      await sleep(1000); FICHES.reste--; neuves++;
      try { const h = await lirePage(a.lien); if (h) f = FICHES.lues[cle] = lireFicheNeopse(h); } catch { /* fiche illisible : la sortie reste, sans lieu */ }
    }
    if (f) f.fin = a.ps.reduce((x, y) => (y.e > x ? y.e : x), f.fin || '');
    const r = enSortieNeopse(m, a, f, from, to);
    if (r.ev) { events.push(r.ev); if (!f) non('fiche pas encore lue (sortie gardée, sans lieu)'); } else non(r.motif);
  }
  return { events, ecartes };
}

// Centre et codes postaux de chaque commune (geo.api.gouv.fr), lus une fois par passage.
async function commune(insee) {
  const r = await fetch(`https://geo.api.gouv.fr/communes/${insee}?fields=centre,codesPostaux`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`commune ${insee} HTTP ${r.status}`);
  const j = await r.json();
  return { lat: j.centre.coordinates[1], lon: j.centre.coordinates[0], cps: j.codesPostaux || [] };
}

// Le site déclaré dans l'annuaire n'est pas toujours celui de la commune : un village renvoie parfois au site du bourg voisin ou de
// son intercommunalité. Avant de ranger un agenda sous une mairie, les relevés vérifient donc que le nom de la commune se lit dans le
// titre du site ou sur ses cartes (mots entiers : « Chenoise » dans « Chenoise-Cucharmoy », « Crocq » dans « Mairie du Crocq ») ou,
// collé, dans l'adresse du site (« saintmartindebernegoue.fr », « stsulpicesurleze.fr »).
const mots = s => norm(s).replace(/\b(ste?)\b\.?/g, (_, x) => (x === 'ste' ? 'sainte' : 'saint')).replace(/[^a-z0-9]+/g, ' ').trim();
export function nommeLaCommune(nom, texte, colle = false) {
  const n = mots(nom).replace(/^(?:le|la|les|l) /, ''), t = mots(texte);
  if (!n || !t) return false;
  if (colle) return n.length >= 5 && [n, n.replace(/\bsainte\b/g, 'ste').replace(/\bsaint\b/g, 'st')].some(x => t.replace(/ /g, '').includes(x.replace(/ /g, '')));
  return ` ${t} `.includes(` ${n} `) || (t.length >= 5 && ` ${n} `.includes(` ${t} `));
}

// Un lecteur par MODÈLE de site (« forme » dans mairies-liste.json). Ajouter un modèle = écrire son lecteur et l'inscrire ici,
// puis ranger sous cette forme toutes les mairies qui ont ce modèle (relevé : outils/diag-modeles-agendas.mjs).
const LECTEURS = { creasit: lireMairie, tribe: lireTribe, eolas: lireEolas, neopse: lireNeopse };

// Le nom affiché sous chaque sortie : « Mairie d'Aurillac », « Mairie des Andelys », « Mairie du Portel », « Mairie de La Tronche ».
// Devant un H, on garde « de » (Hendaye, Honfleur et bien d'autres ne s'élident pas) ; devant un Y suivi d'une voyelle aussi (Yutz).
// Une intercommunalité ou un office public porte son propre nom dans le champ « source » de mairies-liste.json.
export function nomMairie(nom) {
  if (/^Le /.test(nom)) return `Mairie du ${nom.slice(3)}`;
  if (/^Les /.test(nom)) return `Mairie des ${nom.slice(4)}`;
  if (/^(?:[AÀÂÄEÉÈÊËIÎÏOÔÖUÙÛÜaàâäeéèêëiîïoôöuùûü]|[Yy](?![aeiouyàâäéèêëîïôöùûü]))/.test(nom)) return `Mairie d'${nom}`;
  return `Mairie de ${nom}`;
}

// Une seule entrée au format de AGENDAS (agendas.mjs) pour toutes les mairies : chaque sortie garde le nom de SA mairie (champ s).
// « garde » ne sert qu'aux essais (une seule forme, une seule mairie).
export const AGENDAS_MAIRIES = [{
  id: 'mairies', s: 'Agendas des mairies (informations publiques)',
  async lire(from, to, garde = () => true) {
    const tout = [], bilan = {}, ecartes = {}, file = LISTE.filter(garde);
    if (file.some(l => l.forme === 'neopse')) console.log('Mairies : fiches déjà lues, reprises de la nuit dernière :', await chargerFiches());
    // Politesse par HÉBERGEUR, pas par site (politesse.mjs) : douze mairies à la fois, chacune à son rythme (une page par seconde),
    // mais jamais plus de deux à la fois sur un même groupe de 256 adresses, ni plus de quatre sur un même groupe de 65 536.
    // Les plus gros hébergeurs passent en premier, pour que le passage ne s'allonge pas en les attendant à la fin.
    await reperer(file, 16);
    await passe(file, { par: 12, max24: 2, max16: 4 }, async l => {
      const cle = l.cle || l.insee;
      try {
        const m = { ...l, ...(await commune(l.insee)), nomSource: l.source || nomMairie(l.nom) };
        const r = await (LECTEURS[l.forme] || lireMairie)(m, from, to);
        tout.push(...r.events); bilan[cle] = r.events.length;
        for (const [k, n] of Object.entries(r.ecartes || {})) ecartes[k] = (ecartes[k] || 0) + n;
      } catch (e) { bilan[cle] = `erreur ${String(e.message).slice(0, 60)}`; }
    });
    const nul = Object.values(bilan).filter(v => v === 0).length, err = Object.values(bilan).filter(v => typeof v === 'string').length;
    console.log('Mairies', file.length, 'sorties', tout.length, `· ${nul} à zéro, ${err} en erreur`, JSON.stringify(bilan));
    console.log('Mairies, écartées', JSON.stringify(ecartes));
    return tout;
  },
}];
