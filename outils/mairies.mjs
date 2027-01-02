// Agendas publics des MAIRIES et OFFICES DE TOURISME PUBLICS (règle d'Hervé du 22 déc 2026, remplace celle du 15 déc).
// Base : Code des relations entre le public et l'administration, art. L. 321-1 (information publiée par une administration = réutilisable),
// L. 322-1 (ne pas altérer, citer la source et la date de mise à jour), L. 321-3 (le droit sur les bases de données ne bloque pas).
// Repris même si les mentions légales du site l'interdisent, mais FAITS SEULS : titre, date, heure, lieu, nom de la source, lien.
// Ni texte (d vide), ni photo, ni affiche (droits des tiers, L. 321-2). Retrait dès que la mairie ou l'office le demande : on enlève sa ligne.
// Offices de tourisme en ASSOCIATION et sources privées : jamais ici, accord écrit obligatoire (accords-ecrits-sources).
// Un lecteur par modèle de site (voir LECTEURS, en bas) : Créasit (flux, ou pages ouvertes), The Events Calendar, Eolas (Quimper), Neopse…
// Premier lecteur : sites WordPress qui exposent leur agenda en flux (« /feed/?post_type=agenda&paged=N »), comme Saint-Gilles-Croix-de-Vie.
// Le flux ne donne pas de coordonnées : la sortie est posée au centre de la commune, le lieu écrit par la mairie va dans « a ».
// Un lieu situé dans une AUTRE commune (code postal différent) est écarté : on ne devine pas une adresse.
import { ecrireVilles } from './villes.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { extrait, extraitPage, sansRepetes } from './extraits.mjs';
import { reperer, passe, robotsPermet, auRythme } from './politesse.mjs';
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Lettres accentuées écrites en toutes lettres dans le code de la page (« Conf&eacute;rences »)
const ACCENTS = { acute: '\u0301', grave: '\u0300', circ: '\u0302', uml: '\u0308', cedil: '\u0327', tilde: '\u0303' };
export const ent = s => String(s || '').replace(/&([a-z])(acute|grave|circ|uml|cedil|tilde);/gi, (_, l, a) => (l + ACCENTS[a.toLowerCase()]).normalize('NFC')).replace(/&oelig;/g, 'œ').replace(/&OElig;/g, 'Œ')
  .replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&euro;/g, '€').replace(/&hellip;/g, '…').replace(/&[lr]dquo;/g, '"').replace(/&lsquo;/g, '‘').replace(/&deg;/g, '°').replace(/&bull;/g, '•').replace(/&zwn?j;/g, '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ')
  .replace(/&#8211;|&ndash;/g, '–').replace(/&#8217;|&rsquo;/g, '’').replace(/&#038;|&#38;|&amp;/g, '&').replace(/&quot;|&#8220;|&#8221;/g, '"')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]{1,6});/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/[\uE000-\uF8FF]/g, ' ') // dessins d'une police d'icônes : rien à lire
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
// Sans accents, en minuscules ; les lettres liées sont déliées (« Bœrsch » se compare à « boersch »).
export const norm = s => String(s || '').replace(/[œŒ]/g, 'oe').replace(/[æÆ]/g, 'ae').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const champ = (it, k) => ent((it.match(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`)) || [])[1]);
const jour = v => { const m = String(v || '').match(/^(\d{4})(\d{2})(\d{2})$/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };
const heure = v => { const m = String(v || '').match(/^(\d{1,2})\s*h\s*(\d{2})?$/i); return m && +m[1] < 24 ? `${m[1].padStart(2, '0')}:${m[2] || '00'}` : ''; };
// Vie municipale qui n'est pas une sortie : conseils, permanences, réunions, cérémonies de vœux réservées…
const HORS = /conseils? municipa|permanence|r[ée]unions? publiques?|r[ée]unions? d.information|commission|enqu[êe]te publique|collecte de sang|dons? (du|de) sang|accompagnement [àa] la scolarit|\bCLAS\b|inscriptions? (scolaire|sur les listes)/i;
// Vie pratique : utile aux habitants, mais ce n'est pas une sortie. Essai du 26 déc 2026 sur 324 agendas de mairies : collecte des
// sapins, coupure de courant, fermeture de la mairie, recensement, architecte conseil, bus France services, assemblées générales,
// battues. Motifs lus sur le titre sans accents ni capitales.
const PRATIQUE = /\bcollectes?\b|\bramassage|\bencombrants?\b|depot des? sapins?|\bbroyage|\bbenne a (?:papier|carton)|coupures? enedis|coupures? (?:de |d.)(?:courant|electricite|eau|gaz)|ferm\w*tures? (?:de |du |des |d.|exceptionnel|estival|annuel|hivernal|(?:la |le |l.)?(?:mediatheque|bibliotheque|mairie|agence postale|poste|decheterie|dechetterie|piscine|secretariat|accueil|creche|ludotheque))|^\W*horaires?\b|horaires? d.ouverture|\brecensement|architecte.conseil|\bconciliateur|france services|\bpmi\b|assemblees? generales?|\bbattues?\b|elections? (?:municipales?|presidentielles?|legislatives?|europeennes?|departementales?|regionales?)|bureaux? de vote|listes? electorales?|route barree|circulation (?:alternee|interdite)|stationnement interdit|^\W*travaux\b|travaux (?:de |d.)(?:voirie|assainissement|refection|renovation|reseaux?)|\bdechett?erie|ordures menageres|\bbalayage|\bderatisation|releves? des? compteurs|rencontres? (?:avec les |des |)elus|infos?(?:rmations?)? riverains?|arretes? secheresse|alerte (?:secheresse|renforcee)|(?:mediatheque|bibliotheque|mairie|piscine)\W+horaires?\b/;
// Une sortie annulée ou reportée n'est pas annoncée : on n'envoie personne devant une porte close.
const ANNULEE = /\bannul(?:ee?s?|ation)\b|\breportee?s?\b/;
// Une seule règle pour tous les lecteurs : le motif d'écart d'un titre (et de ses catégories), ou '' quand rien ne s'y oppose.
export function horsSortie(titre, cats = []) {
  if (HORS.test(titre) || cats.some(c => HORS.test(c))) return 'vie municipale';
  const t = norm(titre);
  if (ANNULEE.test(t)) return 'annulée ou reportée';
  if (/^alsh$|^zoom$|\bmairie (?:est |sera )?ferme|\bferme a \d|^seances? (?:de )?vaccination|\bbenne a|\bhoraires (?:des? |d.|modifi)|^inscriptions? (?:aux?|pour|semaine|sortie|sur) |^portage de livres|^distribution du b/.test(t)) return 'vie pratique (collecte, fermeture, recensement…)';
  if (PRATIQUE.test(t)) return 'vie pratique (collecte, fermeture, recensement…)';
  if (/reprise des? (?:concessions?|sepultures?|tombes?)|(?:concessions?|sepultures?|tombes?) (?:a|en) l?.?etat d.abandon|concessions? (?:funeraires?|du cimetiere)/.test(t)) return 'vie pratique (collecte, fermeture, recensement…)';
  // « Bibliothèque », « Mairie » sans rien d'autre : des heures d'ouverture rangées dans l'agenda
  if (/^\W*(?:la |le |l.)?(?:bibliotheque|mediatheque|mairie|dechett?erie|agence postale|ludotheque)(?: municipale| communale)?\W*$/.test(t)) return 'vie pratique (collecte, fermeture, recensement…)';
  // Le nom d'une rubrique ou d'un mois pris pour une sortie (« Janvier », « Ce mois », « Navigation principale »)
  if (/^\W*(?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|ce mois(?:-ci)?|cette semaine|a ne pas manquer|navigation(?: principale)?|billetterie|culture|sport|sorties|saison culturelle|l.agenda (?:de |d.)\w+|agenda ?[-–:] ?[^\d]{3,60})(?: 20\d\d)?\W*$/.test(t)) return 'titre de rubrique';
  if (/\belus? (?:a|vont a) votre rencontre|\bpremiere pierre\b|\bpasseport pour l.emploi\b/.test(t)) return 'vie municipale';
  if (/\bgreves?\b(?! (?:du |de )?(?:pecheur|sable|plage))/.test(t) && /ecole|cantine|periscolaire|creche|transport|bus|service/.test(t) || /\bconseils? (?:de quartiers?|communautaires?|citoyens?|syndical)\b/.test(t)) return 'vie municipale';
  // Un titre qui n'en est pas un : l'intitulé de la rubrique ou la date toute seule
  if (/^\W*(?:l.)?(?:agenda|evenements?|manifestations?|actualites?|calendrier|programme)(?: (?:de la ville|municipal|culturel|des (?:manifestations|evenements)))?\W*$/.test(t) || /^\W*(?:(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) )?\d{1,2}(?:er)? (?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)(?: \d{4})?(?:\W+\d{1,2} ?[h:] ?\d{0,2})?\W*$/.test(t)) return 'titre vide (rubrique ou date seule)';
  // Exemples livrés avec une extension d'agenda et jamais effacés (« Daily each 3 days », « Yearly on August 20th and 21st »)
  if (/^(?:daily each|weekly on|monthly on|yearly on|every (?:day|week|month|year)|one day event|multiple days? event|hello world)\b/.test(t)) return 'exemple laissé par le logiciel du site';
  // « Plats à emporter pour les fêtes », huîtres vendues par le club : on passe chercher une commande, ce n'est pas une sortie.
  if (/\bplats? a emporter\b|\bvente a emporter\b/.test(t) || cats.some(c => /vente a emporter/.test(norm(c)))) return 'vente à emporter';
  return '';
}

// Liste des mairies (outils/mairies-liste.json), relevée par le diagnostic du 22 déc 2026 (outils/diag-agendas-mairies.mjs) :
// forme « creasit » (flux WordPress d'agenda, comme Saint-Gilles) ou « tribe » (extension The Events Calendar).
// RETRAIT sur demande d'une mairie : enlever sa ligne du fichier, rien d'autre.
export const LISTE = JSON.parse(fs.readFileSync(new URL('./mairies-liste.json', import.meta.url), 'utf8'));
const PROGRAMMES = JSON.parse(fs.readFileSync(new URL('./mairies-programmes.json', import.meta.url), 'utf8'));

// L'extrait d'un article de flux : son texte entier d'abord, son résumé (parfois coupé en pleine phrase) ensuite
const extraitFlux = it => ['introduction', 'content:encoded', 'description'].map(k => extrait(brutFlux((it.match(new RegExp(`<${k}\\b[^>]*>([\\s\\S]*?)</${k}>`)) || [])[1]), champ(it, 'title'))).find(Boolean) || '';
// Le texte d'un flux est du code de page, en CDATA ou avec ses balises écrites en toutes lettres (« &lt;p&gt; »)
const brutFlux = x => (/<!\[CDATA\[|<p\b/.test(x || '') ? x : String(x || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
export function lireFlux(xml) {
  return [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => ({
    titre: champ(it, 'title'), lien: champ(it, 'link'), cats: [...it.matchAll(/<category>([\s\S]*?)<\/category>/g)].map(m => ent(m[1])),
    s: jour(champ(it, 'date_de_debut_agenda')), e: jour(champ(it, 'date_de_fin_agenda')), st: heure(champ(it, 'heure_de_debut_agenda')), et: heure(champ(it, 'heure_de_fin_agenda')),
    lieu: champ(it, 'lieu_agenda'), img: [...it.matchAll(/<image_a_la_une>([\s\S]*?)<\/image_a_la_une>/g)].map(m => ent(m[1])).filter(u => /^https:\/\//.test(u)).pop() || '',
    num: champ(it, 'id_evenement_agenda'), d: extraitFlux(it),
  }));
}

// Article du flux → sortie, ou { motif } quand on l'écarte.
export function enSortie(m, a, from, to) {
  if (!a.titre || !a.lien.startsWith(new URL(m.site).origin)) return { motif: 'sans titre ou lien hors du site' };
  if (!a.s) return { motif: 'sans date' };
  const e = a.e && a.e >= a.s ? a.e : a.s;
  if (e < from || a.s > to) return { motif: 'hors période' };
  if (a.cats.some(c => m.horsCat && m.horsCat.test(c))) return { motif: 'vie municipale' };
  const hors = horsSortie(a.titre, a.cats);
  if (hors) return { motif: hors };
  const cpLieu = (a.lieu.match(/\b\d{5}\b/) || [])[0];
  if (cpLieu && !m.cps.includes(cpLieu)) return { motif: 'lieu dans une autre commune' };
  const k = a.cats.map(norm).filter(x => x.length < 25 && !/^agenda /.test(x)).slice(0, 3);
  // « à 00h00 » sans heure de fin : la mairie n'a pas donné d'heure (le formulaire met minuit de lui-même)
  const sansHeure = a.st === '00:00' && (!a.et || a.et === '00:00');
  const ev = { id: `mairie-${m.insee}-${a.num || a.lien.replace(/\W+/g, '-').slice(-40)}`, t: a.titre.slice(0, 140), lat: m.lat, lon: m.lon, c: m.nom, a: a.lieu.replace(/\s*-?\s*\b\d{5}\b.*$/, '').slice(0, 80), cp: m.cps[0],
    p: [{ s: a.s, e, st: sansHeure ? '' : a.st, et: sansHeure ? '' : a.et }], d: a.d || '', k, u: a.lien, s: m.nomSource };
  // Aucune image : les affiches appartiennent souvent à des tiers (règle du 22 déc 2026).
  return { ev };
}

// Fichiers robots.txt. Aujourd'hui le robot ne les lit pas (choix d'Hervé en attente au 26 déc 2026, réglé sur « Plus tard »).
// Avec ROBOTS=1, chaque site est lu comme son fichier le demande : le fichier est lu une fois par passage, aucune adresse qu'il ferme
// aux robots n'est lue (la mairie compte alors comme « fermée aux robots », sans erreur) et le délai qu'il demande entre deux lectures
// est tenu (20 secondes au plus). Pas de fichier (réponse 4xx) : tout est permis. Fichier injoignable : rien n'est lu (RFC 9309).
const FICHIERS_ROBOTS = new Map(), DERNIERE = new Map();
async function fichierRobots(origine) {
  if (!FICHIERS_ROBOTS.has(origine)) FICHIERS_ROBOTS.set(origine, (async () => {
    try {
      const r = await fetch(`${origine}/robots.txt`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
      return r.ok ? await r.text() : r.status >= 500 ? null : '';
    } catch { return null; }
  })());
  return FICHIERS_ROBOTS.get(origine);
}
export async function permis(url, lireFichier = fichierRobots) {
  if (process.env.ROBOTS !== '1') return { ok: true, regle: '', delai: 0 };
  const u = new URL(url), texte = await lireFichier(u.origin);
  return texte === null ? { ok: false, regle: 'fichier robots.txt injoignable', delai: 0 } : robotsPermet(texte, u.pathname + u.search);
}

// Le texte d'une page dans SON alphabet : les vieux sites écrivent en iso-8859-1, annoncé dans l'en-tête ou au début de la page
export async function texte(r) {
  const o = new Uint8Array(await r.arrayBuffer()), debut = new TextDecoder('latin1').decode(o.subarray(0, 2048));
  const nom = ((r.headers.get('content-type') || '').match(/charset=["']?([\w-]+)/i) || debut.match(/<meta[^>]+charset=["']?([\w-]+)/i) || debut.match(/^<\?xml[^>]+encoding=["']([\w-]+)/i) || [])[1] || 'utf-8';
  const lu = c => { try { return new TextDecoder(c).decode(o); } catch { return null; } };
  const t = lu('utf-8');
  return /^utf-?8$/i.test(nom) || !t.includes('\ufffd') ? t : lu(nom) || t;
}
async function page(url) {
  const r = await permis(url);
  if (!r.ok) { const e = new Error(`fermé aux robots (${r.regle})`); e.robots = true; throw e; }
  if (r.delai > 1) {
    const o = new URL(url).origin, attente = (DERNIERE.get(o) || 0) + Math.min(r.delai, 20) * 1000 - Date.now();
    if (attente > 0) await sleep(attente);
    DERNIERE.set(o, Date.now());
  }
  let cause = '';
  for (let k = 0; k < 3; k++) {
    await auRythme(url); // un hébergeur sensible ne reçoit qu'une lecture à la fois (politesse.mjs)
    try { const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }); if (r.status === 404) return ''; if (r.ok) return await texte(r); cause = String(r.status); } catch (e) { cause = String((e.cause && e.cause.code) || e.name || 'sans réponse'); }
    await sleep(3000 * (k + 1));
  }
  throw new Error(`flux illisible (${cause}) ${url}`);
}

// Un agenda dessiné par un script n'est pas dans la page que reçoit un robot : Chrome (déjà présent sur la machine du robot) ouvre la page comme n'importe quel
// lecteur, laisse le script finir et rend le résultat. Il se présente sous le même nom que le robot. rendu: true dans mairies-liste.json ; trois pages à la fois au plus.
let RENDUS = 0;
export async function pageRendue(url) {
  const r = await permis(url); if (!r.ok) { const e = new Error(`fermé aux robots (${r.regle})`); e.robots = true; throw e; }
  while (RENDUS >= 3) await sleep(500);
  RENDUS++;
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'rendu-'));
  try {
    await auRythme(url);
    return await new Promise((ok, non) => execFile(process.env.CHROME || 'google-chrome', ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${dossier}`, `--user-agent=${UA}`, '--blink-settings=imagesEnabled=false', '--lang=fr-FR', '--timeout=25000', '--virtual-time-budget=12000', '--dump-dom', url],
      { maxBuffer: 3e7, timeout: 45000 }, (e, sortie) => (sortie && sortie.length > 500 ? ok(sortie) : non(new Error(`page non rendue (${String((e && e.message) || 'vide').slice(0, 40)})`)))));
  } finally { RENDUS--; try { fs.rmSync(dossier, { recursive: true, force: true }); } catch { /* dossier déjà parti */ } }
}

// Lit toutes les pages du flux Créasit d'une mairie (30 au plus, une seconde entre deux pages). Renvoie { events, ecartes: { motif: n } }.
// Quand le fichier robots.txt du site ferme le flux aux robots et que le robot respecte ces fichiers (ROBOTS=1), l'agenda est lu par
// ses pages ouvertes (lireCreasitPages) ; CREASIT=pages force cette voie, pour les essais.
export async function lireMairie(m, from, to, lirePage = page) {
  const flux = `${m.site}/feed/?post_type=agenda`, vus = new Set(), events = [], ecartes = {};
  if (process.env.CREASIT === 'pages' || !(await permis(flux)).ok) return lireCreasitPages(m, from, to, lirePage);
  for (let n = 1; n <= 30; n++) {
    const arts = lireFlux(await lirePage(n === 1 ? flux : `${flux}&paged=${n}`));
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

// ——— Créasit par ses pages ouvertes (26 déc 2026) ———
// Le fichier robots.txt que l'éditeur pose sur ses sites écarte les robots du flux (« Disallow: */feed ») et de toute adresse à
// paramètres (« Disallow: /*? ») ; la page de l'agenda, la page de chaque catégorie et la page de chaque sortie restent ouvertes.
// LISTE : <site>/agenda/ : les sorties en cours et à venir, de la plus proche à la plus lointaine, 10 ou 30 par page selon le site.
//   Chaque carte donne le lien, le titre, les dates (« 07 janvier 2027 », « Du 06 janvier au 27 mars 2027 ») et une catégorie ; deux
//   dessins de carte existent (avec ou sans le lieu). Les pages suivantes (« ?&pages=2 ») portent un paramètre : elles ne sont lues
//   que si le fichier robots.txt du site le permet. Quand il les ferme, la suite se lit par la page de chaque catégorie
//   (« /categorie-agenda/culture/ »), qui est ouverte et rangée de la même façon.
// FICHE : le numéro de la sortie (le même que dans le flux : la sortie garde son identité par les deux voies), son titre entier, ses
//   heures (« de 09h00 à 12h00 »), son lieu, son adresse et toutes ses catégories. Elle est lue une fois, puis gardée d'une nuit à
//   l'autre (FICHES).
// Les catégories d'un bout de page : leur nom et l'adresse de leur page
const rubriquesCreasit = (x, base) => [...String(x).matchAll(/<a\s[^>]*?href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
  .map(([, href, nom]) => { try { return { nom: ent(nom).replace(/^[\s/]+/, ''), lien: new URL(href.replace(/&amp;/g, '&'), base).href }; } catch { return null; } })
  .filter(r => r && r.nom && /\/categorie-agenda\/[^?#]+$/.test(r.lien)); // une sous-catégorie a sa page aussi (« /categorie-agenda/culture/cinema/ »)
export function lireListeCreasit(html, base) {
  const h = String(html), arts = [];
  for (const [, liste] of h.matchAll(/<ul class="liste-publication[^"]*">([\s\S]*?)<\/ul>/g)) for (const [, c] of liste.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)) {
    let fiche = null;
    for (const [balise, href] of c.matchAll(/<a\s[^>]*?href="([^"]+)"[^>]*>/g)) {
      let lien = ''; try { lien = new URL(href.replace(/&amp;/g, '&'), base).href; } catch { /* lien illisible */ }
      if (/\/agenda\/[^/?#]+\/?$/.test(lien)) { fiche = { lien, balise }; break; }
    }
    if (!fiche) continue;
    const rub = rubriquesCreasit(c, base);
    // Le titre entier est dans l'attribut « title » du lien ; celui qu'on voit sur la carte est parfois coupé (« … »)
    arts.push({ lien: fiche.lien, titre: ent((fiche.balise.match(/\stitle="([^"]*)"/) || [])[1] || (c.match(/<span class="title">([\s\S]*?)<\/span>/) || c.match(/<h\d\b[^>]*>([\s\S]*?)<\/h\d>/) || [])[1]),
      quand: ent((c.match(/<span class="date">([\s\S]*?)<\/span>/) || c.match(/<p class="date-evenement">([\s\S]*?)<\/p>/) || [])[1]),
      lieu: ent((c.match(/<span class="lieu">\s*(?:<span class="txt-lieu">[^<]*<\/span>)?([^<]*)/) || [])[1]),
      cats: [...new Set(rub.map(r => r.nom))], rubriques: [...new Set(rub.map(r => r.lien))] });
  }
  const suite = (h.match(/<a class="next page-numbers" href="([^"]+)"/) || [])[1] || '';
  return { arts, suite: suite.replace(/&amp;/g, '&') };
}
export function lireFicheCreasit(html, base = 'https://site.invalid/') {
  const h = String(html), etiquette = nom => ent((h.match(new RegExp(`<span class="label">\\s*${nom}\\s*:\\s*</span>([^<]*)`)) || [])[1]);
  const lignes = lignesDe((h.match(/<(div|p) class="date-evenement">([\s\S]*?)<\/\1>/) || [])[2] || '');
  const rub = rubriquesCreasit((h.match(/<p class="categorie-evenement">([\s\S]*?)<\/p>/) || [])[1] || '', base);
  // Les heures, écrites sous la date ou à la ligne « Horaires : » selon le dessin (« de 20h00 à 05h00 », « à 19h00 ») : converties
  // comme celles du flux
  const hs = [...(lignes.slice(1).join(' ') || etiquette('Horaires')).matchAll(/(\d{1,2}) ?h ?(\d{2})?/gi)].map(g => heure(`${g[1]}h${g[2] || ''}`));
  return { num: (h.match(/<body\b[^>]*\bpostid-(\d+)/) || h.match(/\/wp-json\/wp\/v2\/agenda\/(\d+)/) || [])[1] || '',
    quand: lignes.join(' '), st: hs[0] || '', et: hs[1] || '',
    titre: ent((h.match(/<h1 class="entry-title">([\s\S]*?)<\/h1>/) || [])[1]), lieu: etiquette('Lieu'), adresse: etiquette('Adresse'),
    cats: [...new Set(rub.map(r => r.nom))], rubriques: [...new Set(rub.map(r => r.lien))] };
}
// Lit l'agenda d'un site Créasit par ses pages : la liste (3 pages au plus, celles que le site laisse lire ; quand il ferme la suite,
// la page de chaque catégorie connue, 16 au plus), puis la fiche de chaque sortie gardée, si elle n'a pas déjà été lue (40 fiches au
// plus par mairie et par passage ; une fiche est relue quand la liste annonce d'autres dates, et au bout d'une semaine).
// Même conversion que le flux (enSortie) : mêmes tris, mêmes identifiants.
export async function lireCreasitPages(m, from, to, lirePage = page, autorise = permis) {
  const events = [], ecartes = {}, non = k => { ecartes[k] = (ecartes[k] || 0) + 1; }, vus = new Set(), doubles = new Set(), illisibles = [];
  const vieux = new Date(Date.parse(`${from}T12:00:00Z`) - 7 * 86400000).toISOString().slice(0, 10);
  const rubriques = new Map(), noter = liens => { for (const u of liens) if (!rubriques.has(u)) rubriques.set(u, false); };
  let n = 0, cartes = 0, lues = 0, parCategorie = 0, introuvable = false;
  // Une page de liste (la liste générale ou celle d'une catégorie) : ses cartes ; rend l'adresse de la page suivante quand elle
  // peut encore annoncer des sorties de la période
  const unePage = async url => {
    let html = await lirePage(url);
    // « /agenda/ » introuvable sur quelques sites : la liste est alors à son adresse longue
    if (!html && url === `${m.site}/agenda/` && (await autorise(`${m.site}/systeme/agenda/`)).ok) { await sleep(1000); url = `${m.site}/systeme/agenda/`; html = await lirePage(url); }
    if (!html && !n) introuvable = true;
    const l = lireListeCreasit(html, url);
    let apres = 0; n++;
    for (const c of l.arts) {
      noter(c.rubriques);
      if (vus.has(c.lien)) continue;
      vus.add(c.lien); cartes++;
      // « Du 05 juin 2027 au 06 juin 2026 » (fin avant le début, faute de saisie) : comme le flux, on garde le jour du début
      const p = periodeFr(c.quand, from) || periodeFr(c.quand.replace(/\s+au\s.*$/i, ''), from);
      if (!p) { non('date illisible'); if (illisibles.length < 3) illisibles.push(c.quand.slice(0, 60)); continue; }
      if (p.s > to) apres++;
      // Écartée sans lire sa fiche quand la liste suffit à le dire
      const avant = enSortie(m, { ...c, titre: c.titre || '…', s: p.s, e: p.e, st: '', et: '', num: '0' }, from, to);
      if (!avant.ev) { non(avant.motif); continue; }
      const cle = `${m.insee}-c${new URL(c.lien).pathname.replace(/^.*\/agenda\/|\/$/g, '')}`;
      let f = FICHES.lues[cle];
      if ((!f || f.q !== c.quand || (f.vu || '') < vieux || sansExtrait(f)) && FICHES.reste > 0 && lues < 40) {
        await sleep(1000); FICHES.reste--; lues++;
        try {
          const page0 = await lirePage(c.lien), x = lireFicheCreasit(page0, c.lien);
          if (x.num) f = FICHES.lues[cle] = { num: x.num, st: x.st, et: x.et, lieu: x.lieu, adresse: x.adresse, t: x.titre, k: x.cats, d: extraitPage(page0, x.titre || c.titre),
            r: x.rubriques.map(u => u.replace(/^.*\/categorie-agenda\/|\/$/g, '')), q: c.quand, vu: from };
        } catch (e) { if (e.robots) throw e; /* fiche illisible : on garde l'ancienne lecture */ }
      }
      if (!f) { non(lues >= 40 ? 'fiche pas encore lue (40 par passage)' : 'fiche illisible'); continue; }
      f.fin = p.e;
      noter((f.r || []).map(x => `${m.site}/categorie-agenda/${x}/`));
      const titre = f.t || c.titre, double = `${norm(titre)}|${p.s}|${f.st}`; // même titre, même jour, même heure = doublon du site
      if (doubles.has(double)) { non('doublon'); continue; }
      doubles.add(double);
      const r = enSortie(m, { titre, lien: c.lien, cats: f.k && f.k.length ? f.k : c.cats, s: p.s, e: p.e, st: f.st, et: f.et, lieu: c.lieu || f.lieu || f.adresse || '', num: f.num, d: f.d }, from, to);
      if (r.ev) events.push(r.ev); else non(r.motif);
    }
    let suite = ''; try { suite = l.suite ? new URL(l.suite, url).href : ''; } catch { /* lien illisible */ }
    return suite && l.arts.length && apres < l.arts.length ? suite : '';
  };
  let url = `${m.site}/agenda/`, fermee = false;
  for (let k = 0; url && k < 3; k++) {
    const suite = await unePage(url);
    url = '';
    if (suite && (await autorise(suite)).ok) { url = suite; await sleep(1000); } else if (suite) fermee = true;
  }
  // La suite de la liste est fermée aux robots (ou la liste est introuvable) : chaque catégorie a sa page, ouverte, qui annonce ses
  // propres sorties à venir. Les catégories se découvrent sur les cartes et sur les fiches, au fil de la lecture, et le site en
  // donne la liste (les dix premières) à une adresse ouverte.
  if (fermee || introuvable) {
    const u = `${m.site}/wp-json/wp/v2/agenda_categorie`;
    if ((await autorise(u)).ok) {
      await sleep(1000);
      try { noter(JSON.parse(await lirePage(u)).filter(c => c && c.count > 0 && /\/categorie-agenda\/[^?#]+$/.test(c.link || '')).map(c => c.link)); } catch (e) { if (e.robots) throw e; /* pas de liste des catégories */ }
    }
  }
  while ((fermee || introuvable) && parCategorie < 16) {
    const [u] = [...rubriques].find(([, lu]) => !lu) || [];
    if (!u) break;
    rubriques.set(u, true);
    if (!(await autorise(u)).ok) continue;
    await sleep(1000); parCategorie++;
    await unePage(u);
  }
  return { events, ecartes, suivi: { pages: n, fiches: cartes, lues, ...(fermee ? { 'suite fermée, pages de catégorie lues': parCategorie } : introuvable ? { 'liste introuvable, pages de catégorie lues': parCategorie } : {}), ...(illisibles.length ? { 'dates illisibles': illisibles } : {}) } };
}

// Extension WordPress « The Events Calendar » : API publique /wp-json/tribe/events/v1/events (faits seuls, même règle).
// « page=1 » n'est pas écrit (c'est la valeur par défaut) : le site de Vittefleur plante (erreur 500) quand on le lui donne (27 déc 2026).
export async function lireTribe(m, from, to, lirePage = page) {
  const events = [], ecartes = {};
  for (let n = 1; n <= 10; n++) {
    const txt = await lirePage(`${m.site}/wp-json/tribe/events/v1/events?per_page=50${n > 1 ? `&page=${n}` : ''}&start_date=${from}&end_date=${to}`);
    let j = null; try { j = JSON.parse(txt); } catch { break; }
    for (const x of (j && j.events) || []) {
      const titre = ent(x.title), v = x.venue && !Array.isArray(x.venue) ? x.venue : {};
      if (!titre || !/^\d{4}-\d{2}-\d{2}/.test(x.start_date || '')) { ecartes['sans titre ou date'] = (ecartes['sans titre ou date'] || 0) + 1; continue; }
      const hors = horsSortie(titre);
      if (hors) { ecartes[hors] = (ecartes[hors] || 0) + 1; continue; }
      const vlat = +v.geo_lat, vlon = +v.geo_lng, zip = String(v.zip || '').trim();
      const geo = Number.isFinite(vlat) && Number.isFinite(vlon) && vlat && vlon ? { lat: vlat, lon: vlon } : null;
      if (!geo && /^\d{5}$/.test(zip) && !m.cps.includes(zip)) { ecartes['lieu dans une autre commune'] = (ecartes['lieu dans une autre commune'] || 0) + 1; continue; }
      const s = x.start_date.slice(0, 10), e = (x.end_date || '').slice(0, 10) >= s ? x.end_date.slice(0, 10) : s;
      const st = x.all_day ? '' : x.start_date.slice(11, 16), et = x.all_day ? '' : (x.end_date || '').slice(11, 16);
      events.push({ id: `mairie-${m.insee}-t${x.id}`, t: titre.slice(0, 140), ...(geo || { lat: m.lat, lon: m.lon }), c: !/^\d{5}$/.test(zip) || m.cps.includes(zip) ? m.nom : ent(v.city).toLowerCase().replace(/(^|[\s'-])\p{L}/gu, x => x.toUpperCase()) || m.nom,
        a: ent(v.venue || v.address).slice(0, 80), cp: /^\d{5}$/.test(zip) ? zip : m.cps[0], p: [{ s, e, st, et }], d: extrait(x.description, titre) || extrait(x.excerpt, titre),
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
  const hors = horsSortie(titre, cats);
  if (hors) return hors;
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
    a: (rue || f.lieu).slice(0, 80), ...(rue && f.lieu ? { n: f.lieu.slice(0, 80) } : {}), cp: ici ? m.cps[0] : '', p: p.slice(0, 6), d: f.d || '',
    k: cat.split(',').map(x => norm(x).trim()).filter(x => x && x.length < 25).slice(0, 3), u: a.lien, s: m.nomSource };
  return { ev };
}

// Lit l'agenda d'un site Eolas : la liste de la période (10 pages de 100 au plus), puis chaque fiche, une par seconde (400 au plus par passage).
// « lirePage » se remplace pour les essais (pages gardées sur le disque).
export async function lireEolas(m, from, to, lirePage = page) {
  const base = `${m.agenda}?Find=1&AGD_PERIODE=PERIODE_DUAU&AGD_DATEDEBUT=${encodeURIComponent(jjmmaaaa(from))}&AGD_DATEFIN=${encodeURIComponent(jjmmaaaa(to))}&mp=100`;
  const origine = new URL(m.site).origin, vus = new Set(), arts = [], events = [], ecartes = {}, non = motif => { ecartes[motif] = (ecartes[motif] || 0) + 1; };
  // Une intercommunalité (territoire) : son agenda couvre toutes ses communes, la ville du siège comprise. Celle-ci a déjà son propre
  // agenda dans la liste : on ne lit ici que les AUTRES communes, une à une (filtre « Où ? » du site), chacune avec son centre.
  let zones = [{ filtre: '', ici: m }];
  if (m.territoire) {
    const choix = ((await lirePage(m.agenda)).match(/<select[^>]*name="ID_COMMUNE"[^>]*>([\s\S]*?)<\/select>/) || [])[1] || '';
    zones = [];
    for (const [, id, nom] of choix.matchAll(/<option value="(\d+)"[^>]*>([^<]+)<\/option>/g)) {
      if (norm(ent(nom)) === norm(m.nom)) continue;
      const ou = await communeDuLieu('', ent(nom).trim(), m.dep);
      if (ou) zones.push({ filtre: `&ID_COMMUNE=${id}`, ici: { ...m, ...ou } }); else non('commune du territoire non reconnue');
    }
  }
  for (const z of zones) {
    if (m.territoire) await sleep(1000);
    for (let n = 1; n <= 10; n++) {
      const l = lireListeEolas(await lirePage(`${base}${z.filtre}&ip=${n}`));
      for (const a of l.arts) if (!vus.has(a.num)) { vus.add(a.num); arts.push({ ...a, ici: z.ici }); }
      if (!l.arts.length || n >= l.pages) break;
      await sleep(1000);
    }
  }
  let lues = 0;
  for (const a of arts) {
    if (!a.lien.startsWith(origine)) { non('lien hors du site'); continue; }
    const hors = horsSortie(a.titre, [a.cat]);
    if (hors) { non(hors); continue; } // écartée avant de lire sa fiche
    if (lues >= 400) { non('au-delà de 400 fiches'); continue; }
    await sleep(1000); lues++;
    let f; try { const h = await lirePage(a.lien); f = lireFicheEolas(h); f.d = extraitPage(h, a.titre || f.titre); } catch { non('fiche illisible'); continue; }
    // Hors de la ville du siège, le point par défaut du site (le centre de cette ville) ne vaut rien : un point plus proche du siège
    // que de sa propre commune, et à plus de 6 km de celle-ci, est laissé de côté (la sortie est posée au centre de sa commune).
    if (a.ici !== m) f = { ...f, commune: a.ici.nom, ...(f.lat != null && km(f.lat, f.lon, a.ici.lat, a.ici.lon) > 6 && km(f.lat, f.lon, m.lat, m.lon) < km(f.lat, f.lon, a.ici.lat, a.ici.lon) ? { lat: null, lon: null } : {}) };
    const r = enSortieEolas(a.ici, a, f, from, to);
    if (r.ev) events.push(r.ev); else non(r.motif);
  }
  return { events, ecartes, ...(m.territoire ? { suivi: { communes: zones.length, fiches: arts.length, lues } } : {}) };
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
// Une fiche lue avant le 28 déc 2026 n'a pas d'extrait (champ « d ») : elle est relue plus tôt, mais 2 500 lectures par passage restent
// toujours aux fiches nouvelles et à celles dont la date est à revoir.
const sansExtrait = f => f.d === undefined && FICHES.reste > 2500;
export async function chargerFiches(url = 'https://raw.githubusercontent.com/Hfoury/iriscope/donnees/evenements/mairies-fiches.json') {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (r.ok) FICHES.lues = await r.json(); } catch { /* première nuit : rien à reprendre */ }
  return Object.keys(FICHES.lues).length;
}
// Secours quand un site ne répond pas : les sorties de sa dernière lecture réussie sont reprises pendant 7 jours au plus, pour celles
// qui ne sont pas passées. Elles sont gardées avec les fiches (clé « sec-<mairie> », vu = jour de cette lecture).
export function garderSecours(cle, jour, events) {
  if (events.length) FICHES.lues[`sec-${cle}`] = { vu: jour, ev: events }; else delete FICHES.lues[`sec-${cle}`];
}
export function reprendreSecours(cle, jour) {
  const g = FICHES.lues[`sec-${cle}`], limite = new Date(Date.parse(`${jour}T12:00:00Z`) - 7 * 86400000).toISOString().slice(0, 10);
  return g && g.vu >= limite ? g.ev.filter(e => e.p.some(p => p.e >= jour)) : [];
}

// Ce qu'on garde pour la nuit suivante : les fiches des sorties encore à venir ou finies depuis moins d'une semaine.
export function fichesAGarder(today) {
  const limite = new Date(Date.parse(`${today}T12:00:00Z`) - 7 * 86400000).toISOString().slice(0, 10);
  // Fiches libres finies ou sans date : gardées trois semaines, en deux mots, pour ne pas les relire chaque nuit
  const souvenir = new Date(Date.parse(`${today}T12:00:00Z`) - 22 * 86400000).toISOString().slice(0, 10), garde = {};
  for (const [k, f] of Object.entries(FICHES.lues)) {
    if (/^(?:\d\w{4}|epci-[\w-]+)-f/.test(k) && Array.isArray(f.p) && f.p.every(x => x.e < today)) { if ((f.vu || '') >= souvenir) garde[k] = { titre: f.titre, p: f.p.slice(-1), vu: f.vu }; }
    else if ((f.fin || f.vu || today) >= limite) garde[k] = f;
  }
  return garde;
}

// Carte(s) de la liste + fiche (ou rien, quand elle n'a pas encore été lue) → sortie, ou { motif } quand on l'écarte. Une seule
// conversion pour tout ce qui se lit fiche par fiche : « lettre » distingue les modèles dans l'identifiant (n = Neopse, f = fiches libres).
export function enSortieFiche(m, a, f, from, to, lettre = 'n') {
  const p = a.ps.filter(x => x.e >= from && x.s <= to).sort((x, y) => x.s.localeCompare(y.s)), cats = (f && f.cats) || [];
  if (!p.length) return { motif: 'hors période' };
  const motif = pasUneSortie(a.titre, cats, p);
  if (motif) return { motif };
  const cp = (f && f.cp) || a.cp;
  if (cp && !m.cps.includes(cp)) return { motif: 'lieu dans une autre commune' };
  // « Adresse : Thônes » : quand la mairie n'a écrit que le nom de la commune, ce n'est pas une adresse.
  // « Ékinox - Bourg-en-Bresse » : le nom du lieu ne répète pas la commune, qui est déjà écrite à côté.
  // « . » ou « - » saisi pour remplir une case obligatoire : pas un lieu
  const vide = t => (/[\p{L}\d]/u.test(t || '') && !/^(?:\d{1,2}|location|aucun lieu|lieu (?:non|a) \w+|non (?:defini|precise|communique|renseigne)|a (?:definir|preciser|confirmer|venir))$/.test(norm(t)) ? t : ''); // « aucun lieu », « à définir »
  const nc = t => norm(t).replace(/[^a-z0-9]+/g, ' ').trim(); // « Oloron Sainte-Marie » = « Oloron-Sainte-Marie »
  const lieu0 = vide((f && f.lieu) || ''), coupe = lieu0.match(/^(.*\S)\s+[-–]\s+(\S.*)$/), communes = [f && f.commune, m.nom].filter(Boolean).map(nc);
  const rue0 = vide((f && f.adresse) || ''), coupeRue = rue0.match(/^(.*\S)\s+[-–]\s+(\S.*)$/), rue1 = coupeRue && communes.includes(nc(coupeRue[2])) ? coupeRue[1] : rue0;
  const rue = communes.includes(nc(rue1)) ? '' : rue1;
  const lieu1 = coupe && communes.includes(nc(coupe[2])) ? coupe[1] : lieu0, lieu = communes.includes(nc(lieu1)) ? '' : lieu1;
  // Le point donné par la fiche est gardé s'il tombe à moins de 60 km de la commune (sinon c'est une erreur de saisie)
  const pt = f && f.lat != null && km(f.lat, f.lon, m.lat, m.lon) < 60 ? { lat: f.lat, lon: f.lon } : { lat: m.lat, lon: m.lon };
  return { ev: { id: `mairie-${m.cle || m.insee}-${lettre}${a.num}`, t: a.titre.slice(0, 140), ...pt, c: m.nom, a: (rue || lieu).slice(0, 80), ...(rue && lieu ? { n: lieu.slice(0, 80) } : {}),
    cp: cp || m.cps[0], p: p.slice(0, 6), d: a.d || (f && f.d) || '', k: cats.map(norm).filter(x => x && x.length < 25).slice(0, 3), u: a.lien, s: m.nomSource } };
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
    const avant = enSortieFiche(m, a, null, from, to);
    if (!avant.ev) { non(avant.motif); continue; }
    const cle = `${m.insee}-${a.num}`;
    let f = FICHES.lues[cle];
    if ((!f || sansExtrait(f)) && FICHES.reste > 0 && neuves < 25) {
      await sleep(1000); FICHES.reste--; neuves++;
      try { const h = await lirePage(a.lien); if (h) f = FICHES.lues[cle] = { ...lireFicheNeopse(h), d: extraitPage(h, a.titre) }; } catch { /* fiche illisible : la sortie reste, sans lieu */ }
    }
    if (f) f.fin = a.ps.reduce((x, y) => (y.e > x ? y.e : x), f.fin || '');
    const r = enSortieFiche(m, a, f, from, to);
    if (r.ev) { events.push(r.ev); if (!f) non('fiche pas encore lue (sortie gardée, sans lieu)'); } else non(r.motif);
  }
  return { events, ecartes };
}

// La famille de liens d'un agenda (champ « liens » de mairies-liste.json) : toutes les fiches rangées sous un même chemin, où « 9 »
// tient la place d'un nombre (« /agenda/ », « /evenements/9/ »). Le dernier morceau de l'adresse sert de numéro à la fiche.
const D_AGENDA = /agenda|evenement|event|manifestation|sorti|animation/i;
const PAS_FICHE = /^(?:\d{1,2}|page.*|listes?|list|categor.*|button.*|mois|semaine|jour|feed|rss|ical.*|archives?|past|passes?|ajax.*|search|recherche.*|proposer.*|soumettre.*|liens|tous|toutes|aujourd.*|demain|week-?end.*|\d{4}-\d{2}(?:-\d{2})?)(?:\.\w+)?$/;
// Ce lien mène-t-il à une fiche de la famille ? Une famille est un chemin (« /agenda/ », chiffres remplacés par 9), ou tout ce qui se range
// sous un chemin (« /evenement/** » : « /evenement/concert/nouvel-an », comme à Lyon). Sous un chemin d'agenda, un nom court suffit (« bal »).
// Les séances (début|fin) écrites sur trop de fiches d'un même site pour être vraies : plus de la moitié des fiches datées et au moins cinq ; ou,
// pour une période de plusieurs jours, un quart et au moins huit (un même soir peut être vrai : 24 réveillons aux Sables-d'Olonne).
// Dernier garde-fou, sur ce qui va être publié (31 déc 2026 : 14 sorties sur 22 au 9 janvier à Barentin, 5 sur 6 le soir des vœux au
// May-sur-Èvre). Sites lus page par page seulement : quand un même jour de début revient sur cinq sorties au moins et sur six sur dix, ces
// sorties ne sont pas annoncées. « sur » dans la liste exempte un site (réveillons des Sables-d'Olonne).
export function memeJour(l, events, ecartes = {}) {
  if (l.sur || !(l.forme === 'fiches' || l.voie === 'fiches') || events.length < 5) return;
  const n = new Map(); for (const e of events) n.set(e.p[0].s, (n.get(e.p[0].s) || 0) + 1);
  const [jour, combien] = [...n].sort((a, b) => b[1] - a[1])[0];
  if (combien < 5 || combien < events.length * 0.6) return;
  for (let i = events.length - 1; i >= 0; i--) if (events[i].p[0].s === jour) events.splice(i, 1);
  console.log(`Même jour partout : ${l.nom}, ${combien} sorties sur ${events.length + combien} retirées (${jour})`);
  ecartes['même jour sur presque toutes les sorties du site'] = (ecartes['même jour sur presque toutes les sorties du site'] || 0) + combien;
}
export function datesRepetees(fiches) {
  const datees = fiches.filter(p => p && p.length), n = new Map();
  for (const p of datees) for (const k of new Set(p.map(x => `${x.s}|${x.e}`))) n.set(k, (n.get(k) || 0) + 1);
  return new Set([...n].filter(([k, x]) => (x >= 5 && x >= datees.length * 0.55) || (x >= 8 && x >= datees.length / 4 && k.slice(0, 10) !== k.slice(11))).map(([k]) => k));
}
export function ficheDeFamille(u, famille) {
  // Famille « -9 » : les fiches sont rangées par genre, mais leur adresse finit toujours par un long numéro (Strasbourg : « /concerts/mozart-614196485 »)
  if (famille === '-9') return /-\d{8,}\/?$/.test(u.pathname);
  if (famille === '-tab-9') return /-tab-\d+\.html$/.test(u.pathname); // Scènes du Golfe (Vannes) : « /i-will-survive-tab-953.html »
  const seg = u.pathname.replace(/\/$/, '').split('/'), der = seg.pop(), chemin = seg.join('/').replace(/\d+/g, '9') + '/', dossier = famille.endsWith('**');
  if (dossier ? !(chemin.startsWith(famille.slice(0, -2)) && chemin.length > famille.length - 2) : chemin !== famille) return false;
  if (/^20\d{2}(?:[01]\d(?:[0-3]\d)?)?$/.test(der)) return false; // jour ou mois d'un calendrier (« 20261129 », Perpignan), pas une sortie
  if (dossier && /\/categories?\//.test(chemin.slice(famille.length - 2 - 1))) return false; // la page d'une rubrique, pas une sortie (Cabannes, Camaret-sur-Aigues)
  if (PAS_FICHE.test(norm(decodeURI(der.replace(/%(?![0-9a-f]{2})/gi, ''))))) return false;
  return D_AGENDA.test(famille) ? der.length >= 3 : der.length >= 8 && /[-_]|\d{3}/.test(der);
}
// Famille « cartes » : les fiches n'ont pas de chemin à elles (« /concert-du-nouvel-an », rangées à la racine du site). On suit seulement les liens
// dont la carte, dans la page de liste, porte une date ; le menu et le pied de page n'en ont pas.
const PAS_CARTE = /\.(?:jpe?g|png|gif|webp|svg|pdf|docx?|xlsx?|ics|zip|mp\d)$|\/(?:uploads?|medias?|tags?|categor[a-z_-]*|type[a-z_-]*|author|feed|lieux?|venue|organi[sz][a-z-]*|galerie[a-z_-]*|offres?-d.?emplois?|deliberations?|marches-publics|proces-verb[a-z-]*|comptes?-rendus?)(?:\/|$)/i;
export function liensCartes(html, base, repere = '') {
  const u0 = new URL(base), racine = x => x.hostname.replace(/^www\./, ''), vus = new Map();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)/gi)) {
    let u; try { u = new URL(m[1].replace(/&amp;/g, '&'), base); decodeURIComponent(u.pathname); } catch { continue; }
    if (!/^http/.test(u.protocol) || racine(u) !== racine(u0) || u.pathname.length < 5 || (u.pathname.replace(/\/$/, '') === u0.pathname.replace(/\/$/, '') && ![...u.searchParams].some(([k, v]) => /^\d+$/.test(v) && u0.searchParams.get(k) !== v && !/page|^p$|offset|month|year|day|mois|annee|jour|date|cat/i.test(k))) || PAS_CARTE.test(u.pathname)) continue;
    const num = u.pathname.replace(/\/$/, '').split('/').pop(); if (!u.search && PAS_FICHE.test(norm(decodeURIComponent(num)))) continue;
    const c = u.origin + u.pathname + ([...u.searchParams].some(([k, v]) => /^\d+$/.test(v) && !/page|^p$/i.test(k)) ? u.search : '');
    if (!vus.has(c)) vus.set(c, []); vus.get(c).push([m.index, m[0], u]);
  }
  const tous = [...vus].flatMap(([c, l]) => l.map(x => [x[0], c])), out = [];
  for (const [c, l] of vus) for (const [i, brut, u] of l) {
    const d = dateDeCarte(html, i, tous.filter(x => x[1] !== c).map(x => x[0]), repere);
    if (!d) continue;
    out.push([brut, c, norm(decodeURIComponent(u.pathname.replace(/\/$/, '').split('/').pop()) + (c.includes('?') ? c.split('?')[1] : '')).replace(/\.html?/, '').replace(/[^a-z0-9]+/g, '-').slice(0, 60), d]); break;
  }
  return out;
}
export function liensFamille(html, base, famille) {
  if (famille === 'cartes') return liensCartes(html, base, new Date().toISOString().slice(0, 10));
  const out = [], hote = new URL(base).hostname;
  // Famille « ?s_ev_id » : le numéro de la fiche est dans l'adresse (« details.php?s_ev_id=34245 », comme à Reims), sans les filtres de la liste
  if (famille.startsWith('?')) {
    for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)/gi)) {
      let u; try { u = new URL(m[1].replace(/&amp;/g, '&'), base); } catch { continue; }
      const id = u.searchParams.get(famille.slice(1));
      if (u.hostname === hote && /^\d+$/.test(id || '')) out.push([m[0], `${u.origin}${u.pathname}${famille}=${id}`, id]);
    }
    return out;
  }
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)/gi)) {
    let u; try { u = new URL(m[1].replace(/&amp;/g, '&'), base); if (u.hostname !== hote || !ficheDeFamille(u, famille)) continue; decodeURIComponent(u.pathname); } catch { continue; }
    out.push([m[0], u.href, norm(decodeURIComponent(u.pathname.replace(/\/$/, '').split('/').pop())).replace(/\.html?$/, '').replace(/[^a-z0-9]+/g, '-').slice(0, 60)]);
  }
  return out;
}

// Agenda dessiné par un script : la page de liste est vide pour un robot, mais le plan du site (sitemap.xml, fait pour être lu par les robots) donne
// l'adresse de chaque sortie et le jour de sa dernière modification. plan = son adresse dans mairies-liste.json ; liens = la famille des fiches.
// Les plus récemment modifiées d'abord ; celles que personne n'a touchées depuis cinq mois parlent du passé. Sans aucun jour, un plan de plus de 150 fiches est trop vieux pour servir.
export async function liensPlan(m, from, lirePage = page) {
  const plans = [m.plan], vus = new Map(), limite = new Date(Date.parse(`${from}T12:00:00Z`) - 150 * 86400000).toISOString().slice(0, 10);
  let dates = 0;
  for (let i = 0; i < plans.length && i < 7; i++) {
    if (i) await sleep(1000);
    const x = await lirePage(plans[i]), l = [...x.matchAll(/<(?:url|sitemap)>([\s\S]*?)<\/(?:url|sitemap)>/gi)].map(e => [ent((e[1].match(/<loc>([\s\S]*?)<\/loc>/i) || [])[1] || '').trim(), (e[1].match(/<lastmod>\s*(\d{4}-\d{2}-\d{2})/i) || [])[1] || '']);
    if (/<sitemapindex/i.test(x)) { const bons = l.filter(e => /agenda|even|event|manif|sorti|anim|rdv|rendez/i.test(e[0].split('/').slice(3).join('/')) && !/categ|tag|type/i.test(e[0])).map(e => e[0]); plans.push(...(bons.length ? bons.slice(-3) : l.slice(0, 4).map(e => e[0]))); continue; }
    for (const [lien, j] of l) {
      let u; try { u = new URL(lien); if (!ficheDeFamille(u, m.liens)) continue; decodeURIComponent(u.pathname); } catch { continue; }
      const jour = j > from ? from : j; if (jour) dates++;
      vus.set(u.origin + u.pathname, jour);
    }
  }
  if (!dates && vus.size > 150) return [];
  return [...vus].filter(([, j]) => !dates || j >= limite).sort((a, b) => b[1].localeCompare(a[1])).slice(0, 240)
    .map(([lien]) => ['', lien, norm(decodeURIComponent(new URL(lien).pathname.replace(/\/$/, '').split('/').pop())).replace(/\.html?$/, '').replace(/[^a-z0-9]+/g, '-').slice(0, 60)]);
}

// Lit un agenda « sur mesure » : les liens des fiches, page après page, puis chaque fiche (lireFicheLibre). Dans mairies-liste.json :
//   agenda = adresse de la liste ; filtre = paramètres de période à y ajouter, quand le site sait trier (« {d} » et « {f} » = jj/mm/aaaa) ;
//   territoire = true pour une intercommunalité (chaque sortie est posée dans sa commune) ; source = le nom à afficher ; cle = sa clé.
// Les fiches lues sont gardées d'une nuit à l'autre (FICHES) et relues au bout de trois jours, car une date peut changer. Les listes
// vont de la sortie la plus proche à la plus lointaine : on s'arrête après huit fiches de suite qui tombent toutes après la période.
// Au plus 60 fiches lues par site et par passage : un gros agenda se lit en quelques nuits, sans jamais peser sur le site.
export async function lireFiches(m, from, to, lirePage = page) {
  const events = [], ecartes = {}, non = k => { ecartes[k] = (ecartes[k] || 0) + 1; }, vus = new Set();
  const j2 = d => encodeURIComponent(jjmmaaaa(d)), vieux = new Date(Date.parse(`${from}T12:00:00Z`) - 3 * 86400000).toISOString().slice(0, 10);
  const tresVieux = new Date(Date.parse(`${from}T12:00:00Z`) - 21 * 86400000).toISOString().slice(0, 10);
  let url = m.filtre ? `${m.agenda}${m.agenda.includes('?') ? '&' : '?'}${m.filtre.replace('{d}', j2(from)).replace('{f}', j2(to))}` : m.agenda;
  // Une intercommunalité a plus de sorties qu'une commune : son plafond est plus haut, elle reste lue en moins de trois minutes
  const plafond = m.territoire ? 150 : 60, pagesMax = m.territoire ? 40 : 15, perdus = [], toutes = [], prefixe = `${m.cle || m.insee}-f`;
  let lues = 0, apres = 0, n = 0, reprises = 0;
  const net = lien => (m.liens || '').startsWith('?') || m.liens === 'cartes' ? lien : lien.split('?')[0];
  // Une fiche lue → sa sortie, posée dans sa commune ; rend vrai quand toutes ses dates tombent après la période
  const garder = async (num, lien, f) => {
    if (!f.p.length) { non('sans date lisible'); return false; }
    f.fin = f.p.reduce((x, y) => (y.e > x ? y.e : x), '');
    let ici = m;
    // Intercommunalité : la sortie va dans la commune de son lieu. Un code postal sert souvent plusieurs communes : c'est le nom qui décide.
    if ((m.territoire || f.ou) && !(f.commune && norm(f.commune).replace(/[^a-z]+/g, ' ') === norm(m.nom).replace(/[^a-z]+/g, ' '))) {
      const ou = await communeDuLieu(f.cp, f.commune || (f.cp ? '' : f.lieu), m.dep, f.lat, f.lon);
      if (!ou && m.territoire) {
        if (f.p.some(x => x.e >= from && x.s <= to)) { non('lieu sans commune reconnue'); if (perdus.length < 12) perdus.push(`${f.cp} ${f.commune} | ${f.lieu} | ${f.adresse}`.slice(0, 90)); }
        return false;
      }
      if (ou) ici = { ...m, ...ou };
    }
    // « Danses métisses 2023 » : la fiche d'une édition passée, dont la date a été mal comprise
    const ans = m.liens ? (f.titre.match(/\b20[12]\d\b/g) || []) : [];
    if (ans.length && ans.every(a => +a < +from.slice(0, 4))) { non('édition passée'); return false; }
    // Ouvert depuis des années et pour des années (« Musée d'histoire de Lyon », 2023 à 2030) : un lieu, pas une sortie
    if (f.p.length && f.p.every(x => Date.parse(x.e) - Date.parse(x.s) > 3 * 366 * 86400000)) { non('lieu ouvert toute l’année'); return false; }
    const r = enSortieFiche(ici, { num, titre: f.titre, lien, ps: f.p, cp: '' }, f, from, to, 'f');
    if (r.ev) events.push(r.ev); else non(r.motif);
    return f.p.every(x => x.s > to);
  };
  let pasListe = 0;
  pages: while (url && n < pagesMax) {
    const h = m.plan ? '' : m.rendu ? await pageRendue(url) : await lirePage(url), liens = [];
    n++;
    for (const [, lien, num] of m.plan ? await liensPlan(m, from, lirePage) : m.liens ? liensFamille(h, url, m.liens) : h.matchAll(/href="([^"]*\/(?:agenda|evenement)\/(\d+)\/[^"]*)"/g)) {
      if (vus.has(num)) continue;
      vus.add(num);
      try { liens.push({ num, lien: new URL(lien.replace(/&amp;/g, '&'), url).href }); } catch { /* lien illisible */ }
    }
    // Où est chaque lien dans la page, pour lire la date écrite sur la carte de la sortie
    if (m.liens) {
      const places = [...h.matchAll(/<a\b[^>]*href=["']([^"'#]+)/gi)].map(x => { try { return [x.index, new URL(x[1].replace(/&amp;/g, '&'), url).href]; } catch { return null; } }).filter(x => x && liens.some(a => a.lien === x[1]));
      for (const a of liens) { const ici = places.find(x => x[1] === a.lien); if (ici) { const l = places.filter(x => x[1] !== a.lien).map(x => x[0]); a.carte = dateDeCarte(h, ici[0], l, from); if (m.liens === 'cartes' || m.liens[0] === '?') a.nom = titreDeCarte(carteDe(h, ici[0], l)); } }
    }
    for (const a of liens) {
      if (!a.lien.startsWith(new URL(m.agenda).origin)) { non('lien hors du site'); continue; }
      const cle = prefixe + a.num;
      let f = FICHES.lues[cle];
      // Une fiche finie ou sans date ne se relit que toutes les trois semaines : les vieux agendas gardent des centaines de fiches passées
      const morte = f && (!f.p.length || f.p.every(x => x.e < from));
      // « relire » (mairies-liste.json) : le lecteur de ce site a été corrigé ce jour-là, les lectures plus anciennes sont à refaire
      if ((!f || (f.vu || '') < (morte ? tresVieux : vieux) || (f.vu || '') < (m.relire || '') || (!morte && sansExtrait(f))) && FICHES.reste > 0 && lues < plafond) {
        await sleep(1000); FICHES.reste--; lues++;
        try { const h1 = await lirePage(a.lien), x = (m.liens ? lireFicheFamille : lireFicheLibre)(h1, a.lien, from, a.carte); if (!x.titre && a.nom) x.titre = a.nom; if (x.titre) f = FICHES.lues[cle] = { ...x, d: extraitPage(h1, x.titre), vu: from, u: net(a.lien) }; } catch { /* fiche illisible : on garde l'ancienne lecture */ }
      }
      if (!f) { non(lues >= plafond ? `fiche pas encore lue (${plafond} par passage)` : 'fiche illisible'); continue; }
      f.ls = from; // vue ce jour dans la liste
      if (TITRE_VIDE.test(norm(f.titre))) { if (!a.nom) { non('sans titre'); continue; } f = { ...f, titre: a.nom }; }
      if (!f.p.length && a.carte) f = { ...f, p: [a.carte] }; // la fiche ne dit pas sa date, la liste oui
      toutes.push([a, f]);
      apres = (await garder(a.num, net(a.lien), f)) ? apres + 1 : 0;
      if (apres >= 8 && !m.plan) break pages; // un plan de site n'est pas rangé par date de sortie
    }
    // La page suivante : le bouton « Plus de résultats » (indicePage=1, puis 2…), sinon le lien de la page n + 1 (ip=2, puis 3…)
    const hrefs = [...h.matchAll(/href="([^"]+)"/g)].map(x => x[1].replace(/&amp;/g, '&'));
    if (n === 1) pasListe = Math.min(...hrefs.map(x => +(x.match(/\/\(offset\)\/(\d+)$/) || [])[1]).filter(Boolean));
    const suite = hrefs.find(x => +(x.match(/[?&]indicePage=(\d+)/) || [])[1] === n) || hrefs.find(x => +(x.match(/[?&]ip=(\d+)/) || [])[1] === n + 1)
      // eZ Publish : « /Les-evenements/(page)/2 », ou « /Evenements/(offset)/10 » (le pas est le plus petit écart de la première page)
      || (m.liens && (hrefs.find(x => +(x.match(/\/\(page\)\/(\d+)$/) || [])[1] === n + 1) || hrefs.find(x => +(x.match(/\/\(offset\)\/(\d+)$/) || [])[1] === n * pasListe)))
      || (m.liens && hrefs.find(x => +(x.match(m.page0 ? /[?&]page=(?:\d+%2C)*(\d+)/i : /(?:[?&](?:page|p|currentPage|[a-z_]+%5B(?:current)?page%5D)=|\/page[/-])(\d+)/i) || [])[1] === (m.page0 ? n : n + 1)));
    url = '';
    if (liens.length && suite) { try { url = new URL(suite, m.agenda).href; } catch { /* lien illisible */ } }
    if (url) await sleep(1000);
  }
  // Une liste vide alors qu'on y a lu des fiches ces trois derniers jours : le site est en panne ou se met à jour (vu à 1 h 30 du matin,
  // pendant dix minutes, sur un agenda de 221 sorties). Les fiches connues restent annoncées, plutôt que de vider tout un territoire.
  // Sept jours ici, et non trois : Les Pennes-Mirabeau ont rendu une liste vide plusieurs matins de suite (2 janv. 2027, 47 sorties perdues).
  if (!vus.size) {
    const semaine = new Date(Date.parse(`${from}T12:00:00Z`) - 7 * 86400000).toISOString().slice(0, 10);
    for (const [k, f] of Object.entries(FICHES.lues)) if (k.startsWith(prefixe) && f.u && (f.ls || f.vu || '') >= semaine) { reprises++; await garder(k.slice(prefixe.length), f.u, f); }
  }
  // Une liste rangée au hasard, ou une page en panne, oublie des sorties d'un passage à l'autre (Vannes, 29 déc 2026 : 70 fiches un jour, 46 le lendemain, 12 sorties
  // perdues). Une fiche vue dans la liste ces trois derniers jours, encore à venir, reste annoncée.
  else for (const [k, f] of Object.entries(FICHES.lues)) {
    if (!k.startsWith(prefixe) || !f.u || !f.p || !f.p.some(x => x.e >= from) || (f.ls || f.vu || '') < vieux || vus.has(k.slice(prefixe.length))) continue;
    if (m.liens && m.liens !== 'cartes' && !m.liens.startsWith('?')) { try { if (!ficheDeFamille(new URL(f.u), m.liens)) continue; } catch { continue; } }
    reprises++; await garder(k.slice(prefixe.length), f.u, f);
  }
  // Garde-fou : la même date sur la plupart des fiches d'un site n'est pas celle des sorties. Elle vient du menu, du jour affiché en tête ou
  // d'une sortie proposée sur toutes les pages (27 déc 2026 : 71 fiches sur 71 à Peypin). On préfère ne rien annoncer que de mentir.
  // « sur » (mairies-liste.json) : les dates de ce site viennent d'un lecteur écrit pour lui, un même soir peut être vrai (réveillons des Sables).
  const fausses = datesRepetees(Object.entries(FICHES.lues).filter(([k]) => k.startsWith(prefixe)).map(([, f]) => f.p));
  if (fausses.size && !m.sur) for (let i = events.length - 1; i >= 0; i--) {
    events[i].p = events[i].p.filter(x => !fausses.has(`${x.s}|${x.e}`));
    if (!events[i].p.length) events.splice(i, 1);
  }
  // Leur vraie date : celle de leur carte dans la liste, sinon la première écrite sous leur titre. Sans l'une ni l'autre, rien n'est annoncé.
  if (fausses.size && !m.sur) for (const [a, f] of toutes) {
    if (!f.p.length || !f.p.every(x => fausses.has(`${x.s}|${x.e}`))) continue;
    const vrai = [f.pres, a.carte].find(x => x && !fausses.has(`${x.s}|${x.e}`));
    if (vrai) await garder(a.num, net(a.lien), { ...f, p: [vrai] }); else non('même date sur presque toutes les fiches du site');
  }
  // Sites lus par leur plan ou par leurs cartes : une fiche finie y renvoie parfois à la page d'agenda (même titre et même jour partout, Loon-Plage), ou toutes
  // les fiches portent le même jour (Coudekerque-Branche). On préfère ne rien annoncer.
  if (m.liens === 'cartes' && toutes.filter(([, f]) => f.p.length && f.p.every(x => x.e < from)).length > toutes.length / 2) { // page d'actualités : la date du jour est celle de l'article
    for (let i = events.length - 1; i >= 0; i--) if (events[i].p.length === 1 && events[i].p[0].s === from && events[i].p[0].e === from && !events[i].p[0].st) events.splice(i, 1);
  }
  if (m.plan || m.liens === 'cartes' || (m.liens || '')[0] === '?') {
    const jour = e => e.p.map(x => `${x.s}|${x.e}`).join(), compte = f => { const c = {}; for (const e of events) c[f(e)] = (c[f(e)] || 0) + 1; return c; };
    const cj = compte(jour), ct = compte(e => `${norm(e.t)}|${jour(e)}`), total = events.length;
    for (let i = total - 1; i >= 0; i--) { const e = events[i]; if (ct[`${norm(e.t)}|${jour(e)}`] >= 3 || (cj[jour(e)] >= 3 && cj[jour(e)] > total * 0.5)) { events.splice(i, 1); non('même jour partout'); } }
  }
  return { events, ecartes, suivi: { pages: n, fiches: vus.size, lues, ...(reprises ? { 'fiches absentes de la liste, reprises des nuits passées': reprises } : {}), ...(perdus.length ? { 'lieux sans commune reconnue': perdus } : {}) } };
}

// Centre et codes postaux de chaque commune (geo.api.gouv.fr), lus une fois par passage.
// L'annuaire des communes répond parfois lentement quand on l'interroge mille fois de suite : trois essais, espacés.
async function annuaire(chemin) {
  let erreur;
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch(`https://geo.api.gouv.fr/${chemin}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.json();
      erreur = new Error(`annuaire des communes HTTP ${r.status}`);
      if (r.status === 404) break;
    } catch (e) { erreur = e; }
    await sleep(2000 * (k + 1));
  }
  throw erreur;
}
async function commune(insee) {
  const j = await annuaire(`communes/${insee}?fields=centre,codesPostaux,codeDepartement`);
  return { lat: j.centre.coordinates[1], lon: j.centre.coordinates[0], cps: j.codesPostaux || [], dep: j.codeDepartement || '' };
}
// Une intercommunalité annonce des sorties dans toutes ses communes : chacune est posée dans SA commune, retrouvée par son code postal
// et son nom (ou, sans code postal, par son nom dans le département). Sans commune reconnue, la sortie est écartée : on ne devine pas.
const LIEUX = new Map();
async function communeDuLieu(cp, nom, dep, lat = null, lon = null) {
  const geo = async q => { try { return await annuaire(`communes?${q}&fields=nom,centre,codesPostaux`); } catch { return []; } };
  const forme = c => (c && c.centre ? { nom: c.nom, lat: c.centre.coordinates[1], lon: c.centre.coordinates[0], cps: c.codesPostaux || [] } : null);
  const une = (cle, lire) => { if (!LIEUX.has(cle)) LIEUX.set(cle, lire()); return LIEUX.get(cle); };
  const parNom = !cp && !nom ? null : await une(`${cp}|${norm(nom)}|${dep}`, async () => {
    const l = await geo(cp ? `codePostal=${cp}` : `nom=${encodeURIComponent(nom)}&codeDepartement=${dep}&boost=population&limit=5`);
    return forme(l.find(x => norm(x.nom) === norm(nom)) || l.find(x => nom && nommeLaCommune(x.nom, nom)) || (cp && l.length === 1 ? l[0] : null));
  });
  // Le nom écrit n'est pas celui d'une commune d'aujourd'hui (station de ski, ancienne commune fusionnée…) : le point de la fiche décide.
  if (parNom || lat == null) return parNom;
  return une(`${lat.toFixed(3)},${lon.toFixed(3)}`, async () => forme((await geo(`lat=${lat}&lon=${lon}`))[0]));
}

// ——— Fiches « libres » (26 déc 2026) : agendas dessinés sur mesure, ville par ville ———
// Sur les sites Eolas, seuls Quimper et son agglomération ont l'agenda décrit plus haut. Les autres villes (Meylan, Clichy, Eybens,
// Montrouge, Saint-Quentin, Bourg-en-Bresse…) ont chacune le leur, mais avec des points communs : la liste mène à des fiches
// /agenda/<n°>/… ou /evenement/<n°>/…, et chaque fiche écrit son titre, sa date en toutes lettres et son lieu. On lit donc les fiches.
const JSEM = '(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|(?:lun|mar|mer|jeu|ven|sam|dim)\\.)';
const UNE = '(?:(\\d{1,2})(?:er)? ([a-z]{3,9})\\.?(?: (\\d{4}))?|(\\d{1,2})/(\\d{1,2})/(\\d{4}))';
const HM = '(\\d{1,2}) ?(?:h|:) ?(\\d{2})?';
// « janvier », « janv. », « déc. » : le mois entier ou son début (trois lettres au moins, un seul mois possible)
const moisFr = mot => { const k = norm(mot || '').replace(/\.$/, ''); if (MOIS[k]) return MOIS[k]; const c = k.length >= 3 ? Object.keys(MOIS).filter(x => x.startsWith(k)) : []; return c.length === 1 ? MOIS[c[0]] : 0; };
const hhmm = (h, mn) => (h && +h < 24 && +(mn || 0) < 60 ? `${String(h).padStart(2, '0')}:${mn || '00'}` : '');
// Les six groupes de UNE → date. Sans année (« 13 janv. »), on prend l'année qui tombe le plus près du repère.
function uneDate(g, repere) {
  if (g[3]) { const d = iso(g[5], +g[4], +g[3]); return vraie(d) ? d : ''; }
  const mo = moisFr(g[1]); if (!mo) return '';
  if (g[2]) { const d = iso(g[2], mo, +g[0]); return vraie(d) ? d : ''; }
  if (!repere) return '';
  const a0 = +repere.slice(0, 4);
  return [a0 - 1, a0, a0 + 1].map(a => iso(a, mo, +g[0])).filter(vraie).sort((x, y) => ecart(x, repere) - ecart(y, repere))[0] || '';
}
// Une date ou une plage écrite en clair, avec ou sans heures, au DÉBUT du texte (ce qui suit est ignoré) :
// « Le 05 janvier 2027 de 09h00 à 11h00 », « Mercredi 30 décembre 2026 de 08h00 à 12h30 », « Le 14 janvier 2027 à 19h30 »,
// « Du 27 juin 2026 au 03 janvier 2027 », « Du 5 au 12 janvier 2027 », « Du 26 décembre 2026 14h30 au 27 décembre 2026 19h00 »,
// « 26 déc. 2026 », « Le 30/12/2026 09h00 | 11h00 », « 13 janv. » (sans année : la plus proche du repère). Rend { s, e, st, et } ou rien.
export function periodeFr(texte, repere = '') {
  const t = norm(texte).replace(/[\s ]+/g, ' ').trim().replace(/^[^a-z0-9]+/, '').replace(/^(?:dates?(?: ?\(s\))? ?:? ?)/, '');
  const pre = `^(?:(?:le|les|du|des le|a partir du|a compter du|depuis le) )?(?:${JSEM} )?`;
  // Plage : le début peut n'être qu'un jour (« du 5 au 12 janvier 2027 ») ou un jour et un mois (« du 28 décembre au 3 janvier 2027 »)
  let m = t.match(new RegExp(`${pre}${UNE}(?:,? (?:a |de )?${HM})? ?(?:au|jusqu.au|-|–|>|→) ?(?:${JSEM} )?${UNE}(?:,? (?:a )?${HM})?`));
  if (!m) m = t.match(new RegExp(`${pre}(\\d{1,2})(?:er)?()()()()()()() ?(?:au|-|–|>) ?(?:${JSEM} )?${UNE}()()`));
  if (m) {
    const e = uneDate(m.slice(9, 15), repere);
    if (!e) return null;
    let s = m[2] || m[4] ? uneDate(m.slice(1, 7), m[3] ? '' : e) : iso(e.slice(0, 4), +e.slice(5, 7), +m[1]);
    if (s > e && !m[3] && !m[4]) s = `${+s.slice(0, 4) - 1}${s.slice(4)}`; // « du 28 décembre au 3 janvier 2027 » : le début est de l'année d'avant
    if (!s || !vraie(s) || s > e) return null;
    const st = hhmm(m[7], m[8]), et = hhmm(m[15], m[16]);
    // Une heure seule après la plage (« du 4 décembre au 6 février à 18h00 ») est celle du début : une fin sans début ne dit rien.
    // Sur plusieurs jours, la fin peut tomber plus tôt dans la journée que le début (« du 31 décembre 20h00 au 1er janvier 05h00 »).
    if (!st && et) return { s, e, st: et === '00:00' ? '' : et, et: '' };
    if (st === '00:00' && (!et || et === '00:00')) return { s, e, st: '', et: '' };
    if (st) return { s, e, st, et: et && (et > st || e > s) ? et : '' };
    return { s, e, ...heuresApres(t.slice(m[0].length), e > s) };
  }
  // « Jusqu'au 10 janvier 2027 » : c'est déjà commencé
  m = repere && t.match(new RegExp(`^jusqu.au (?:${JSEM} )?${UNE}`));
  if (m) { const e = uneDate(m.slice(1, 7), repere); return e && e >= repere ? { s: repere, e, st: '', et: '' } : null; }
  m = t.match(new RegExp(`${pre}${UNE}`));
  if (!m) return null;
  const s = uneDate(m.slice(1, 7), repere);
  return s ? { s, e: s, ...heuresApres(t.slice(m[0].length)) } : null;
}
// Les heures qui suivent une date : « de 09h00 à 11h00 », « 09h00 | 11h00 », « à 19h30 ». Deux séances (« à 14h et 16h ») ne sont pas devinées.
function heuresApres(reste, plusieursJours = false) {
  const r = reste.replace(/^[\s,;:./-]+/, '');
  let m = r.match(new RegExp(`^(?:de |entre )?${HM} ?(?:a|-|–|\\|) ?${HM}(?![0-9])`));
  if (m) { const st = hhmm(m[1], m[2]), et = hhmm(m[3], m[4]); return st === '00:00' && (!et || et === '00:00') ? { st: '', et: '' } : { st, et: et > st || (plusieursJours && et && et !== st) ? et : '' }; }
  m = r.match(new RegExp(`^(?:a |des |a partir de )?${HM}(?![0-9])(?! ?(?:et|,|/) ?\\d)`));
  const st = m ? hhmm(m[1], m[2]) : '';
  return { st: st === '00:00' ? '' : st, et: '' };
}

// Contenu d'un élément, à partir de la position de sa balise ouvrante (les balises de même nom qu'il contient sont comptées)
function contenu(h, i) {
  const o = h.slice(i, i + 2000).match(/^<([a-z0-9]+)\b[^>]*>/i);
  if (!o) return '';
  const re = new RegExp(`<(/?)${o[1]}\\b[^>]*>`, 'gi'), d = i + o[0].length; re.lastIndex = d;
  for (let n = 1, m; (m = re.exec(h));) { n += m[1] ? -1 : 1; if (!n) return h.slice(d, m.index); }
  return h.slice(d, d + 3000);
}
// Les éléments dont la classe répond au motif, dans l'ordre de la page : [{ classe, html, i }]
function blocs(h, re) {
  const out = [];
  for (const m of h.matchAll(/<([a-z0-9]+)\b[^>]*?\bclass="([^"]*)"[^>]*>/gi)) if (re.test(m[2])) out.push({ classe: m[2], html: contenu(h, m.index), i: m.index });
  return out;
}
// Le texte d'un bout de page, une ligne par bloc (retour à la ligne, fin de paragraphe, de ligne de liste ou de titre)
const lignesDe = x => String(x).replace(/<br\s*\/?>|<\/(?:p|div|li|h\d|address|dd|dt)>/gi, '\n').split('\n').map(ent).filter(Boolean);
const VOIE = /\b(?:rue|avenue|av\.?|boulevard|bd|place|chemin|all[ée]e|route|impasse|quai|cours|square|esplanade|parvis|passage|mont[ée]e|promenade|lieu-dit)\b/i;

// « Maison des Arts / Place Bichat / 01450 Poncin », « Hôtel de Ville - 1 rue de l'Hôtel de Ville - 38070 Saint-Quentin-Fallavier »,
// « Médiathèque 32 rue Gabriel-Péri 92120 MONTROUGE » → { lieu, adresse, cp, commune }
export function lieuLibre(lignes0) {
  // « 8, rue de la Paix » coupé aux virgules : le numéro seul retrouve sa rue
  const lignes = lignes0.reduce((acc, x) => { if (acc.length && /^\d{1,4}(?: ?(?:bis|ter))?$/i.test(acc[acc.length - 1])) acc[acc.length - 1] += ` ${x}`; else acc.push(x); return acc; }, []);
  // « Salle et horaire à préciser » : la mairie ne sait pas encore, ce n'est pas un lieu
  let l = lignes.filter(x => !INTITULE.test(x) && !/^(?:lieux?|adresse|o[uù] ?\??|se rendre .*|comment s.y rendre.*|acc[èe]s) ?:?$/i.test(x) && !/(?:^|\s)[àa] (?:pr[ée]ciser|d[ée]finir|confirmer|d[ée]terminer)\b/i.test(x)).map(x => x.replace(/^(?:lieux?|adresse|o[uù]) ?:? ?(?=\S)/i, '').replace(/\s*(?:comment s.y rendre|voir (?:sur )?(?:la|le) (?:carte|plan)|itin[ée]raire|plan d.acc[èe]s|afficher (?:la carte|le plan)).*$/i, '').trim()).filter(Boolean);
  if (l.length === 1) l = l[0].split(/\s+[-–|]\s+/).map(x => x.trim()).filter(Boolean);
  // « Galerie Saint-Jacques, 14 rue de la Sellerie, à Saint-Quentin » : une ligne à virgules, dont un morceau est une voie
  if (l.length === 1 && /,/.test(l[0])) { const v = l[0].split(/\s*,\s*/).filter(Boolean); if (v.length > 1 && v.slice(1).some(x => VOIE.test(x))) l = v.filter(x => !/^[àa] /i.test(x)); }
  let cp = '', commune = '';
  const out = [];
  for (const x of l) {
    const m = !cp && x.match(/^(.*?)\b(\d{5})\b[ ,-]*(.*)$/);
    if (m && !/^\d{5}$/.test(m[1].trim())) { cp = m[2]; commune = m[3].replace(/\bcedex.*$/i, '').replace(/\s*\(?france\)?$/i, '').trim(); if (m[1].trim()) out.push(m[1].replace(/[\s,-]+$/, '')); } else if (!cp || !out.length) out.push(x);
  }
  // Une seule ligne « Médiathèque 32 rue Gabriel-Péri » : le nom du lieu s'arrête où commence la voie
  if (out.length === 1) { const m = out[0].match(/^(\D{3,}?)[\s,]+(\d{1,4}(?: ?(?:bis|ter))?,? .*)$/); if (m && VOIE.test(m[2])) out.splice(0, 1, m[1].trim(), m[2].trim()); }
  const rue = out.find(x => VOIE.test(x) || /^\d{1,4}\b/.test(x)) || '', nom = out.find(x => x !== rue) || '';
  return { lieu: nom.slice(0, 80), adresse: rue.slice(0, 80), cp, commune: commune.slice(0, 60) };
}

// Fiche d'une sortie sur un site dont l'agenda est dessiné sur mesure. « lien » = son adresse (elle porte souvent le titre), « repere » =
// le jour de la lecture (pour les dates écrites sans année). Rend { titre, cats, p, lieu, adresse, cp, commune } ; p vide = date non lue.
// « Mercredis 23 et 30 décembre à 15 h », « Mercredis 6 janvier, 3 février et 3 mars » (Vannes) : une séance par jour écrit. Rend [] si
// la ligne n'est pas une suite d'au moins deux jours.
export function joursListe(texte, repere) {
  const t = norm(texte).replace(/\s+/g, ' ').trim().replace(/^.{0,80}: ?(?=(?:les )?(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche))/, '');
  const m = t.match(/^(?:les )?(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s? ((?:\d{1,2}(?:er)?(?: [a-z]{3,9}\.?)?(?:, ?| et ))+\d{1,2}(?:er)? [a-z]{3,9}\.?)(?: (\d{4}))?(.*)$/);
  if (!m || /\bsauf\b/.test(m[3])) return [];
  const h = heuresApres(m[3]), out = []; let mois = '';
  for (const x of m[1].split(/, ?| et /).reverse()) {
    const [j, mo] = x.split(' '); mois = mo || mois;
    const p = periodeFr(`${j} ${mois}${m[2] ? ` ${m[2]}` : ''}`, repere); if (!p || p.s !== p.e) return [];
    out.unshift({ s: p.s, e: p.s, st: h.st, et: h.et });
  }
  return out;
}

// Une fiche des Scènes du Golfe (Vannes et Arradon) : jours et mois en grand, puis « Théâtre • 20H • Palais des Arts, Vannes - Salle Lesage »
export function lireFicheScenes(h, repere) {
  const jours = ent((h.match(/class="daysD"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] || ''), mois = ent((h.match(/class="yearsD"[^>]*>\s*<div>([\s\S]*?)<\/div>/i) || [])[1] || '');
  const infos = ent((h.match(/class="showtheme"[^>]*>([\s\S]*?)<\/p>/i) || [])[1] || '').split('•').map(x => x.trim());
  const n = jours.match(/^(\d{1,2})(?: ?- ?(\d{1,2}))?$/), hr = (infos.find(x => /^\d{1,2} ?h ?(?:\d{2})?$/i.test(x)) || '').match(/(\d{1,2}) ?h ?(\d{2})?/i);
  const p = n && mois ? periodeFr(n[2] ? `${n[1]} ${mois} au ${n[2]} ${mois}` : `${n[1]} ${mois}`, repere) : null, st = hr ? `${hr[1].padStart(2, '0')}:${hr[2] || '00'}` : '';
  const ou = infos.length > 1 ? infos[infos.length - 1] : '', v = ou.match(/^(.*?), ([^-]+?)(?: - .*)?$/);
  return { titre: ent((h.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || ''), cats: infos[0] && !/\d/.test(infos[0]) ? [infos[0]] : [], p: p ? [{ ...p, st, et: '' }] : [], lieu: v ? v[1] : ou, adresse: '', cp: '', commune: v ? v[2].trim() : '' };
}
export function lireFicheLibre(html, lien = '', repere = '') {
  // Drupal écrit le nom de chaque champ dans la page, caché aux yeux (« Equipement ») : ce n'est ni un lieu ni un titre
  // « Publié le <time>23 décembre 2026</time> », « Modifié le : … » (Saint-Herblain, Ancenis) : la date de la page, jamais celle de la sortie
  const h = String(html).replace(/(?:publi|modifi|post|r[ée]dig)[ée]e?s?\s+le\s*:?\s*(?:<(?!time)[^>]*>\s*)*<time\b[^>]*>[\s\S]{0,80}?<\/time>|mise? (?:à|&agrave;) jour\s+le\s*:?\s*(?:<(?!time)[^>]*>\s*)*<time\b[^>]*>[\s\S]{0,80}?<\/time>/gi, ' ').replace(/<(div|span)\b[^>]*class="[^"]*\bfield-{1,2}(?:_{0,2})label\b[^"]*(?:sr-only|visually-hidden)[^"]*"[^>]*>[^<]*<\/\1>/gi, ''), deb = h.search(/class="[^"]*\btpl_(?:agenda|evenement)(?![a-z])[^"]*"/i);
  // La fiche elle-même : l'élément du gabarit, sinon la page jusqu'à son pied (les autres sorties proposées autour ne sont pas lues)
  const d0 = deb >= 0 ? h.lastIndexOf('<', deb) : Math.max(h.search(/<h1\b/i), 0), pied = h.slice(d0).search(/<footer\b|id="(?:footer|bandeauBas|pied)/i);
  const corps = deb >= 0 ? contenu(h, d0) : h.slice(d0, pied > 0 ? d0 + pied : undefined), fin = d0 + corps.length;
  // Le titre : un grand titre placé dans la fiche ; sinon celui qui reprend le plus de mots de l'adresse de la fiche ou du titre de la page
  const mots = x => norm(ent(x)).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 2);
  const cible = new Set([...mots(decodeURIComponent((String(lien).split('?')[0].match(/\/\d+-([^/]+?)(?:\.html?)?$/) || [])[1] || '')), ...mots((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '')]);
  const titres = [...h.matchAll(/<(h[12])\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(m => ({ t: ent(m[2]), i: m.index, n: m[1].toLowerCase() })).filter(x => x.t && x.t.length < 200);
  const communs = x => { const w = mots(x.t), n = w.filter(k => cible.has(k)).length; return w.length && n / w.length >= 0.6 ? n : 0; };
  const dans = titres.filter(x => x.i >= d0 && x.i < fin), meilleur = [...titres].sort((x, y) => communs(y) - communs(x))[0];
  const T = dans.find(x => x.n === 'h1') || (meilleur && communs(meilleur) ? meilleur : null) || [...titres].reverse().find(x => x.n === 'h1' && x.i < d0 && d0 - x.i < 3000) || dans[0] || titres[0] || { t: '', i: d0 };
  // Certains gabarits écrivent la date et le lieu dans un bandeau, juste au-dessus : la fiche commence alors à son titre
  const zone = h.slice(T.i < d0 && d0 - T.i < 3000 ? T.i : d0, fin);
  // Les dates : ce que la page AFFICHE (une sortie qui revient en a plusieurs). Les données écrites pour les moteurs de recherche ne
  // viennent qu'après : sur certains sites elles donnent la période de publication, pas le jour de la sortie.
  const p = [], ajoute = x => { if (x && !p.some(y => y.s === x.s && y.e === x.e && y.st === x.st)) p.push(x); };
  // Séances écrites une par une (« Le 05/01/2027 de 17:00 à 19:00 », Lille) : plus précises que la période d'ensemble
  const seances = [...ent(zone.replace(/<br\s*\/?>/gi, ' ; ')).matchAll(/\ble (\d{2})\/(\d{2})\/(20\d{2}) de (\d{1,2})[:h](\d{2}) à (\d{1,2})[:h](\d{2})/gi)].map(m => ({ s: `${m[3]}-${m[2]}-${m[1]}`, e: `${m[3]}-${m[2]}-${m[1]}`, st: `${m[4].padStart(2, '0')}:${m[5]}`, et: `${m[6].padStart(2, '0')}:${m[7]}` })).filter(x => vraie(x.s));
  seances.forEach(ajoute);
  // La liste des séances de la fiche, quand le site la nomme (Balaruc-les-Bains) : elle seule compte, les dates plus bas sont à d'autres sorties
  if (!p.length) for (const b of blocs(zone, /(?:^|\s)calendar-items(?:$|\s)/)) for (const m of b.html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) ajoute(periodeFr(ent(m[1]), repere));
  const nommees = p.length > 0 && !seances.length;
  // Deux dates pour les machines dans le bloc de dates (<time datetime="2026-12-12"> … <time datetime="2027-01-02">, La Teste-de-Buch)
  if (!p.length) for (const b of blocs(h.slice(Math.max(0, Math.min(T.i, d0) - 1500), fin), /(?:^|[\s_-])dates?(?:$|[\s_-])/i)) {
    const t = [...b.html.matchAll(/<time\b[^>]*datetime="(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?([^"]*)/gi)].filter(m => vraie(m[1]));
    // Drupal range parfois le début et la fin dans une seule balise : « 2026-09-17T18:00:00+02:00/2027-03-14T23:59:00+01:00 » (Gentilly)
    const suite = t.length === 1 && t[0][3].match(/\/(\d{4}-\d{2}-\d{2})/); if (suite && vraie(suite[1])) t.push([suite[0], suite[1]]);
    // Un bloc de dates écrit en toutes lettres passe d'abord : les dates pour machines plus bas sont celles d'autres sorties proposées (Cergy)
    if (!t.length && periodeFr(ent(b.html), repere)) break;
    if (t.length === 1 || t.length === 2) { const z = t[t.length - 1]; const ecrit = periodeFr(ent(b.html), repere); if (ecrit && ecrit.st && ecrit.s === t[0][1] && ecrit.e === z[1]) p.push(ecrit); else if (z[1] >= t[0][1]) p.push({ s: t[0][1], e: z[1], st: t[0][2] && t[0][2] !== '00:00' ? t[0][2] : '', et: '' }); break; }
  }
  // L'heure manquante de ce jour-là : écrite à côté pour les machines (« <time datetime="14:00"> - <time datetime="17:00"> », Limoges), ou la
  // fin écrite dans le texte juste après la même heure de début (« 11:00 - 12:00 », Toulouse ; « de 10h à 12h », Épernay)
  if (p.length === 1 && p[0].s === p[0].e && !seances.length) {
    const q = p[0], hm = [...h.slice(Math.max(0, Math.min(T.i, d0) - 1500), fin).matchAll(/<time\b[^>]*datetime="(\d{2}:\d{2})(?::\d{2})?"/gi)].map(m => m[1]);
    if (!q.st && (hm.length === 1 || hm.length === 2) && hm[0] !== '00:00') { q.st = hm[0]; if (hm[1] > hm[0]) q.et = hm[1]; }
    if (q.st && !q.et) {
      const [a, b] = q.st.split(':'), f = [...ent(zone).matchAll(new RegExp(`(?<!\\d)0?${+a} ?(?::|h) ?${b === '00' ? '(?:00)?' : b} ?(?:-|–|à) ?(\\d{1,2}) ?[:h] ?(\\d{2})?`, 'gi'))].map(m => `${m[1].padStart(2, '0')}:${m[2] || '00'}`);
      if (f.length && new Set(f).size === 1 && f[0] > q.st && f[0] < '24:00') q.et = f[0];
    }
  }
  if (!p.length) for (const b of blocs(zone, /(?:^|[\s_-])(?:dates?|periode?s?|horaires?|agendasidebardate)(?:$|[\s_-])|date\b/i)) {
    // « 22 oct. → 31 déc. » : la flèche est un dessin, on la lit « au »
    const bh = b.html.replace(/<[a-z]+\b[^>]*class="[^"]*(?:separator|arrow|fleche)[^"]*"[^>]*>/gi, ' au '), lis = [...bh.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(m => m[1]);
    // « Le 30 septembre 16h00 <br> Le 07 octobre 16h00 » : une séance par ligne (Pont-de-Claix)
    const parLigne = lis.length ? [] : bh.split(/<br\s*\/?>/i).filter(x => ent(x)); if (parLigne.length > 1 && parLigne.every(x => /^le \d/i.test(ent(x)) && periodeFr(ent(x), repere))) lis.push(...parLigne);
    // Deux cases « 27 / nov. » et « 07 / mars » côte à côte, sans mot entre elles (Vannes) : le début et la fin
    const cases = blocs(bh, /^date$/i).map(x => ent(x.html)).filter(x => /^\d{1,2}(?:er)? [^\d]{3,10}$/.test(x));
    if (cases.length === 2) { ajoute(periodeFr(cases.join(' au '), repere)); if (p.length) break; }
    for (const x of lis.length ? lis : [bh]) ajoute(periodeFr(ent(x).replace(/(?: au)+ /g, ' au '), repere));
    if (p.length) break;
  }
  if (p.length === 1 && !p[0].st && p[0].s === p[0].e) { // l'heure est parfois écrite à côté de la date, dans son propre bloc
    const hr = blocs(zone, /horaire|schedule|heure/i).map(b => heuresApres(norm(ent(b.html)))).find(x => x.st);
    if (hr) Object.assign(p[0], hr);
  }
  // « Les autres rendez-vous », ou les séances écrites en liste (« <strong>Vendredi 15 janvier à 20 h</strong> »). L'heure peut suivre quelques
  // mots (« Mardi 12 janvier, atelier collectif de 14 h à 16 h ») : elle n'est prise que si la ligne n'en porte qu'une.
  // Dans la colonne de côté, seuls les jours compris dans la période de la fiche sont ses séances : le tour de garde des pharmacies y est écrit comme des séances (Villefranche-de-Rouergue, 27 déc 2026)
  const cote = zone.search(/<aside\b|(?:id|class)="(?:[^"]* )?(?:sidebar|widget-area)[ "-]/i);
  if (p.length && !nommees) for (const m of zone.matchAll(/<li\b[^>]*>((?:[^<]|<\/?(?:strong|b|em|i|span)\b[^>]*>){6,160})<\/li>/gi)) {
    const tx = ent(m[1]).replace(/\s+/g, ' ').trim(); if (tx.length < 6 || tx.length > 90 || /pharmacie|de garde/i.test(tx)) continue;
    const jours = joursListe(tx, repere); if (jours.length) { jours.forEach(ajoute); continue; }
    const x = periodeFr(tx, repere); if (!x) continue;
    if (cote > 400 && m.index > cote && !(x.s === x.e && p.some(y => y.s <= x.s && y.e >= x.e))) continue;
    if (x.e > x.s && !p.some(y => y.s <= x.e && y.e >= x.s)) continue; // une autre période, sans rapport : fermetures écrites dans la colonne (Villefranche-de-Rouergue)
    if (!x.st && x.s === x.e) {
      const hs = [...norm(tx).matchAll(/\b(?:de |a )?(\d{1,2}) ?h ?(\d{2})?(?: ?(?:a|-) ?(\d{1,2}) ?h ?(\d{2})?)?(?![a-z0-9])/g)].filter(k => +k[1] < 24);
      if (hs.length === 1 && !/dur[ée]e/i.test(tx)) { const h2 = (a, b) => `${a.padStart(2, '0')}:${b || '00'}`; x.st = h2(hs[0][1], hs[0][2]); if (hs[0][3] && h2(hs[0][3], hs[0][4]) > x.st) x.et = h2(hs[0][3], hs[0][4]); }
    }
    ajoute(x);
  }
  if (p.length) for (const m of zone.matchAll(/<p\b[^>]*>([\s\S]{10,240}?)<\/p>/gi)) if (!(cote > 400 && m.index > cote)) joursListe(ent(m[1]), repere).forEach(ajoute); // la même suite de jours, dans un paragraphe
  // Un jour déjà donné avec son heure n'est pas redit sans heure
  for (let i = p.length - 1; i >= 0; i--) if (!p[i].st && p[i].s === p[i].e && p.some(y => y !== p[i] && y.st && y.s === p[i].s)) p.splice(i, 1);
  // Une période et « tous les dimanches de 9h45 à 12h » : un jour par semaine, pas tous les jours. Avec une exception écrite (« sauf
  // pendant les vacances »), rien n'est deviné : seul le premier jour est gardé.
  // Une exposition reste ouverte tous les jours : ses visites et ateliers datés ne la remplacent pas (Lyon, Vannes)
  const expo = /\bexpos?(?:itions?)?\b/.test(norm(`${lien} ${T.t} ${ent(zone).slice(0, 2500)}`));
  if (!expo && p.length === 1 && p[0].e > p[0].s) {
    const hebdo = [...zone.matchAll(/<(li|p)\b[^>]*>([\s\S]{6,400}?)<\/\1>/gi)].map(m => norm(ent(m[2])).replace(/\s+/g, ' ')).map(x => x.match(/\b(?:tous les|chaque) (lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?\b(?! ?(?:et|,|au|\/))(.{0,120})/)).filter(Boolean);
    if (hebdo.length && new Set(hebdo.map(x => x[1])).size === 1) { // écrit une fois ou redit, mais un seul jour de la semaine
      const q = p[0], [, j] = hebdo[0], suite = hebdo.map(x => x[2]).join(' ; '), n = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'].indexOf(j), h1 = heuresApres(suite), hh = h1.st ? h1 : { st: q.st, et: q.et }, jours = [];
      for (let d = Date.parse(`${q.s}T12:00:00Z`); d <= Date.parse(`${q.e}T12:00:00Z`) && jours.length < 60; d += 86400000) if (new Date(d).getUTCDay() === n) jours.push(new Date(d).toISOString().slice(0, 10));
      const garde = /\b(?:sauf|hors)\b/.test(suite) ? jours.slice(0, 1) : jours;
      if (garde.length) p.splice(0, 1, ...garde.map(d => ({ s: d, e: d, ...hh })));
    }
  }
  // Deux périodes l'une dans l'autre : la plus longue reste ; à dates égales, celle qui donne l'heure
  for (let i = p.length - 1; i >= 0; i--) if (!p[i].st && p[i].e > p[i].s && p.some((y, n) => n !== i && y.s <= p[i].s && y.e >= p[i].e && (y.st || y.s < p[i].s || y.e > p[i].e))) p.splice(i, 1);
  // Une période et des jours dedans : si les jours vont de son début à sa fin, ce sont les séances et la période s'efface ; sinon les
  // jours sans heure n'ajoutent rien à la période
  // La période porte l'heure et ses jours sont écrits un par un, jusqu'au dernier (Cergy, atelier d'écriture) : une séance par jour écrit
  if (!expo) for (const q of p.filter(x => x.st && x.e > x.s)) {
    const j = p.filter(x => x.s === x.e && !x.st && x.s >= q.s && x.e <= q.e);
    if (j.length > 2 && j.some(x => x.s === q.e)) { for (const x of j) { x.st = q.st; x.et = q.et; } p.splice(p.indexOf(q), 1); }
  }
  for (const q of p.filter(x => !x.st && x.e > x.s)) {
    const j = p.filter(x => x.s === x.e && x.s >= q.s && x.e <= q.e); if (!j.length) continue;
    const st = j.filter(x => x.st); // au moins deux séances avec leur heure, dont celle du premier jour : ce sont les vraies dates
    if (expo) { for (const x of j) if (!x.st) p.splice(p.indexOf(x), 1); continue; }
    if ((st.length > 1 && st.some(x => x.s === q.s)) || (j.some(x => x.s === q.s) && j.some(x => x.s === q.e))) p.splice(p.indexOf(q), 1); else for (const x of j) if (!x.st) p.splice(p.indexOf(x), 1);
  }
  const isoJ = v => (String(v || '').match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/) || []);
  if (!p.length) {
    const a = isoJ((zone.match(/class="[^"]*\bdtstart\b[^"]*"[^>]*>\s*([^<]+)</i) || [])[1]), b = isoJ((zone.match(/class="[^"]*\bdtend\b[^"]*"[^>]*>\s*([^<]+)</i) || [])[1]);
    if (a[1] && vraie(a[1])) p.push({ s: a[1], e: b[1] >= a[1] ? b[1] : a[1], st: a[2] && a[2] !== '00:00' ? a[2] : '', et: b[2] && b[2] > (a[2] || '') ? b[2] : '' });
  }
  let ld = null;
  for (const m of h.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { const j = JSON.parse(m[1]); ld = [].concat(j['@graph'] || j).find(x => x && /Event$/.test([].concat(x['@type'] || '').join(' '))) || ld; } catch { /* données illisibles */ }
  }
  if (!p.length && ld) {
    const a = isoJ(ld.startDate), b = isoJ(ld.endDate);
    if (a[1] && vraie(a[1])) { const e = b[1] >= a[1] ? b[1] : a[1], st = a[2] && a[2] !== '00:00' ? a[2] : ''; p.push({ s: a[1], e, st, et: st && b[2] && b[2] !== '23:59' && (e > a[1] || b[2] > st) ? b[2] : '' }); }
  }
  // Le lieu : le premier bloc « lieu » ou « adresse » de la fiche ; sinon ce qui suit l'intertitre « Adresse » ou « Lieu » ; sinon le
  // lien vers un plan (« …/maps/place/4 rue du Bivet, 38070 Saint-Quentin-Fallavier »)
  let ou = { lieu: '', adresse: '', cp: '', commune: '' };
  const bl = blocs(zone, /lieu|adresse|localisation|location|address/i).map(b => lignesDe(b.html)).find(l => l.length && l.join(' ').length < 300);
  const inter = zone.match(/<h\d[^>]*>\s*(?:Adresse|Lieu)\s*:?\s*<\/h\d>\s*<(p|div|address)\b[^>]*>([\s\S]*?)<\/\1>/i);
  const plan = zone.match(/href="https?:\/\/(?:www\.)?google\.[a-z.]+\/maps\/place\/([^"/@]+)/i);
  const ligne = zone.match(/<(?:li|p)\b[^>]*>\s*(?:<(?:strong|b)>)?\s*(?:Adresse|Lieu)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*([^<]{5,160})</i);
  if (bl) ou = lieuLibre(bl); else if (inter) ou = lieuLibre(lignesDe(inter[2])); else if (ligne) ou = lieuLibre([ent(ligne[1])]);
  else if (plan) { try { ou = lieuLibre([decodeURIComponent(plan[1].replace(/\+/g, ' ')).replace(/,/g, ' ').replace(/\s+/g, ' ').trim()]); } catch { /* lien illisible */ } }
  if (ld && ld.location && !ou.lieu && !ou.adresse) {
    const L = [].concat(ld.location)[0] || {}, A = typeof L.address === 'object' && L.address ? L.address : {};
    ou = { lieu: '', adresse: ent(A.streetAddress || (typeof L.address === 'string' ? L.address : '')).slice(0, 80), cp: (String(A.postalCode || '').match(/\d{5}/) || [''])[0], commune: ent(A.addressLocality).slice(0, 60) };
  }
  // Le point sur la carte, quand la fiche le donne (lien d'itinéraire, carte de la page)
  const pt = zone.match(/(?:destination=|daddr=|[?&]q=|\/@|addMarker\(\s*|data-lat(?:itude)?="|LatLng\(\s*)(-?\d{1,2}\.\d{3,})(?:"?\s*,\s*|"\s+data-l(?:ng|on)(?:gitude)?=")(-?\d{1,3}\.\d{3,})/i);
  const cat = blocs(zone, /thematique|categorie|\btheme\b|o-tag\b/i).map(b => ent(b.html).replace(/^(?:th[ée]matique|cat[ée]gorie)s? ?: ?/i, '')).find(x => x && x.length < 50 && !/^agenda$/i.test(x));
  // Le genre écrit juste au-dessus du titre (« <span class="event-tag">Expositions</span> », Vannes)
  const dessus = cat ? '' : ent((h.slice(Math.max(0, T.i - 400), T.i).match(/class="event-tag"[^>]*>([^<]{3,40})</) || [])[1] || '');
  return { titre: T.t, cats: cat || dessus ? [cat || dessus] : [], p: p.sort((x, y) => x.s.localeCompare(y.s) || x.st.localeCompare(y.st)), ...ou, ...(pt && +pt[1] > 40 && +pt[1] < 52 && Math.abs(+pt[2]) < 10 ? { lat: +pt[1], lon: +pt[2] } : {}) };
}

// Fiche d'un agenda lu par sa famille de liens (champ « liens ») : la même lecture, avec trois secours, parce que ces sites n'ont pas
// de gabarit connu. TITRE : celui qui reprend l'adresse de la fiche, sinon le titre donné aux réseaux (og:title). LIEU : les intitulés
// de rubrique (« Localisation : », « Coordonnées »…) n'en sont pas. DATE : sans bloc « date », la première date écrite sous le titre,
// sauf une date de publication.
const INTITULE = /^(?:location_on|filtrer .*|localisation|localiser|coordonn[ée]es|[çc]a se passe ici|infos?(?:rmations?)?(?: pratiques)?|contacts?|horaires?|dates?|tarifs?|public|lieux?|adresse|o[uù] ?\??|plan|carte|itin[ée]raire|voir (?:le|la|sur).*|partager.*|quel service est concern[ée] ?\??|[âa]ge ?:.*)\s*:?$/i;
export function texteFiche(html, titre) {
  const h = String(html).replace(/<(script|style|svg|noscript|nav|header|form)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, ' '), l = lignesDe(h.replace(/<\/(?:span|time|strong|section|ul)>/gi, ' $&'));
  const t = norm(titre || ''), i = t ? l.findIndex((x, n) => n > 0 && norm(x).startsWith(t.slice(0, 40))) : -1, pied = l.findIndex((x, n) => n > Math.max(i, 0) && /^(?:[àa] lire aussi|voir aussi|autres? (?:[ée]v[ée]nements?|dates?)|vous aimerez|[ée]v[ée]nements? (?:similaires|suivants?)|retour)/i.test(x));
  return l.slice(Math.max(i - 6, 0), Math.max(i, 0) + 40 < pied || pied < 0 ? Math.max(i, 0) + 40 : pied).join(' ').replace(/\s+/g, ' ');
}
// Fiches « SIT » : la base du tourisme affichée par le site d'une ville (Les Sables-d'Olonne). La page porte aussi les données
// de plusieurs AUTRES sorties (suggestions) : on ne lit que le bloc « Dates (Horaires) » de la fiche, et pour le lieu la seule donnée
// qui porte le même nom que le titre. Rien n'est deviné : sans date lue dans ce bloc ou dans l'en-tête, la fiche n'a pas de date.
export function lireFicheSit(html) {
  const h = String(html), titre = ent((h.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '').replace(/\s+/g, ' ').trim();
  const i = h.search(/<div id="horaires" class="bloc-sit/i), bloc = i < 0 ? '' : h.slice(i).split(/<h2 class="sit-title"|<div id="(?:carte|tarifs|galerie|video|contact)"/i)[0];
  const heures = x => [...String(x).matchAll(/\b(\d{1,2}) ?[:h] ?(\d{2})?/g)].map(m => `${m[1].padStart(2, '0')}:${m[2] || '00'}`);
  const p = [], vus = new Set(), pose = (s, e, v) => { const [st = '', et = ''] = heures(v), k = `${s} ${e} ${st} ${et}`; if (!vus.has(k)) { vus.add(k); p.push({ s, e, st, et }); } };
  // 1. Une ligne par jour : « dimanche 27 décembre 2026 » puis « de 10:00 à 12:00 »
  for (const m of bloc.matchAll(/<strong>\s*(?:[a-zéû]+ )?(\d{1,2})(?:er)? ([a-zéûô]+) (\d{4})\s*<\/strong>\s*<\/span>\s*<span class="item-row__value">([^<]*)/gi)) {
    const mo = MOIS[norm(m[2])]; if (!mo) continue;
    const j = `${m[3]}-${String(mo).padStart(2, '0')}-${m[1].padStart(2, '0')}`; pose(j, j, ent(m[4]));
  }
  // 2. Des périodes (« Du 28/12/26 au 30/12/26 ») et, pour chacune, les heures par jour de la semaine
  if (!p.length) {
    const SEM = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], iso = (j, m, a) => `${a.length === 2 ? '20' + a : a}-${m}-${j}`;
    for (const m of bloc.matchAll(/data-index="(\d+)">\s*<div class="horaires">\s*(?:Du|Le) (\d{2})\/(\d{2})\/(\d{2,4})(?: au (\d{2})\/(\d{2})\/(\d{2,4}))?/gi)) {
      const s = iso(m[2], m[3], m[4]), e = m[5] ? iso(m[5], m[6], m[7]) : s;
      const elm = (bloc.match(new RegExp(`<div class="elm[^"]*" data-index="${m[1]}">([\\s\\S]*?)(?=<div class="elm|$)`, 'i')) || [])[1] || '';
      const rangs = [...elm.matchAll(/<strong>\s*([a-zéû]+)\s*:?\s*<\/strong>\s*<\/span>\s*<span class="item-row__value">([^<]*)/gi)].map(r => [SEM.indexOf(norm(r[1])), ent(r[2])]).filter(r => r[0] >= 0);
      if (!rangs.length) { pose(s, e, ''); continue; }
      for (let d = new Date(s + 'T12:00:00Z'), n = 0; d.toISOString().slice(0, 10) <= e && n < 62; d.setUTCDate(d.getUTCDate() + 1), n++) {
        const j = d.toISOString().slice(0, 10); for (const [w, v] of rangs) if (w === d.getUTCDay()) pose(j, j, v);
      }
    }
  }
  // 3. Sinon la date de l'en-tête, sans heure
  if (!p.length) {
    const t = h.match(/<time class="dtstart" datetime="(\d{4}-\d{2}-\d{2})"/i), f = h.match(/<time class="dtend" datetime="(\d{4}-\d{2}-\d{2})"/i);
    if (t) pose(t[1], f ? f[1] : t[1], '');
  }
  const ou = {};
  for (const m of h.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let d; try { d = JSON.parse(m[1]); } catch { continue; }
    for (const x of [].concat(d)) {
      if (!x || x['@type'] !== 'Event' || norm(ent(x.name || '')) !== norm(titre) || ou.fait) continue;
      const l = x.location || {}, a = l.address || {}, cp = String(a.postalCode || '');
      ou.adresse = ent(String(a.streetAddress || '')).replace(new RegExp(`\\s*${cp}\\s.*$`), '').trim().slice(0, 80); ou.cp = cp; ou.fait = 1;
      const la = +(l.geo || {}).latitude, lo = +(l.geo || {}).longitude; if (la > 40 && la < 52 && Math.abs(lo) < 10) { ou.lat = la; ou.lon = lo; }
    }
  }
  delete ou.fait;
  return { titre, cats: [], p: p.sort((x, y) => x.s.localeCompare(y.s) || x.st.localeCompare(y.st)), lieu: '', adresse: '', cp: '', commune: '', ...ou };
}
// Le jour sans son heure, et le texte qui redit ce jour avec l'heure (« se tiendra le lundi 21 décembre à 18h30 », Peypin ; « 09 Jan 2027 /
// 10h30 - 12h00 », Aucamville) : l'heure est ajoutée si le texte n'en donne qu'une pour ce jour.
function heureDuTexte(x, h, titre) {
  if (x.s !== x.e || x.st) return;
  const [, mm, jj] = x.s.split('-'), mois = Object.keys(MOIS).find(k => MOIS[k] === +mm), n = norm(texteFiche(h, titre)).replace(/[\s\u00a0]+/g, ' '), hs = [];
  for (const m of n.matchAll(new RegExp(`\\b0?${+jj}(?:er)? ${mois.slice(0, 3)}[a-z]*\\.?(?: \\d{4})?(?: ?[/,-] ?(?=\\d{1,2} ?h)|([^.\\d]{0,30}?)\\b(?=(?:a|de|des|a partir de) \\d))(.{0,45})`, 'g'))) {
    if (/(?:jusqu|avant|inscri|reserv|limite|publi)[^.]{0,40}$/.test(n.slice(Math.max(0, m.index - 60), m.index)) || /(?:jusqu|inscri|ferm)/.test(m[1] || '')) continue;
    const y = heuresApres(m[2]); if (y.st) hs.push(y);
  }
  if (hs.length && new Set(hs.map(y => y.st)).size === 1) Object.assign(x, hs.find(y => y.et) || hs[0]);
}
function dateDuTexte(h, titre, repere) {
  const t = texteFiche(h, titre), n = norm(t).replace(/[\s ]+/g, ' '), re = new RegExp(`(?:\\b(?:du|le|les) )?(?:${JSEM} )?\\b\\d{1,2}(?:er)?(?: (?:au|-|–) (?:${JSEM} )?\\d{1,2}(?:er)?)? ?(?:/ ?\\d{1,2} ?/ ?\\d{4}|(?:${Object.keys(MOIS).join('|')}|janv|fevr|avr|juil|sept|oct|nov|dec)\\b)`, 'g');
  for (const m of n.matchAll(re)) {
    if (/(?:publi|mis[e]? a jour|modifi|poste|mise en ligne)[^.\d]{0,25}$/.test(n.slice(0, m.index))) continue;
    const x = periodeFr(n.slice(m.index, m.index + 160), repere);
    if (x) return x;
  }
  return null;
}
// La date écrite sur la carte d'une sortie, dans la page de liste : le plus grand bloc qui ne contient que son lien. « pos » = place du
// lien dans la page, « autres » = places des liens vers les autres sorties.
// Le nom d'une sortie écrit sur sa carte : son titre, sinon le texte du lien
export function titreDeCarte(carte) {
  const net = x => ent(x).replace(/, s.ouvre dans une.*$/i, '').replace(/^[>\s]+/, '').replace(/^[\s"«“]+(?=[^"»”]*$)/, '').trim(), l = [...carte.matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi), ...blocs(carte, /titre|title|(?:event|item)[_-]?name/i).map(b => ['', b.html]), ...carte.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map(m => net(m[1]));
  return l.find(x => x.length > 3 && x.length < 160 && /[a-z]{3}/i.test(norm(x)) && !TITRE_VIDE.test(norm(x)) && !periodeFr(x, '2026-01-01')) || '';
}
// Un titre qui ne dit rien : le nom de la page ou du site à la place de celui de la sortie (« Accueil » à Montesson, « Détail agenda » à Bois-d'Arcy)
export const TITRE_VIDE = /^(?:accueil|(?:page )?details?(?: d.?(?:e |u |une? )?.*| agenda| evenement)?|agenda[^:]{0,45}|toute? l.agenda|(?:les |nos )?(?:prochains? )?evenements?(?: a venir)?|contact.*|newsletter|infos? pratiques?|(?:site (?:officiel )?(?:de |du )?.*)?(?:la )?(?:ville|mairie|commune) d(?:e|u|es|.).{0,40}|actualites?|evenements?|en savoir plus.*|lire (?:la suite|plus).*|voir (?:plus|le detail|l.evenement).*|decouvrir|plus d.infos?.*|any html content|[^\p{L}\d]*)$/u;
export function carteDe(h, pos, autres) {
  let carte = '';
  const deb = Math.max(0, pos - 6000);
  for (const m of [...h.slice(deb, pos + 1).matchAll(/<(?:div|li|article|section|tr|a|td)\b[^>]*>/gi)].reverse()) {
    const i = deb + m.index, c = contenu(h, i), fin = i + m[0].length + c.length;
    if (fin < pos) continue; // déjà refermé avant le lien
    if (autres.some(x => x >= i && x < fin) || c.length > 9000) break;
    carte = c;
  }
  return carte;
}
export function dateDeCarte(h, pos, autres, repere) {
  const carte = carteDe(h, pos, autres);
  return carte ? dateDuBloc(carte, repere) : null;
}
function dateDuBloc(carte0, repere) {
  // Année en deux chiffres (« Du 13/12/26 au 15/01/27 »)
  const carte = carte0.replace(/(\d{2})(?:\s|<\/?(?:span|b|strong)\b[^>]*>)*\/(\d{2})\/(2\d|20\d\d)(?!\d)/g, (_, a, b, c) => `${a}/${b}/${c.length === 2 ? '20' : ''}${c}`);
  for (const b of blocs(carte, /(?:^|[\s_-])(?:dates?|jour|when)(?:$|[\s_-])|date\b/i)) { const x = periodeFr(ent(b.html), repere); if (x) return x; }
  return dateDuTexte(`<h1>-</h1>${carte}`, '-', repere);
}
// Agenda sans page par sortie : tout est écrit sur la page de liste, un bloc par sortie, tous bâtis pareil. On cherche le bloc qui revient au moins trois fois avec, chaque
// fois, un titre et une date ; le plus petit qui réponde. Rend [{ titre, p, lieu }]. Ce qui n'est pas écrit dans le bloc reste vide.
export function lireBlocs(html, repere = '') {
  const h = String(html).replace(/<!--[\s\S]*?-->|<(script|style|svg|nav|footer|noscript|form|select|head)\b[\s\S]*?<\/\1>/gi, ' '), g = {};
  for (const m of h.matchAll(/<(article|li|div|section|tr|a|p)\b([^>]*)>/gi)) {
    const cl = ((m[2].match(/\bclass="([^"]*)"/) || [])[1] || '').split(/\s+/).filter(x => !/\d/.test(x)).sort().join(' '); if (!cl && !/^(?:li|article|tr)$/i.test(m[1])) continue;
    (g[`${m[1].toLowerCase()}.${cl}`] ||= []).push(m.index);
  }
  let mieux = null;
  for (const [k, l] of Object.entries(g)) {
    if (l.length < 3 || l.length > 250) continue;
    const lus = [];
    for (const i of l) {
      const c = contenu(h, i); if (c.length < 30 || c.length > 15000) continue;
      const titre = titreDeBloc(c), d = titre && dateDuBloc(c, repere);
      if (d) lus.push({ titre, p: [d], lieu: lieuDeBloc(c), n: c.length });
    }
    const noms = new Set(lus.map(x => norm(x.titre))).size;
    if (noms < 3 || lus.length < l.length * 0.6) continue;
    const taille = lus.reduce((a, x) => a + x.n, 0) / lus.length;
    if (!mieux || noms > mieux.noms || (noms === mieux.noms && taille > mieux.taille)) mieux = { k, noms, taille, lus };
  }
  return mieux ? { bloc: mieux.k, sorties: mieux.lus.map(({ n, ...x }) => x) } : { bloc: '', sorties: [] };
}
const titreDeBloc = c => titreDeCarte(c) || [...c.matchAll(/<(?:strong|b)\b[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi)].map(m => ent(m[1]).trim()).find(x => x.length > 5 && x.length < 140 && !TITRE_VIDE.test(norm(x)) && !periodeFr(x, '2026-01-01') && !/^(?:dates?|lieux?|horaires?|contacts?|entree|tarifs?|du|au)\b/.test(norm(x))) || '';
function lieuDeBloc(c) {
  const b = blocs(c, /(?:^|[\s_-])(?:lieux?|place|location|endroit|venue)(?:$|[\s_-])/i).map(x => ent(x.html).replace(/^lieux? ?:? ?/i, '').trim()).find(x => x.length > 2 && x.length < 90);
  return (b && !/^(?:location_on|place)$/.test(b) && b) || ((lignesDe(c).find(x => /^lieux? ?: ?\S/i.test(x)) || '').replace(/^lieux? ?: ?/i, '').slice(0, 80));
}
export async function lirePageUnique(m, from, to, lirePage = page) {
  const h = await (m.rendu ? pageRendue(m.agenda) : lirePage(m.agenda)), { sorties } = lireBlocs(h, from), events = [], ecartes = {}, vus = new Set();
  const passees = sorties.filter(x => x.p[0].e < from).length > sorties.length / 2; // surtout du passé : une page d'actualités, où la date du jour est celle de l'article
  for (const x of sorties) {
    if (passees && x.p[0].s === from && !x.p[0].st) continue;
    const num = `${norm(x.titre).replace(/[^a-z0-9]+/g, '-').slice(0, 50)}-${x.p[0].s.slice(5)}`; if (vus.has(num)) continue; vus.add(num);
    const r = enSortieFiche(m, { num, titre: x.titre, lien: m.agenda, ps: x.p, cp: '' }, { p: x.p, cats: [], lieu: x.lieu, adresse: '', cp: '', commune: '', d: '' }, from, to, 'b');
    if (r.ev) events.push(r.ev); else ecartes[r.motif] = (ecartes[r.motif] || 0) + 1;
  }
  const c = {}; for (const e of events) c[e.p[0].s] = (c[e.p[0].s] || 0) + 1;
  if (events.length >= 4 && Object.values(c).some(n => n > events.length * 0.6)) return { events: [], ecartes: { 'même jour partout': events.length } };
  return { events, ecartes };
}
// Modèle commun à plus de 70 communes (La Mure, Ardentes, Les Rousses…, adresses « /agenda/947824 ») : un encadré « Informations pratiques » avec, chacun sous
// son mot, LIEU, DATE (ou DATES, TOUTES LES DATES) et HORAIRES. Ces mots décident ; une autre date du texte (« réservation avant le 20 janvier ») n'est jamais prise.
const RUBRIQUES = /^(?:LIEU|DATES?|TOUTES LES DATES|HORAIRES|TARIFS?|ORGANISÉ PAR)$/;
export function infosPratiques(html, repere = '') {
  const h = String(html), i = h.search(/>Informations pratiques<\/p>/); if (i < 0 || !/MuiTypography/.test(h)) return null;
  const mots = h.slice(i + 1, i + 30000).split(/<[^>]+>/).map(x => ent(x).trim()).filter(Boolean).slice(1), sous = re => { const k = mots.findIndex(x => re.test(x)); if (k < 0) return []; const out = []; for (const x of mots.slice(k + 1)) { if (RUBRIQUES.test(x)) break; out.push(x); } return out; };
  const dates = []; for (const x of sous(/^(?:DATES?|TOUTES LES DATES)$/)) { const d = /^(?:le|du) /i.test(x) && x.length < 70 && periodeFr(x, repere); if (!d) break; dates.push({ s: d.s, e: d.e, st: '', et: '' }); }
  if (!dates.length) return null;
  // Une heure seule (« 19h30 », « De 10h00 à 16h00 », « 13h20 - 16h30 ») ; deux séances ou des jours différents ne sont pas devinés. La dernière rubrique touche le texte : seule sa première ligne compte.
  const deuxPoints = x => x && hhmm(x[0], x[1]), H = '(\\d{1,2}) ?(?:h|:) ?(\\d{2})?', hor = sous(/^HORAIRES$/), m = norm(hor[0] || '').match(new RegExp(`^(?:de |a |des )?${H}(?: ?(?:-|a|/|jusqu.a) ?${H})?\\.?$`));
  if (m && !/^(?:le \d|du \d|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|\d{1,2} ?h|de \d|à \d)/i.test(hor[1] || '')) { const st = deuxPoints([m[1], m[2]]), et = m[3] ? deuxPoints([m[3], m[4]]) : ''; for (const d of dates) { d.st = st; d.et = et > st ? et : ''; } }
  return { p: dates, lieu: (sous(/^LIEU$/)[0] || '').slice(0, 160) };
}
export function lireFicheFamille(html, lien = '', repere = '', carte = null) {
  // Séances écrites une à une dans la donnée de la page (« eventSchedule », Saucats) : la page n'affiche que les prochaines sorties, avec d'autres dates
  if (/"eventSchedule":\[/.test(String(html))) {
    const p = [...String(html).matchAll(/"@type":"Schedule"[^{}]*?"startDate":"(\d{4}-\d{2}-\d{2})","endDate":"(\d{4}-\d{2}-\d{2})","repeatCount":1,"startTime":"(\d{2}:\d{2})[^"]*","endTime":"(\d{2}:\d{2})/g)].filter(x => x[1] <= x[2] && (!repere || x[2] >= repere)).map(([, a, b, st, et]) => ({ s: a, e: b, st: st === '00:00' ? '' : st, et: st !== '00:00' && et > st && et < '23:58' ? et : '' }));
    const f = lireFicheLibre(html, lien, repere); f.p = p.slice(0, 20); delete f.pres; return f;
  }
  const infos = infosPratiques(html, repere);
  if (infos) {
    const f = lireFicheLibre(html, lien, repere), t = norm(infos.lieu), [, cp = '', ville = ''] = infos.lieu.match(/\b(\d{5}),? +([^,\d]+)$/) || [];
    f.p = infos.p; f.lieu = ''; f.adresse = ''; delete f.pres;
    if (t && t !== norm(f.titre) && !RUBRIQUES.test(infos.lieu)) { if (/^\d/.test(t) || cp) f.adresse = infos.lieu; else f.lieu = infos.lieu; }
    if (cp) { f.cp = cp; f.commune = ville.trim(); f.ou = 1; }
    return f;
  }
  if (/class="daysD"/.test(String(html)) && /class="showtheme"/.test(String(html))) return lireFicheScenes(String(html), repere);
  if (/class="bloc-sit\b/.test(String(html)) && /class="sit-title"/.test(String(html))) return lireFicheSit(html);
  // Drupal écrit « T12:00:00Z » quand le champ ne contient qu'un jour (théâtre de Caen) : ce midi n'est pas une heure de sortie.
  // Le nom de la mairie, en grand titre dans le bloc de contact (« nom-ville », Saffré, Quiberon), n'est pas celui de la sortie.
  const h = String(html).replace(/(datetime="\d{4}-\d{2}-\d{2})T12:00:00Z"/g, '$1"').replace(/<h1 class="nom-ville"[^>]*>[\s\S]*?<\/h1>/gi, ' ')
    // Les autres sorties proposées en colonne, chacune avec sa date (« <li><a>Atelier tricot</a><span class="post-date">21 Janvier 2027</span> », Cogolin)
    .replace(/<li\b[^>]*>(?:(?!<\/li>)[\s\S])*?<a\b[^>]*>[^<]*<\/a>\s*<span class="post-date">[^<]*<\/span>[\s\S]*?<\/li>/gi, ' '), f = lireFicheLibre(h, lien, repere);
  // La date collée devant le titre : « <span>09.01.2027 - </span>Boîte de Jazz » (Cogolin)
  const devant = h.match(/<span>\s*(\d{2})\.(\d{2})\.(20\d{2})\s*(?:-\s*(\d{2})\.(\d{2})\.(20\d{2})\s*)?-\s*<\/span>\s*([^<\s][^<]*)/);
  if (devant) {
    const [, a, b, c, d, e, g, t] = devant, j = `${c}-${b}-${a}`, x = d ? `${g}-${e}-${d}` : j;
    if (vraie(j) && vraie(x) && x >= j) { f.p = [{ s: j, e: x, st: '', et: '' }]; f.titre = ent(t) || f.titre; }
  }
  // JetEngine (Maraussan) : « Du jeudi 31 décembre 2026 », « Au … », « De : 20h00 » et « Lieu : … » dans des champs séparés ; la colonne des prochaines sorties a les mêmes champs, sans ces mots
  const jet = [...h.matchAll(/jet-listing-dynamic-field__content"\s*>([^<]*)</g)].map(m => ent(m[1]).trim()), du = jet.find(x => /^du .*\b20\d{2}$/i.test(x));
  if (du) {
    const au = jet.find(x => /^au .*\b20\d{2}$/i.test(x)), a = periodeFr(du.slice(3), repere), b = au && periodeFr(au.slice(3), repere);
    const hd = (jet.find(x => /^de : \d{1,2} ?h/i.test(x)) || '').match(/(\d{1,2}) ?h ?(\d{2})?/), ou = jet.find(x => /^lieu : ./i.test(x));
    if (a) { f.p = [{ s: a.s, e: b && b.s >= a.s ? b.s : a.s, st: hd ? `${hd[1].padStart(2, '0')}:${hd[2] || '00'}` : '', et: '' }]; if (ou && !f.lieu) f.lieu = ou.slice(7).trim(); }
  }
  // Une séance numérotée (« Bébé-lecteurs #9 », Fouesnant) a sa date dans son bloc de dates ; les autres séances citées plus bas ont leur propre fiche
  if (/#\s?\d+\s*$/.test(f.titre) && f.p.length > 1) {
    const b = blocs(h, /^dates?$/i)[0], j = b && periodeFr(ent(b.html), repere);
    if (j && j.s === j.e) { const i = h.indexOf(b.html) + b.html.length, k = heuresApres(norm(ent(h.slice(i, i + 200)))); f.p = [{ ...j, ...(j.st ? {} : { st: k.st || '', et: k.et || '' }) }]; }
  }
  // Events Manager (Le Rize, Villeurbanne) : la page contient aussi tout le calendrier du mois ; la donnée qui porte l'adresse de la fiche est la sienne
  if (/class="[^"]*\bem-event\b/.test(h)) {
    const i = h.indexOf(`"@id":"${String(lien).split('?')[0]}#event"`), bout = i < 0 ? '' : h.slice(i, i + 6000);
    const [d, fin] = ['startDate', 'endDate'].map(k => (bout.match(new RegExp(`"${k}":"(\\d{4}-\\d{2}-\\d{2})(?:T(\\d{2}:\\d{2}))?`)) || []).slice(1));
    // Début et fin à la même minute : le logiciel n'a pas reçu d'heure (expositions « 9 h à 9 h »)
    if (d && d[0] && vraie(d[0])) { const e = fin && fin[0] >= d[0] ? fin[0] : d[0], h0 = d[1] && d[1] !== '00:00' && !(fin && fin[0] === d[0] && fin[1] === d[1]) ? d[1] : ''; f.p = [{ s: d[0], e, st: h0, et: h0 && fin && e === d[0] && fin[1] > h0 ? fin[1] : '' }]; }
  }
  const mots = x => norm(ent(x)).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 2), adr = new Set(mots(decodeURIComponent(String(lien).split('?')[0].replace(/\/$/, '').split('/').pop())));
  const part = x => { const w = mots(x); return w.length ? w.filter(k => adr.has(k)).length / w.length : 0; };
  if (part(f.titre) < 0.5 || /^(?:mairie|ville|commune) d/i.test(f.titre) || /\{ ?\{/.test(f.titre)) {
    const og = ent((h.match(/<meta[^>]+property=["']og:title["'][^>]*content="([^"]*)"/i) || h.match(/<meta[^>]+content="([^"]*)"[^>]*property=["']og:title["']/i) || h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').split(/\s+[|–•-]\s+/)[0].trim();
    const best = [...[...h.matchAll(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi)].map(m => ent(m[1])), og].filter(x => x && x.length < 200 && !/\{ ?\{/.test(x)).sort((a, b) => part(b) - part(a))[0];
    if (best && part(best) > part(f.titre)) f.titre = best;
  }
  // Le nom du site à la place du titre (« metz.fr », adresses « fiche-42003.php ») : le nom donné à la sortie, sinon le premier grand titre
  const site = x => /^\W*(?:www\.)?[\w-]+\.(?:fr|com|org|net|eu|bzh|alsace|corsica|re)\W*$/i.test(x || '');
  if (site(f.titre)) {
    let nom = ''; const lu = h.match(/"@type"\s*:\s*"(?:\w*Event|Festival)"[^{}]*?"name"\s*:\s*("(?:[^"\\]|\\.)*")/);
    try { nom = lu ? ent(JSON.parse(lu[1])) : ''; } catch { /* nom illisible */ }
    f.titre = nom || [...h.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(m => ent(m[1])).find(x => x && !site(x)) || '';
  }
  // « de 1 h à 23 h 55 » : toute la journée, écrit par un logiciel ; aucune heure à annoncer
  for (const x of f.p) if (x.st && x.st <= '01:00' && x.et >= '23:50') { x.st = ''; x.et = ''; }
  for (const x of f.p) if (x.st >= '23:58') { x.st = ''; x.et = ''; } // minuit moins une : « jusqu'au bout de la journée », pas une heure de début
  for (const k of ['lieu', 'adresse', 'commune']) { f[k] = ent(f[k] || ''); if (INTITULE.test(f[k]) || /^<|^https?:/.test(f[k])) f[k] = ''; }
  // Angers : la date est dans le titre de la page (« Elodie Verdier : Origine - 23.06.2026 jusqu'au 03.01.2027 : Angers.fr »)
  const enTete = ent((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').match(/ - (\d{2})\.(\d{2})\.(20\d{2})(?: jusqu.au (\d{2})\.(\d{2})\.(20\d{2}))? : /);
  if (!f.p.length && enTete) { const [, a, b, c, d, e, g] = enTete, s = `${c}-${b}-${a}`, x = d ? `${g}-${e}-${d}` : s; if (vraie(s) && vraie(x) && x >= s) f.p = [{ s, e: x, st: '', et: '' }]; }
  const ecrite = dateDuTexte(h, f.titre, repere);
  if (!f.p.length) { if (ecrite) f.p = [ecrite]; }
  // La première date écrite sous le titre, gardée à part : elle sert si celle de la fiche se révèle être une date du site (datesRepetees)
  else if (ecrite && !f.p.some(x => x.s === ecrite.s && x.e === ecrite.e)) f.pres = ecrite;
  if (f.p.length === 1) heureDuTexte(f.p[0], h, f.titre);
  // L'heure écrite juste après le jour pour machines (« <time datetime="2027-01-12">mar 12/01/2027</time> - 20h00 », théâtre de Caen)
  if (f.p.length === 1 && f.p[0].s === f.p[0].e && !f.p[0].st) {
    const m = h.match(new RegExp(`datetime="${f.p[0].s}"[^>]*>[^<]*</time>((?:\\s|<[^>]*>|[-–|,à])*)(\\d{1,2} ?h ?(?:\\d{2})?)(?!\\w)`, 'i'));
    if (m) { const [a, b] = m[2].split(/ ?h ?/i); if (+a < 24) f.p[0].st = `${a.padStart(2, '0')}:${b || '00'}`; }
  }
  // La date écrite sur la carte de la liste, avec l'heure que la fiche donne pour ce jour : elle passe avant celle du texte
  if (carte && !f.p.some(x => x.s === carte.s)) f.pres = f.pres && f.pres.s === carte.s && f.pres.st ? f.pres : { ...carte };
  if (f.pres) heureDuTexte(f.pres, h, f.titre);
  return f;
}

// ——— Calendriers au format iCal (26 déc 2026) ———
// Plusieurs extensions d'agenda publient toutes leurs sorties à venir dans un calendrier (Events Manager : /events.ics) : une seule
// lecture par site donne le titre, les dates, les heures, le lieu et le lien de chaque sortie.
// lireIcal rend, pour chaque sortie du calendrier : { uid, titre, s, e, st, et, lieu, lien, lat, lon, cats, annule, revient }.
//   Heures : une heure écrite en temps universel (« …Z ») est ramenée à l'heure du « fuseau » ; les autres sont déjà à l'heure du lieu.
//   Journée entière : pas d'heure, et la fin, que le format donne au lendemain, est ramenée au dernier jour. Pareil pour une sortie
//   qui finit à minuit pile.
//   Une sortie qui revient (règle RRULE) n'est pas dépliée : seule sa première date est rendue, avec « revient », et le lecteur la
//   laisse (ce sont surtout des cours et des marchés à l'année).
const texteIcal = v => String(v || '').replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').replace(/\s+/g, ' ').trim();
function ligneIcal(l) {
  let i = 0, q = false;
  for (; i < l.length; i++) { if (l[i] === '"') q = !q; else if (l[i] === ':' && !q) break; }
  if (i >= l.length) return null;
  return { nom: l.slice(0, i).split(';')[0].trim().toUpperCase(), v: l.slice(i + 1) };
}
const veille = j => new Date(Date.parse(`${j}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
function quandIcal(x, fuseau) {
  const m = x && x.v.trim().match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(?:\d{2})?(Z)?)?$/);
  if (!m || !vraie(`${m[1]}-${m[2]}-${m[3]}`)) return null;
  if (!m[4] || !m[6]) return { j: `${m[1]}-${m[2]}-${m[3]}`, h: m[4] ? `${m[4]}:${m[5]}` : '' };
  const t = new Intl.DateTimeFormat('sv-SE', { timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])));
  return { j: t.slice(0, 10), h: t.slice(11, 16) };
}
export function lireIcal(texte, fuseau = 'Europe/Paris') {
  const bruts = []; let ev = null;
  for (const l of String(texte || '').replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    if (/^BEGIN:VEVENT\s*$/i.test(l)) ev = {};
    else if (/^END:VEVENT\s*$/i.test(l)) { if (ev) bruts.push(ev); ev = null; }
    else if (ev) { const x = ligneIcal(l); if (x && !(x.nom in ev)) ev[x.nom] = x; }
  }
  return bruts.map(x => {
    const a = quandIcal(x.DTSTART, fuseau), b = quandIcal(x.DTEND, fuseau);
    if (!a) return null;
    let fin = b && b.j >= a.j ? b.j : a.j;
    if (b && fin > a.j && (!b.h || b.h === '00:00')) fin = veille(fin);
    const st = a.h && a.h !== '00:00' ? a.h : '', et = st && b && b.h && b.h !== '23:59' && (fin > a.j || b.h > st || b.h === '00:00') ? b.h : '';
    const geo = x.GEO ? x.GEO.v.split(/[;,]/).map(Number) : [];
    return {
      uid: x.UID ? x.UID.v.trim() : '', titre: ent(texteIcal(x.SUMMARY && x.SUMMARY.v)), s: a.j, e: fin, st, et, lieu: ent(texteIcal(x.LOCATION && x.LOCATION.v)), lien: x.URL ? x.URL.v.trim() : '', d: extrait(texteIcal(x.DESCRIPTION && x.DESCRIPTION.v).replace(/\n/g, '<br><br>'), ent(texteIcal(x.SUMMARY && x.SUMMARY.v))),
      ...(geo.length === 2 && geo.every(Number.isFinite) && (geo[0] || geo[1]) ? { lat: geo[0], lon: geo[1] } : {}),
      cats: x.CATEGORIES ? x.CATEGORIES.v.split(',').map(texteIcal).filter(Boolean) : [], annule: !!(x.STATUS && /CANCELLED/i.test(x.STATUS.v)), revient: !!x.RRULE,
    };
  }).filter(Boolean);
}
// Un numéro court et stable pour une sortie qui n'en porte pas (calendriers) : il ne change pas d'une nuit à l'autre.
const numCourt = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
const FUSEAUX = { 971: 'America/Guadeloupe', 972: 'America/Martinique', 973: 'America/Cayenne', 974: 'Indian/Reunion', 975: 'America/Miquelon', 976: 'Indian/Mayotte' };
// Lit le calendrier d'une mairie (m.agenda = son adresse) : une seule lecture. Le lieu écrit dans le calendrier (« Salle des fêtes,
// 3 rue de la Mairie, 12345 Ville ») est rangé par lieuLibre, comme celui d'une fiche ; la conversion est celle des fiches.
export async function lireCalendrier(m, from, to, lirePage = page) {
  const events = [], ecartes = {}, non = k => { ecartes[k] = (ecartes[k] || 0) + 1; }, vus = new Set();
  for (const x of lireIcal(await lirePage(m.agenda), FUSEAUX[m.dep] || 'Europe/Paris')) {
    if (!x.titre) { non('sans titre'); continue; }
    if (x.annule) { non('annulée ou reportée'); continue; }
    if (x.revient) { non('rendez-vous qui revient (calendrier non déplié)'); continue; }
    const cle = `${norm(x.titre)}|${x.s}|${x.st}`; // même titre, même jour, même heure = doublon du site
    if (vus.has(cle)) { non('doublon'); continue; }
    vus.add(cle);
    const ou = x.lieu ? lieuLibre(x.lieu.split(/\s*,\s*/).filter(Boolean)) : {};
    const r = enSortieFiche(m, { num: numCourt(`${x.uid || x.titre}|${x.s}`), titre: x.titre, ps: [{ s: x.s, e: x.e, st: x.st, et: x.et }], d: x.d, lien: /^https?:\/\//.test(x.lien) ? x.lien : m.site },
      { cats: x.cats, ...ou, ...(x.lat != null ? { lat: x.lat, lon: x.lon } : {}) }, from, to, 'c');
    if (r.ev) events.push(r.ev); else non(r.motif);
  }
  return { events, ecartes };
}

// ——— Autres agendas WordPress (26 déc 2026) ———
// Beaucoup de mairies tiennent leur agenda dans WordPress sans l'extension « The Events Calendar » ni le modèle Créasit : un type
// d'articles « agenda », « evenement »…, ou une autre extension (Modern Events Calendar, WP Event Manager). Relevé du 26 déc 2026
// (outils/diag-wordpress-types.mjs) : deux voies donnent des dates sûres, sans lire les fiches une à une.
//   voie « interface » : /wp-json/wp/v2/<type> rend les articles avec leurs champs ; la date de la sortie est dans un champ au nom
//     parlant (« debut », « date_debut », « start_date », « event_date_from »…), sa fin dans le champ jumeau (« fin », « end_date »…).
//   voie « flux » : /feed/?post_type=<type> porte des balises de dates (« mec:startDate », « ev:startdate », « event_listing:start_date »).
// Les champs sont reconnus à leur NOM, puis à leur valeur : un champ de publication, d'affichage, d'expiration ou d'inscription
// n'est jamais pris pour la date d'une sortie.

// Une date comme ces sites l'écrivent : « 20261217 », « 2026-12-17 », « 2026-12-12 11:00:00 », « 2027-01-30T20:00:00+01:00 »,
// « 21/12/2026 », « Sat, 15 May 2027 10:00:00 », un nombre de secondes (WordPress y range l'heure du lieu comme si elle était
// universelle) ou une date en clair (« Jeu. 14 janv. ») → { j, h } ou rien.
const MOIS_EN = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
export function dateWp(v, repere = '') {
  const s = String(v ?? '').trim();
  // Une heure à la seconde près (« 15:11:29 », « 23:59:59 ») est une heure de saisie ou une fin de journée, pas celle de la sortie
  const rend = (j, h = '', sec = '') => (vraie(j) ? { j, h: sec && sec !== '00' ? '' : h } : null);
  let m = s.match(/^(\d{4})(\d{2})(\d{2})(?:[T ](\d{2}):(\d{2}))?$/);
  if (m) return rend(`${m[1]}-${m[2]}-${m[3]}`, m[4] ? `${m[4]}:${m[5]}` : '');
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return rend(`${m[1]}-${m[2]}-${m[3]}`, m[4] ? `${m[4]}:${m[5]}` : '', m[6]);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D{1,3}(\d{1,2}) ?[:h] ?(\d{2}))?/);
  if (m) return rend(iso(m[3], +m[2], +m[1]), m[4] ? hhmm(m[4], m[5]) : '');
  if (/^\d{10}$/.test(s) && +s > 1420070400 && +s < 2082758400) { const d = new Date(+s * 1000).toISOString(); return rend(d.slice(0, 10), d.slice(11, 16)); }
  // « Sat, 15 May 2027 10:00:00 », « sam, 14 Nov 2026 20:30:00 » : le jour de la semaine, abrégé, ne sert à rien
  const sansJour = s.replace(/^[A-Za-zéû]{2,4}\.?,? (?=\d)/, '');
  m = sansJour.match(/^(\d{1,2}) ([A-Za-z]{3}) (\d{4})(?: (\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m && MOIS_EN[m[2].toLowerCase()]) return rend(iso(m[3], MOIS_EN[m[2].toLowerCase()], +m[1]), m[4] ? `${m[4]}:${m[5]}` : '', m[6]);
  const p = s.length < 60 ? periodeFr(sansJour, repere) : null;
  return p ? { j: p.s, h: p.st } : null;
}
// « 14h30 », « 9 h 30 min », « 14:30 », « 2:30 pm » → « 14:30 » ; « Journée entière », « Toute la journée », vide → ''
export function heureWp(v) {
  const m = String(v ?? '').match(/(\d{1,2}) ?(?:h|:) ?(\d{2})?(?: ?min)? ?([ap]m)?/i);
  if (!m) return '';
  const h = +m[1] % 12 + (m[3] && /pm/i.test(m[3]) ? 12 : 0);
  return hhmm(String(m[3] ? h : +m[1]), m[2]);
}
// Les heures d'une période, nettoyées : minuit (ou 1 h, 2 h : minuit rangé en heure universelle) sans vraie fin = heure non donnée ;
// une fin à 23 h 59, ou avant le début le même jour, n'est pas une heure de fin.
function heuresWp(st, et, memeJour) {
  const nuit = h => /^0[0-2]:00$/.test(h);
  if (st === '00:00' || (nuit(st) && (!et || et === st || nuit(et) || et === '23:59'))) return { st: '', et: '' }; // « 00:00 → 19:00 » : début non saisi
  return { st, et: !st || et === '23:59' || (memeJour && et <= st) ? '' : et };
}
// Le lien d'un article est-il sur le site de la mairie (avec ou sans « www. ») ?
const surLeSite = (lien, site) => { try { return new URL(lien).hostname.replace(/^www\./, '') === new URL(site).hostname.replace(/^www\./, ''); } catch { return false; } };
const WP_SAUTE = new Set(['_links', '_embedded', 'content', 'excerpt', 'title', 'guid', 'class_list', 'yoast_head', 'yoast_head_json']);
// Les valeurs simples d'un article, avec leur chemin (« acf.dates[1].start_date ») et le chemin de leur groupe (« acf.dates[1] »)
function feuillesWp(o, chemin = '', out = [], prof = 0) {
  if (o == null || prof > 6 || out.length > 900) return out;
  if (Array.isArray(o)) { o.slice(0, 40).forEach((v, i) => feuillesWp(v, `${chemin}[${i}]`, out, prof + 1)); return out; }
  if (typeof o === 'object') { for (const [k, v] of Object.entries(o)) if (!WP_SAUTE.has(k)) feuillesWp(v, chemin ? `${chemin}.${k}` : k, out, prof + 1); return out; }
  const i = Math.max(chemin.lastIndexOf('.'), 0), cle = chemin.slice(chemin.lastIndexOf('.') + 1).replace(/\[\d+\]$/, '').toLowerCase();
  out.push({ chemin, groupe: chemin.slice(0, i), cle, v: o }); return out;
}
const WP_PAS_UNE_DATE = /publi|affich|expir|creat|modif|update|inscri|reserv|billet|vente|limit|absolute|aioseo|yoast|seo|future|rappel|relance|naissance|deces/i;
const WP_DEBUT = /debut|start|begin|(?:^|_)from(?:$|_)|(?:^|_)deb(?:$|_)|date_?(?:de_?l_?)?evenement|date_?event|(?:^|_)date$/;
const WP_FIN = /(?:^|_)fin(?:$|_)|defin$|datefin|(?:^|_)end(?:$|_)|enddate|(?:^|_)to(?:$|_)/;
const WP_HEURE = /heure|hour|horaire|time/;
// Les périodes et le lieu d'un article de l'interface, ou rien quand aucun champ ne porte la date de la sortie.
// Rend { ps: [{ s, e, st, et }], lieu, adresse, cp, commune, lat, lon, champs } ; « champs » dit d'où viennent les dates (pour le suivi).
// « cleDebut » = le nom du champ de début relevé pour ce site (mairies-liste.json, « debut ») : quand il est donné, lui seul porte la
// date de la sortie, pour qu'un autre champ au nom voisin ne soit jamais pris à sa place une nuit suivante.
export function quandOuWp(article, repere = '', cleDebut = '') {
  // Les dates de l'article lui-même (publication, dernière modification) ne sont jamais celles de la sortie
  const f = feuillesWp(article).filter(x => !WP_PAS_UNE_DATE.test(x.chemin) && !/^(?:date|date_gmt|modified|modified_gmt)$/.test(x.chemin)), ps = [], vus = new Set();
  let champs = '';
  for (const g of new Set(f.map(x => x.groupe))) {
    const dans = f.filter(x => x.groupe === g), date = x => (typeof x.v === 'string' || typeof x.v === 'number' ? dateWp(x.v, repere) : null);
    const debuts = dans.filter(x => (cleDebut ? x.cle === cleDebut : WP_DEBUT.test(x.cle) && !WP_FIN.test(x.cle))).map(x => ({ ...x, d: date(x) })).filter(x => x.d);
    if (!debuts.length) continue;
    const d = debuts.find(x => x.d.h) || debuts[0], fins = dans.filter(x => WP_FIN.test(x.cle)).map(x => ({ ...x, d: date(x) })).filter(x => x.d && x.d.j >= d.d.j);
    const fin = fins.find(x => x.d.h) || fins[0];
    // Les heures : celles de la date elle-même, sinon les champs d'heure voisins (« heure_ouvert_1 », « heure_fin_2 », « hour »)
    const autour = f.filter(x => x.groupe === g || g.startsWith(`${x.groupe}.`) || g.startsWith(`${x.groupe}[`));
    const heures = autour.filter(x => WP_HEURE.test(x.cle) && !/^\d{4}-\d{2}-\d{2}|^\d{8}$|^\d{10}$|^\d{1,2}\/\d{1,2}\/\d{4}/.test(String(x.v).trim())).map(x => ({ ...x, h: heureWp(x.v) })).filter(x => x.h);
    const hd = heures.filter(x => !WP_FIN.test(x.cle) && !/ferm/.test(x.cle)), hf = heures.filter(x => WP_FIN.test(x.cle) || /ferm/.test(x.cle));
    const e = fin ? fin.d.j : d.d.j, h0 = d.d.h || (hd[0] && hd[0].h) || '';
    // Deux créneaux dans la journée (« heure_fin_1 », « heure_fin_2 ») : la fin est celle du dernier créneau qui suit le début
    const apres = hf.filter(x => e > d.d.j || x.h > h0);
    const { st, et } = heuresWp(h0, (fin && fin.d.h) || (apres.length ? apres[apres.length - 1].h : ''), e === d.d.j);
    const cle = `${d.d.j}|${e}|${st}`;
    if (vus.has(cle)) continue;
    // La même période écrite deux fois (« meta.start_date » et « acf.start_date ») : on garde celle qui dit l'heure
    const jumelle = ps.findIndex(p => p.s === d.d.j && p.e === e && (!p.st || !st));
    if (jumelle >= 0) { if (st) ps[jumelle] = { s: d.d.j, e, st, et }; continue; }
    vus.add(cle); ps.push({ s: d.d.j, e, st, et });
    champs = champs || `${d.chemin}${fin ? ` → ${fin.chemin}` : ''}${!d.d.h && hd[0] ? ` ; heure ${hd[0].chemin}` : ''}`;
  }
  if (!ps.length) return null;
  // Le lieu : un champ au nom parlant, qui porte un vrai texte (pas un numéro de fiche, pas « false »)
  const texte = re => { const x = f.find(y => re.test(y.cle) && typeof y.v === 'string' && /\p{L}{2}/u.test(y.v) && y.v.length < 120 && !/^(?:true|false|null|a:\d|https?:)/i.test(y.v.trim())); return x ? ent(x.v) : ''; };
  const nombre = re => { const x = f.find(y => re.test(y.cle) && Number.isFinite(+y.v) && +y.v !== 0 && String(y.v).trim() !== ''); return x ? +x.v : null; };
  const cp = (String((f.find(y => /(?:^|_)(?:cp|code_?postal|zip|postal_?code)(?:$|_)/.test(y.cle) && /^\d{5}$/.test(String(y.v).trim())) || {}).v || '')).trim();
  const lat = nombre(/(?:^|_)lat(?:itude)?$/), lon = nombre(/(?:^|_)(?:lng|lon|long|longitude)$/);
  // « Route de Courseulles, 14990, Bernières-sur-Mer » : une adresse entière est rangée comme celle d'une fiche (lieuLibre)
  const brute = texte(/(?:^|_)(?:adresse|address)$/), rangee = /\b\d{5}\b/.test(brute) ? lieuLibre(brute.split(/\s*,\s*/).filter(Boolean)) : null;
  return { ps, lieu: texte(/^_?(?:[a-z0-9]+_)*(?:lieu|place|venue|salle|location)(?:_(?:text|nom|name|evenement|event))?$/) || (rangee && rangee.adresse ? rangee.lieu : ''),
    adresse: rangee ? rangee.adresse || rangee.lieu : brute, cp: cp || (rangee ? rangee.cp : ''),
    commune: texte(/(?:^|_)(?:ville|city|commune)$/) || (rangee ? rangee.commune : ''), ...(lat != null && lon != null ? { lat, lon } : {}), champs };
}
// L'extrait d'un article de l'interface : son résumé, sinon le premier champ au nom parlant (« chapo », « description »…)
const extraitWp = (a, titre) => extrait(a.excerpt && a.excerpt.rendered, titre) || feuillesWp(a).filter(x => typeof x.v === 'string' && x.v.length > 40 && /desc|chapo|intro|resume|presentation|texte|contenu|accroche/.test(x.cle)).map(x => extrait(x.v, titre)).find(Boolean) || '';
// Voie « interface » : les 300 articles publiés en dernier (trois pages de cent), avec leurs catégories. Quand le fichier robots.txt
// du site ferme les adresses à paramètres, l'interface est lue sans paramètre : elle rend alors les dix derniers articles.
export async function lireWpInterface(m, from, to, lirePage = page, autorise = permis) {
  const events = [], ecartes = {}, non = k => { ecartes[k] = (ecartes[k] || 0) + 1; }, vus = new Set(), base = `${m.site}/wp-json/wp/v2/${m.type}`;
  const demande = ['id', 'link', 'title', 'excerpt', 'meta', 'acf', ...(m.plus || [])].join(',');
  // « riche » : avec le nom des catégories de chaque article. Sur quelques sites cette réponse est si lourde qu'elle revient vide :
  // la page est alors redemandée sans les catégories, et la suite aussi.
  const adresse = (k, riche) => `${base}?per_page=100&page=${k}${riche ? '&_embed=wp:term' : ''}&_fields=${demande}${riche ? ',_links,_embedded' : ''}`;
  const tableau = txt => { try { const j = JSON.parse(txt); return Array.isArray(j) ? j : null; } catch { return null; } };
  let lus = 0, dates = 0, champs = '', pages = 0, riche = true;
  for (let k = 1; k <= 3; k++) {
    let url = adresse(k, riche), j = null;
    if (!(await autorise(url)).ok) { if (k > 1) break; url = base; }
    try {
      j = tableau(await lirePage(url));
      if (!j && riche && url !== base) { riche = false; await sleep(1000); j = tableau(await lirePage(adresse(k, false))); }
    } catch (e) { if (e.robots || k === 1) throw e; break; }
    if (!j && k === 1) throw new Error(`interface vide ou illisible ${base}`);
    if (!j || !j.length) break;
    pages++;
    for (const a of j) {
      const titre = ent(a.title && a.title.rendered), lien = String(a.link || '');
      if (!titre || !a.id || !surLeSite(lien, m.site)) { non('sans titre ou lien hors du site'); continue; }
      lus++;
      const q = quandOuWp(a, from, m.debut || '');
      if (!q) { non('sans date'); continue; }
      dates++; champs = champs || q.champs;
      const cle = `${norm(titre)}|${q.ps[0].s}|${q.ps[0].st}`; // même titre, même jour, même heure = doublon du site
      if (vus.has(cle)) { non('doublon'); continue; }
      vus.add(cle);
      const cats = ((a._embedded && a._embedded['wp:term']) || []).flat().map(t => ent(t && t.name)).filter(Boolean).slice(0, 6);
      const r = enSortieFiche(m, { num: a.id, titre, ps: q.ps, lien, d: extraitWp(a, titre) }, { cats, ...q }, from, to, 'w');
      if (r.ev) events.push(r.ev); else non(r.motif);
    }
    if (j.length < 100 || url === base) break;
    await sleep(1000);
  }
  return { events, ecartes, suivi: { voie: 'interface', pages, articles: lus, 'avec date': dates, champs, ...(riche ? {} : { 'sans les catégories': 1 }) } };
}
// Un article du flux → { titre, lien, num, cats, s, e, st, et, lieu } ; les balises de dates sont reconnues à leur nom
// Quelques sites écrivent leurs dates en heure universelle (« Fri, 19 Feb 2027 23:00:00 +0000 » pour une journée du 20 février,
// Saint-Jean-de-Braye) : lues telles quelles, toutes leurs sorties seraient décalées d'un jour. Le signe sûr : une sortie qui, ramenée
// à l'heure de Paris, va de 0 h 00 à 23 h 59. Dès qu'un article du site le porte (« etat.univ », gardé d'une page du flux à l'autre),
// toutes ses dates marquées +0000 sont ramenées à l'heure de Paris. Sans ce signe, rien ne change (« +0000 » posé sur une heure locale).
const UNIV = /^(?:[A-Za-zéû]{2,4}\.?,? )?\d{1,2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} (?:\+0000|GMT|UTC|Z)$/;
const PARIS = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
export function aParis(v) {
  const t = UNIV.test(String(v).trim()) ? Date.parse(String(v).trim().replace(/^[^\d]*/, '').replace(/ (?:GMT|UTC|Z)$/, ' +0000')) : NaN;
  if (!Number.isFinite(t)) return null;
  const x = PARIS.format(new Date(t)); // « 2027-02-20 00:00:00 »
  return { j: x.slice(0, 10), h: x.slice(17, 19) === '00' ? x.slice(11, 16) : '', brut: x.slice(11, 19) };
}
export function lireFluxWp(xml, repere = '', etat = {}) {
  const items = [...String(xml).matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/g)].map(([, it]) => {
    const sans = it.replace(/<(description|content:encoded)\b[^>]*>[\s\S]*?<\/\1>/g, '');
    const bal = [...sans.matchAll(/<([A-Za-z_][\w:.-]*)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)].map(x => [x[1].replace(/^.*:/, '').toLowerCase(), ent(x[2])]);
    return { it, bal, une: re => (bal.find(([k, v]) => re.test(k) && v) || [])[1] || '' };
  });
  if (items.some(({ une }) => { const d = aParis(une(/^start_?date$/)), f = aParis(une(/^end_?date$/)); return d && f && d.brut === '00:00:00' && f.brut === '23:59:59'; })) etat.univ = true;
  const quand = v => (etat.univ && aParis(v)) || dateWp(v, repere);
  return items.map(({ it, une }) => {
    const d = quand(une(/^start_?date$/)), f = quand(une(/^end_?date$/));
    const e = d && f && f.j >= d.j ? f.j : d ? d.j : '';
    const { st, et } = heuresWp(heureWp(une(/^start_?hour$/)) || (d && d.h) || '', heureWp(une(/^end_?hour$/)) || (f && f.h) || '', !!d && e === d.j);
    const lien = champ(it, 'link'), guid = ent((it.match(/<guid\b[^>]*>([\s\S]*?)<\/guid>/) || [])[1]);
    return { titre: champ(it, 'title'), d: extraitFlux(it), lien, num: (guid.match(/[?&]p=(\d+)/) || [])[1] || une(/^post-id$/) || numCourt(lien), s: d ? d.j : '', e, st, et, lieu: une(/^location$/),
      // « mec:category » range toutes les catégories dans une seule balise, séparées par des virgules
      cats: [...it.matchAll(/<((?:[a-z_]+:)?category)\b[^>]*>([\s\S]*?)<\/\1>/g)].flatMap(x => (x[1].startsWith('mec:') ? ent(x[2]).split(/\s*,\s*/) : [ent(x[2])])).filter(Boolean) };
  });
}
// Voie « flux » : dix articles par page, cinq pages au plus (les derniers publiés). Un rendez-vous qui revient est annoncé une fois
// par date, sous le même numéro : ses dates sont réunies en une seule sortie.
export async function lireWpFlux(m, from, to, lirePage = page) {
  const events = [], ecartes = {}, non = k => { ecartes[k] = (ecartes[k] || 0) + 1; }, vues = new Set(), parNum = new Map(), doubles = new Set();
  const flux = m.agenda || `${m.site}/feed/?post_type=${m.type}`, etat = {};
  let lus = 0, dates = 0, pages = 0;
  for (let k = 1; k <= 5; k++) {
    let arts = [];
    try { arts = lireFluxWp(await lirePage(k === 1 ? flux : `${flux}${flux.includes('?') ? '&' : '?'}paged=${k}`), from, etat); } catch (e) { if (e.robots || k === 1) throw e; break; }
    const neufs = arts.filter(a => !vues.has(`${a.num}|${a.s}|${a.st}`));
    if (!neufs.length) break;
    pages++;
    for (const a of neufs) {
      vues.add(`${a.num}|${a.s}|${a.st}`);
      const deja = parNum.get(a.num), quand = { s: a.s, e: a.e, st: a.st, et: a.et };
      if (deja) { if (a.s) deja.ps.push(quand); continue; }
      lus++;
      if (!a.titre || !surLeSite(a.lien, m.site)) { non('sans titre ou lien hors du site'); continue; }
      if (!a.s) { non('sans date'); continue; }
      dates++; parNum.set(a.num, { ...a, ps: [quand] });
    }
    if (arts.length < 10) break;
    await sleep(1000);
  }
  // Les mêmes heures partout (Prigonrieux : 7 h à 19 h pour des vœux comme pour un goûter) = valeur du logiciel, pas un horaire
  const horaires = [...parNum.values()].flatMap(a => a.ps).filter(q => q.st).map(q => `${q.st}|${q.et}`);
  if (new Set([...parNum.values()].filter(a => a.ps[0].st).map(a => norm(a.titre))).size >= 4 && new Set(horaires).size === 1 && !horaires[0].endsWith('|')) for (const a of parNum.values()) for (const q of a.ps) q.st = q.et = '';
  for (const a of parNum.values()) {
    const cles = a.ps.map(q => `${norm(a.titre)}|${q.s}|${q.st}`); // même titre, même jour, même heure = doublon du site
    if (cles.every(c => doubles.has(c))) { non('doublon'); continue; }
    cles.forEach(c => doubles.add(c));
    const ou = a.lieu && a.lieu !== '-' ? lieuLibre(a.lieu.split(/\s*,\s*/).filter(Boolean)) : {};
    const r = enSortieFiche(m, { num: a.num, titre: a.titre, ps: a.ps, lien: a.lien, d: a.d }, { cats: a.cats, ...ou }, from, to, 'w');
    if (r.ev) events.push(r.ev); else non(r.motif);
  }
  return { events, ecartes, suivi: { voie: 'flux', pages, articles: lus, 'avec date': dates } };
}
// Voie « fiches » : le site ne donne la date ni dans ses champs ni dans son flux, mais la page de chaque sortie porte des données
// d'événement écrites pour les moteurs de recherche (« application/ld+json », type Event : extensions Modern Events Calendar,
// EventON, thème LSVR…). L'interface donne la liste des articles ; la page de chacun est lue une fois, puis gardée (FICHES).
// Les données d'événement d'une page → { p: [{ s, e, st, et }], lieu, adresse, cp, commune, lat, lon } ; p vide quand il n'y en a pas
export function lireFicheEvent(html, lien = '') {
  const h = String(html), evs = [], propre = u => String(u || '').replace(/^https?:\/\/(?:www\.)?/, '').replace(/[?#].*$/, '').replace(/\/$/, '');
  const visite = (x, prof = 0) => {
    if (!x || typeof x !== 'object' || prof > 4) return;
    if (Array.isArray(x)) { x.forEach(y => visite(y, prof + 1)); return; }
    if (/Event$/.test([].concat(x['@type'] || '').join(' ')) && x.startDate) evs.push(x);
    if (x['@graph']) visite(x['@graph'], prof + 1);
  };
  for (const m of h.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { visite(JSON.parse(m[1])); } catch { /* données illisibles */ } }
  // Une page peut annoncer d'autres sorties autour de la sienne : on garde celles qui portent son adresse, sinon la première
  const miennes = evs.filter(x => x.url && propre(x.url) === propre(lien)), gardees = miennes.length ? miennes : evs.slice(0, 1);
  const quand = v => { const m = String(v || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/); if (!m) return null; const j = iso(m[1], +m[2], +m[3]); return vraie(j) ? { j, h: m[4] && (!m[6] || m[6] === '00') && +m[5] % 5 === 0 ? hhmm(m[4], m[5]) : '' } : null; }; // « 08:53 » : une heure de saisie, pas celle de la sortie
  const p = [];
  for (const x of gardees) {
    const d = quand(x.startDate), f = quand(x.endDate);
    if (!d) continue;
    const e = f && f.j >= d.j ? f.j : d.j, { st, et } = heuresWp(d.h, f ? f.h : '', e === d.j);
    if (!p.some(y => y.s === d.j && y.e === e && y.st === st)) p.push({ s: d.j, e, st, et });
  }
  if (!p.length) { // les mêmes données, écrites dans la page elle-même (« itemprop »)
    const prop = n => (h.match(new RegExp(`itemprop="${n}"[^>]*\\bcontent="([^"]+)"`, 'i')) || h.match(new RegExp(`\\bcontent="([^"]+)"[^>]*itemprop="${n}"`, 'i')) || [])[1];
    const d = quand(prop('startDate')), f = quand(prop('endDate'));
    if (d) { const e = f && f.j >= d.j ? f.j : d.j; p.push({ s: d.j, e, ...heuresWp(d.h, f ? f.h : '', e === d.j) }); }
  }
  const L = [].concat((gardees[0] || {}).location || [])[0], A = L && typeof L.address === 'object' && L.address ? L.address : {}, G = (L && L.geo) || {};
  const nom = L && typeof L === 'object' ? ent(L.name) : ent(typeof L === 'string' ? L : ''), brute = L && typeof L.address === 'string' ? ent(L.address) : '';
  const rangee = /\b\d{5}\b/.test(brute) ? lieuLibre(brute.split(/\s*,\s*/).filter(Boolean)) : null, lat = +G.latitude, lon = +G.longitude;
  // « 18 rue Centrale38090 Vaulx-Milieu » : la rue s'arrête au code postal, qui sert s'il n'est pas donné à part
  // (le nom du lieu est parfois lui-même cette adresse collée : même coupe)
  const coupe = t => String(t || '').replace(/[\s,;-]*\d{5}(?!\d).*$/, ''), rue = ent(A.streetAddress), cpRue = (`${rue} ${nom} ${brute}`.match(/(?<!\d)(\d{5})(?!\d)/) || [])[1] || '';
  return { p: p.sort((x, y) => x.s.localeCompare(y.s) || x.st.localeCompare(y.st)).slice(0, 12), lieu: coupe(nom).slice(0, 80),
    adresse: coupe(coupe(rue) || (rangee ? rangee.adresse || '' : brute)).slice(0, 80), cp: (String(A.postalCode || '').match(/\d{5}/) || [cpRue || (rangee ? rangee.cp || '' : '')])[0],
    commune: (ent(A.addressLocality) || (rangee ? rangee.commune || '' : '')).slice(0, 60), ...(Number.isFinite(lat) && Number.isFinite(lon) && lat && lon ? { lat, lon } : {}) };
}
// Les 200 derniers articles publiés (deux pages de cent). Une page de sortie est lue quand elle est nouvelle ou que son article a
// changé (25 pages au plus par mairie et par passage : un site neuf se remplit en deux ou trois nuits). Une sortie passée ne se relit
// pas : son numéro est gardé dans la mémoire du site (« insee-w », avec la date du dernier changement vu sur le site).
export async function lireWpFiches(m, from, to, lirePage = page, autorise = permis) {
  const events = [], ecartes = {}, non = k => { ecartes[k] = (ecartes[k] || 0) + 1; }, base = `${m.site}/wp-json/wp/v2/${m.type}`, doubles = new Set();
  const tableau = txt => { try { const j = JSON.parse(txt); return Array.isArray(j) ? j : null; } catch { return null; } };
  const cleSite = `${m.cle || m.insee}-w`, site = FICHES.lues[cleSite] || {}, passees = new Set(site.pass || []), vues = [];
  const ancien = new Date(Date.parse(`${from}T12:00:00Z`) - 400 * 86400000).toISOString().slice(0, 10);
  let lus = 0, lues = 0, connues = 0, pages = 0, sans = 0, attente = 0, mod = site.mod || '';
  for (let k = 1; k <= 2; k++) {
    let url = `${base}?per_page=100&page=${k}&_fields=id,link,title,date,modified`, j = null;
    if (!(await autorise(url)).ok) { if (k > 1) break; url = base; }
    try { j = tableau(await lirePage(url)); } catch (e) { if (e.robots || k === 1) throw e; break; }
    if (!j && k === 1) throw new Error(`interface vide ou illisible ${base}`);
    if (!j || !j.length) break;
    pages++;
    for (const a of j) {
      const titre = ent(a.title && a.title.rendered), lien = String(a.link || ''), change = String(a.modified || a.date || '');
      if (!titre || !a.id || !surLeSite(lien, m.site)) { non('sans titre ou lien hors du site'); continue; }
      lus++; vues.push(a.id);
      if (change > mod) mod = change;
      const cle = `${cleSite}${a.id}`;
      let f = FICHES.lues[cle];
      // Déjà lue et passée, et l'article n'a pas changé depuis : rien à relire
      if (!f && passees.has(a.id) && change <= (site.mod || '')) { connues++; non('hors période'); continue; }
      if (!f && String(a.date || '').slice(0, 10) < ancien && !passees.has(a.id)) { passees.add(a.id); non('publiée il y a plus de 13 mois'); continue; }
      if (!f || f.mod !== change || sansExtrait(f)) {
        if (FICHES.reste <= 0 || lues >= 25) { if (!f) { attente++; non('page pas encore lue (25 par passage)'); continue; } } else {
          await sleep(1000); FICHES.reste--; lues++;
          try { const h = await lirePage(lien), x = lireFicheEvent(h, lien); f = { ...x, d: extraitPage(h, titre), mod: change, vu: from, fin: x.p.reduce((y, q) => (q.e > y ? q.e : y), '') }; } catch (e) { if (e.robots) throw e; if (!f) { non('page illisible'); continue; } }
          if (!f.p.length) { passees.add(a.id); delete FICHES.lues[cle]; sans++; non('sans date'); continue; }
          FICHES.lues[cle] = f;
        }
      }
      if (f.fin < from) passees.add(a.id); else passees.delete(a.id);
      const cles = f.p.map(q => `${norm(titre)}|${q.s}|${q.st}`); // même titre, même jour, même heure = doublon du site
      if (cles.every(c => doubles.has(c))) { non('doublon'); continue; }
      cles.forEach(c => doubles.add(c));
      const r = enSortieFiche(m, { num: a.id, titre, ps: f.p, lien }, f, from, to, 'w');
      if (r.ev) events.push(r.ev); else non(r.motif);
    }
    if (j.length < 100 || url === base) break;
    await sleep(1000);
  }
  // La mémoire du site : les numéros des sorties passées encore listées, et la date du dernier changement vu
  if (vues.length) FICHES.lues[cleSite] = { vu: from, mod, pass: vues.filter(id => passees.has(id)) };
  return { events, ecartes, suivi: { voie: 'fiches', pages, articles: lus, 'pages lues': lues, 'déjà connues comme passées': connues, ...(sans ? { 'pages sans date': sans } : {}), ...(attente ? { 'pages en attente': attente } : {}) } };
}
// La forme « wp » de mairies-liste.json : « voie » dit par où le site se lit, « type » le nom de son type d'articles
export const lireWp = (m, from, to) => (m.voie === 'flux' ? lireWpFlux(m, from, to) : m.voie === 'fiches' ? lireWpFiches(m, from, to) : lireWpInterface(m, from, to));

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

// L'agenda « Alphamosa » (Reims, infoculture-reims.fr, édité par la Ville) : la liste donne tout (dates, titre, lieu), sans l'heure.
// Une seule page par nuit : la liste entière de la période. Les fiches ne s'ouvrent pas sans les filtres de la liste, donc le lien les garde.
export function lireListeAlphamosa(html, base, repere = '') {
  const net = ent, out = [];
  for (const b of html.split(/<div class="bloc-contenu shadow">/).slice(1)) {
    const l = b.match(/<h1 class="contenu-title">\s*<a href="([^"]*[?&]s_ev_id=(\d+)[^"]*)"[^>]*>([\s\S]*?)<\/a>/), q = b.match(/<div class="contenu-date">([\s\S]*?)<\/div>/);
    if (!l || !q) continue;
    const p = periodeFr(net(q[1]), repere), lieu = net((b.match(/<div class="contenu-lieu">([\s\S]*?)<\/div>/) || [])[1] || '');
    // La liste coupe les titres longs (« Venez jouer aux jeux de ... ») : le titre entier est dans le lien ; à défaut, on retire les points
    const entier = net((l[0].match(/ title="([^"]*)"/) || [])[1] || ''), court = net(l[3]), titre = (/(?:\.\.\.|…)$/.test(court) && entier.length >= court.length - 3 ? entier : court).replace(/\s*(?:\.\.\.|…)$/, '');
    out.push({ num: l[2], titre, lien: new URL(l[1].replace(/&amp;/g, '&'), base).href, lieu, ps: p ? [p] : [] });
  }
  return out;
}
export async function lireAlphamosa(m, from, to, lirePage = page) {
  const events = [], ecartes = {}, non = k => { ecartes[k] = (ecartes[k] || 0) + 1; };
  const liste = lireListeAlphamosa(await lirePage(`${m.agenda}?s_date_debut=${from}&s_date_fin=${to}&s_nb_results=500`), m.agenda, from);
  if (!liste.length) throw new Error('liste vide');
  for (const a of liste) {
    if (!a.ps.length) { non('sans date lisible'); continue; }
    const r = enSortieFiche(m, { ...a, cp: '' }, { lieu: a.lieu, cats: [] }, from, to, 'a');
    if (r.ev) events.push(r.ev); else non(r.motif);
  }
  return { events, ecartes, suivi: { pages: 1, fiches: liste.length } };
}

// « Sortir à Bourges » (site de la Ville) : un seul fichier de données donne toutes les sorties à venir. Les cours et permanences annoncés pour
// des mois (« du 5 octobre au 30 juin, tous les jours ») n'ont pas leurs vraies dates : seules les expositions gardent une longue période.
export function lireDonneesBourges(texte) {
  const heures = t => [...String(t || '').matchAll(/(\d{1,2})\s*[hH:]\s*(\d{2})?/g)].filter(x => +x[1] < 24).map(x => `${x[1].padStart(2, '0')}:${x[2] || '00'}`);
  return (JSON.parse(texte).values || []).flatMap(v => v.Events || []).map(({ Agenda: a, Commune: c, AgendaCategorie: k }) => {
    const s = String(a.date_debut_evenement || '').slice(0, 10), e = String(a.date_fin_evenement || '').slice(0, 10) || s, h = heures(a.info_heure);
    const deux = h.length === 2 && h[1] > h[0], st = s === e && h.length && h.length <= 2 ? h[0] : '', cat = (k && k.libelle) || '';
    return { num: String(a.id), titre: ent(a.titre), cat, ps: /^\d{4}-/.test(s) ? [{ s, e, st, et: st && deux ? h[1] : '' }] : [], lieu: ent(a.lieu), adresse: ent(a.adresse), cp: (c && c.code_postal) || '', commune: ent((c && c.libelle) || ''), lat: a.lat || null, lon: a.lng || null };
  });
}
export async function lireBourges(m, from, to, lirePage = page) {
  const events = [], ecartes = {}, non = k => { ecartes[k] = (ecartes[k] || 0) + 1; }, liste = lireDonneesBourges(await lirePage(m.agenda));
  for (const a of liste) {
    const x = a.ps[0];
    if (!x) { non('sans date lisible'); continue; }
    if (Date.parse(x.e) - Date.parse(x.s) > 12 * 86400000 && !/expo/i.test(a.cat)) { non('période longue sans dates précises'); continue; }
    const r = enSortieFiche(m, { ...a, lien: m.site + '/' }, { ...a, cats: [a.cat] }, from, to, 'b');
    if (r.ev) events.push(r.ev); else non(r.motif);
  }
  return { events, ecartes, suivi: { pages: 1, fiches: liste.length } };
}

// « Dunkerque sorties » (agglomération) : la liste en données, puis la fiche de chaque sortie, qui écrit ses séances en clair :
// « Du 27/12/2026 au 03/01/2027 - À 14h - Sam, Dim ». Chaque sortie est posée dans la commune de son lieu.
export function seancesDunkerque(label) {
  const d = [...String(label).matchAll(/(\d{2})\/(\d{2})\/(\d{4})/g)].map(x => `${x[3]}-${x[2]}-${x[1]}`), t = norm(label);
  if (!d.length) return [];
  const h = [...t.replace(/\d{2}\/\d{2}\/\d{4}/g, '').matchAll(/\b(\d{1,2})\s*h\s*(\d{2})?/g)].filter(x => +x[1] < 24).map(x => `${x[1].padStart(2, '0')}:${x[2] || '00'}`);
  const JS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'], jours = JS.map((j, i) => (new RegExp(`\\b${j}\\b`).test(t) ? i : -1)).filter(i => i >= 0);
  const st = h[0] === '00:00' ? '' : h[0] || '', et = h[1] > st ? h[1] : '', fin = d[1] || d[0];
  if (!jours.length || jours.length === 7) return d[0] === fin ? [[d[0], st, et]] : [[d[0], st, et, fin]];
  const out = [];
  for (let x = Date.parse(`${d[0]}T12:00:00Z`); x <= Date.parse(`${fin}T12:00:00Z`) && out.length < 400; x += 86400000) if (jours.includes(new Date(x).getUTCDay())) out.push([new Date(x).toISOString().slice(0, 10), st, et]);
  return out;
}
export async function lireDunkerque(m, from, to, lirePage = page) {
  const events = [], ecartes = {}, non = k => { ecartes[k] = (ecartes[k] || 0) + 1; }, vieux = new Date(Date.parse(`${from}T12:00:00Z`) - 3 * 86400000).toISOString().slice(0, 10);
  const liste = JSON.parse(await lirePage(m.agenda)).filter(e => e.dateRange && e.dateRange.end >= from && e.dateRange.start <= to);
  let lues = 0;
  for (const e of liste) {
    const cle = `${m.cle || m.insee}-d${e.id}`; let f = FICHES.lues[cle];
    if ((!f || (f.vu || '') < vieux) && FICHES.reste > 0 && lues < 200) {
      await sleep(1000); FICHES.reste--; lues++;
      try {
        const x = JSON.parse(await lirePage(`${m.agenda}/${e.id}`)), o = (x.organizers || [])[0] || {};
        f = FICHES.lues[cle] = { titre: ent(x.title), seances: (x.occurrences || []).flatMap(q => seancesDunkerque(q.label)), lieu: ent(((x.occurrences || [])[0] || {}).organizer || o.name || ''), adresse: ent(o.address || ''),
          commune: ent(o.commune || '').split(',')[0], cp: o.zipCode || '', lat: o.latitude || null, lon: o.longitude || null, cats: [ent((x.thematic || {}).name || '')], u: `${m.site}/programme/${x.slug}`, p: [{ s: e.dateRange.start, e: e.dateRange.end, st: '', et: '' }], vu: from };
      } catch { /* fiche illisible : on garde l'ancienne lecture */ }
    }
    if (!f) { non('fiche pas encore lue'); continue; }
    const ou = await communeDuLieu(f.cp, f.commune, m.dep, f.lat, f.lon);
    if (!ou) { non('lieu sans commune reconnue'); continue; }
    const ps = regrouper(f.seances.filter(([j, , , fin]) => (fin || j) >= from && j <= to));
    const r = enSortieFiche({ ...m, ...ou }, { num: e.id, titre: f.titre, lien: f.u, ps, cp: '' }, { ...f, cp: '' }, from, to, 'd');
    if (r.ev) events.push(r.ev); else non(r.motif);
  }
  return { events, ecartes, suivi: { pages: 1, fiches: liste.length, lues } };
}

// Un lecteur par MODÈLE de site (« forme » dans mairies-liste.json). Ajouter un modèle = écrire son lecteur et l'inscrire ici,
// puis ranger sous cette forme toutes les mairies qui ont ce modèle (relevé : outils/diag-modeles-agendas.mjs).
const LECTEURS = { creasit: lireMairie, tribe: lireTribe, eolas: lireEolas, neopse: lireNeopse, fiches: lireFiches, alphamosa: lireAlphamosa, bourges: lireBourges, dunkerque: lireDunkerque, blocs: lirePageUnique, ical: lireCalendrier, wp: lireWp };

// Le nom affiché sous chaque sortie : « Mairie d'Aurillac », « Mairie des Andelys », « Mairie du Portel », « Mairie de La Tronche ».
// Devant un H, on garde « de » (Hendaye, Honfleur et bien d'autres ne s'élident pas) ; devant un Y suivi d'une voyelle aussi (Yutz).
// Une intercommunalité ou un office public porte son propre nom dans le champ « source » de mairies-liste.json.
export function nomMairie(nom) {
  if (/^Le /.test(nom)) return `Mairie du ${nom.slice(3)}`;
  if (/^Les /.test(nom)) return `Mairie des ${nom.slice(4)}`;
  if (/^(?:[AÀÂÄEÉÈÊËIÎÏOÔÖUÙÛÜaàâäeéèêëiîïoôöuùûü]|[Yy](?![aeiouyàâäéèêëîïôöùûü]))/.test(nom)) return `Mairie d'${nom}`;
  return `Mairie de ${nom}`;
}

// Séances d'un programme recopié : les jours qui se suivent aux mêmes heures font une seule période (« du 27 au 30, 10 h à 20 h »),
// car chaque sortie ne garde que six périodes (agendas.mjs) et les derniers jours d'une patinoire se perdaient.
export function regrouper(seances) {
  const out = [], lendemain = j => new Date(Date.parse(`${j}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
  // Une séance à quatre éléments (jour, heures, dernier jour) couvre une période entière : une exposition, une fête foraine
  for (const [j, st, et, fin] of seances) if (fin) out.push({ s: j, e: fin, st, et, fige: true });
  for (const [j, st, et] of seances.filter(x => !x[3]).sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]))) {
    const avant = out.find(p => !p.fige && p.st === st && p.et === et && lendemain(p.e) === j);
    if (avant) avant.e = j; else out.push({ s: j, e: j, st, et });
  }
  return out.map(({ fige, ...p }) => p);
}

// Une seule entrée au format de AGENDAS (agendas.mjs) pour toutes les mairies : chaque sortie garde le nom de SA mairie (champ s).
// « garde » ne sert qu'aux essais (une seule forme, une seule mairie).
export const AGENDAS_MAIRIES = [{
  id: 'mairies', s: 'Agendas des mairies (informations publiques)',
  async lire(from, to, garde = () => true) {
    const tout = [], autres = [], bilan = {}, ecartes = {}, suivi = {}, file = LISTE.filter(garde);
    console.log('Mairies : fiches déjà lues, reprises de la nuit dernière :', await chargerFiches());
    // Politesse par HÉBERGEUR, pas par site (politesse.mjs) : douze mairies à la fois, chacune à son rythme (une page par seconde),
    // mais jamais plus de deux à la fois sur un même groupe de 256 adresses, ni plus de quatre sur un même groupe de 65 536.
    // Les plus gros hébergeurs passent en premier, pour que le passage ne s'allonge pas en les attendant à la fin.
    await reperer(file, 16);
    // Une liste vide là où des sorties à venir sont connues : le site est relu une fois, seul, à la fin du passage (19 villes le 2 janv. 2027 ; 14 essayées une heure après, toutes lisibles).
    const vides = [], connues = cle => Object.entries(FICHES.lues).some(([k, f]) => k.startsWith(`${cle}-f`) && f.p && f.p.some(x => x.e >= from));
    const lireSite = async (l, encore) => {
      const cle = l.cle || l.insee;
      try {
        const m = { ...l, ...(await commune(l.insee)), nomSource: l.source || nomMairie(l.nom) };
        const r = await (LECTEURS[l.forme] || lireMairie)(m, from, to);
        if (!encore && r.suivi && r.suivi.fiches === 0 && connues(cle)) { vides.push(l); return; }
        sansRepetes(r.events); // un même extrait sur plusieurs sorties parle du site, pas de la sortie
        memeJour(l, r.events, ecartes); // le même jour sur presque toutes les sorties lues page par page : date du site, pas des sorties
        (l.cle ? autres : tout).push(...r.events); bilan[cle] = r.events.length;
        garderSecours(cle, from, r.events);
        if (r.suivi) suivi[cle] = r.suivi;
        for (const [k, n] of Object.entries(r.ecartes || {})) ecartes[k] = (ecartes[k] || 0) + n;
      } catch (e) {
        // Un site que son fichier robots.txt ferme aux robots n'est pas une erreur : il compte à zéro, et il est compté à part
        if (e.robots) { bilan[cle] = 0; ecartes['site fermé aux robots (robots.txt)'] = (ecartes['site fermé aux robots (robots.txt)'] || 0) + 1; }
        else {
          bilan[cle] = `erreur ${String(e.message).slice(0, 60)}`;
          const reprises = reprendreSecours(cle, from);
          if (reprises.length) { (l.cle ? autres : tout).push(...reprises); ecartes['site en panne : sorties reprises de sa dernière lecture'] = (ecartes['site en panne : sorties reprises de sa dernière lecture'] || 0) + reprises.length; }
        }
      }
    };
    await passe(file, { par: 12, max24: 2, max16: 4 }, l => lireSite(l, false));
    if (vides.length) {
      await sleep(30000);
      await passe(vides.slice(), { par: 4, max24: 1, max16: 2 }, l => lireSite(l, true));
      console.log('Mairies, listes vides relues en fin de passage :', vides.map(l => `${l.nom} ${(suivi[l.cle || l.insee] || {}).fiches ?? 'erreur'}`).join(', '));
    }
    // Programmes recopiés à la main d'une page officielle, quand l'agenda de la mairie n'en donne qu'une ligne d'ensemble
    // (mairies-programmes.json : les faits, et au plus un court texte « d » écrit par nous, jamais celui de la page ; les séances passées sortent d'elles-mêmes).
    for (const g of PROGRAMMES) {
      // Commune dont l'agenda n'est pas dans la liste : le programme donne son nom (jamais dans un essai limité à quelques mairies)
      const l = file.find(x => x.insee === g.insee && !x.cle) || (g.nom && file.length === LISTE.length ? { nom: g.nom } : null);
      if (!l) continue;
      const p = regrouper(g.seances.filter(([j, , , fin]) => (fin || j) >= from && j <= to));
      if (!p.length) continue;
      try {
        const m = await commune(g.insee);
        // lat et lon écrits dans le programme (lieu sans adresse, comme un jardin) : point sûr, marqué pt jusqu'à la concordance
        tout.push({ id: g.id, t: g.t, ...(g.lat ? { lat: g.lat, lon: g.lon, pt: 1 } : { lat: m.lat, lon: m.lon }), c: l.nom, a: g.lieu, cp: m.cps[0], p, d: g.d || '', k: g.k, u: g.u, s: g.s || l.source || nomMairie(l.nom) });
      } catch { /* annuaire des communes en panne : le programme attendra */ }
    }
    // Une intercommunalité partage parfois l'agenda d'une de ses villes : la même fiche n'est gardée qu'une fois, sous le nom de la ville.
    const ids = new Set(tout.map(e => e.id));
    for (const e of autres) if (!ids.has(e.id)) { ids.add(e.id); tout.push(e); }
    const nul = Object.values(bilan).filter(v => v === 0).length, err = Object.values(bilan).filter(v => typeof v === 'string').length;
    console.log('Mairies', file.length, 'sorties', tout.length, `· ${nul} à zéro, ${err} en erreur`, JSON.stringify(bilan));
    console.log('Mairies, écartées', JSON.stringify(ecartes));
    // Liste des villes pour l'écran « Administration » (villes.mjs) : seulement après un passage complet du robot de nuit
    if (process.env.VILLES_SORTIE && file.length === LISTE.length) {
      const vues = Object.fromEntries(file.map(l => l.cle || l.insee).map(k => [k, FICHES.lues[`sec-${k}`]?.vu || '']));
      try { const v = await ecrireVilles(process.env.VILLES_SORTIE, { liste: file, bilan, vues, programmes: PROGRAMMES }); console.log('Liste des villes', v.villes.length); } catch (e) { console.log('Liste des villes non écrite :', e.message); }
    }
    if (Object.keys(suivi).length) console.log('Mairies, agendas lus fiche par fiche (pages de liste, fiches vues, fiches lues cette nuit)', JSON.stringify(suivi));
    return tout;
  },
}];
