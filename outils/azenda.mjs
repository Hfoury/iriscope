// Azenda.re (La Réunion) : lecteur du flux RSS, accord écrit d'Azenda du 10 déc 2026.
// Conditions : FAITS SEULS (titre, date, heure, lieu), « Source : Azenda.re » + lien vers l'article d'origine, sorties de La Réunion
// toujours gratuites pour tous (jamais derrière le Premium). Aucun texte repris (d vide). Image : autorisée depuis le 15 déc 2026 (voir plus bas).
// Le flux ne donne ni date ni lieu d'événement : on les lit dans le texte de l'article (règles ci-dessous), les articles sans
// date lisible sont écartés. Branché dans AGENDAS (agendas.mjs) ; lecture des pages d'article branchée le 15 déc 2026 sur l'ordre d'Hervé.
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MOIS = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ent = s => String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ')
  .replace(/&#8211;|&ndash;/g, '–').replace(/&#8217;|&rsquo;/g, '’').replace(/&#038;|&#38;|&amp;/g, '&').replace(/&quot;|&#8220;|&#8221;/g, '"')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

// 24 communes, centre approximatif du bourg (le flux ne donne pas de coordonnées).
export const COMMUNES = [
  ['Saint-Denis', 97400, -20.8789, 55.4481, 'saint[- ]?denis|st[- ]?denis'], ['Sainte-Marie', 97438, -20.8978, 55.5486, 'sainte[- ]?marie|ste[- ]?marie'],
  ['Sainte-Suzanne', 97441, -20.9060, 55.6080, 'sainte[- ]?suzanne|ste[- ]?suzanne'], ['Saint-André', 97440, -20.9626, 55.6504, 'saint[- ]?andr[ée]|st[- ]?andr[ée]'],
  ['Bras-Panon', 97412, -20.9987, 55.6823, 'bras[- ]?panon'], ['Salazie', 97433, -21.0280, 55.5390, 'salazie|hell[- ]?bourg'],
  ['Saint-Benoît', 97470, -21.0339, 55.7127, 'saint[- ]?beno[iî]t|st[- ]?beno[iî]t'], ['La Plaine-des-Palmistes', 97431, -21.1342, 55.6310, 'plaine[- ]?des[- ]?palmistes'],
  ['Sainte-Rose', 97439, -21.1285, 55.7937, 'sainte[- ]?rose|ste[- ]?rose'], ['Saint-Philippe', 97442, -21.3585, 55.7677, 'saint[- ]?philippe|st[- ]?philippe'],
  ['Le Tampon', 97430, -21.2778, 55.5170, 'tampon|plaine[- ]?des[- ]?cafres|bois[- ]?court|bourg[- ]?murat'], ['Saint-Joseph', 97480, -21.3830, 55.6180, 'saint[- ]?joseph|st[- ]?jo\\b|st[- ]?joseph'],
  ['Petite-Île', 97429, -21.3550, 55.5690, 'petite[- ]?[iî]le'], ['Saint-Pierre', 97410, -21.3393, 55.4781, 'saint[- ]?pierre|st[- ]?pierre'],
  ['Les Avirons', 97425, -21.2400, 55.3350, 'avirons'], ["L'Étang-Salé", 97427, -21.2650, 55.3380, 'etang[- ]?sal[ée]|[ée]tang[- ]?sal[ée]'],
  ['Saint-Louis', 97450, -21.2860, 55.4110, 'saint[- ]?louis|st[- ]?louis'], ['Cilaos', 97413, -21.1340, 55.4710, 'cilaos'],
  ["L'Entre-Deux", 97414, -21.2400, 55.4690, 'entre[- ]?deux'], ['Saint-Leu', 97436, -21.1700, 55.2890, 'saint[- ]?leu|st[- ]?leu'],
  ['Les Trois-Bassins', 97426, -21.1030, 55.3000, 'trois[- ]?bassins'], ['Saint-Paul', 97460, -21.0090, 55.2700, 'saint[- ]?paul|st[- ]?paul|saint[- ]?gilles|boucan|hermitage|st[- ]?gilles|saline[- ]les[- ]bains'],
  ['La Possession', 97419, -20.9270, 55.3350, 'la possession|possession'], ['Le Port', 97420, -20.9390, 55.2920, 'le port\\b'],
].map(([nom, cp, lat, lon, re]) => ({ nom, cp: String(cp), lat, lon, re: new RegExp(`(?<![a-zà-ÿ])(?:${re})(?![a-zà-ÿ])`, 'i') }));

const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const valid = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
const MOISRE = 'janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre';
const mois = s => MOIS[norm(s)];
const JOUR = '(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)?\\s*';

// Dates annoncées dans le texte. Année absente : première occurrence à partir de la date de parution (moins 3 jours).
// Retourne { periodes: [{s,e}], note } ; « jusqu'au » seul (exposition en cours) : de la parution à cette date.
export function lireDates(txt, pub) {
  const pubD = pub.slice(0, 10), [py] = pubD.split('-').map(Number);
  const dMin = new Date(Date.parse(pubD) - 3 * 86400000).toISOString().slice(0, 10);
  const resolve = (d, m, y, ancre = dMin) => {
    if (y) return { v: iso(y, m, d), explicite: true };
    for (const yy of [py, py + 1]) if (valid(yy, m, d) && iso(yy, m, d) >= ancre) return { v: iso(yy, m, d) };
    return null;
  };
  const periodes = []; let note = '';
  const T = norm(txt).replace(/\b1er\b/g, '1');
  const used = [];
  const mark = (a, b) => used.push([a, b]);
  const free = i => !used.some(([a, b]) => i >= a && i < b);
  // « du 5 au 8 janvier 2027 », « du 28 novembre au 3 janvier »
  for (const m of T.matchAll(new RegExp(`du\\s+${JOUR}(\\d{1,2})\\s*(${MOISRE})?\\s*(\\d{4})?\\s+au\\s+${JOUR}(\\d{1,2})\\s+(${MOISRE})\\s*(\\d{4})?`, 'g'))) {
    const m2 = mois(m[5]), m1 = m[2] ? mois(m[2]) : m2, y2 = m[6] ? +m[6] : 0, y1 = m[3] ? +m[3] : y2;
    const b = resolve(+m[4], m2, y2); if (!b) continue;
    const yb = +b.v.slice(0, 4), a = resolve(+m[1], m1, y1 || (m1 > m2 ? yb - 1 : yb), '0000');
    if (!a || !valid(...a.v.split('-').map(Number))) continue;
    periodes.push({ s: a.v, e: b.v }); mark(m.index, m.index + m[0].length);
  }
  // « jusqu'au 17 janvier 2026 » : en cours jusqu'à cette date
  for (const m of T.matchAll(new RegExp(`jusqu.{1,3}(?:au|a)\\s+${JOUR}(\\d{1,2})\\s+(${MOISRE})\\s*(\\d{4})?`, 'g'))) {
    if (!free(m.index)) continue;
    let r = resolve(+m[1], mois(m[2]), m[3] ? +m[3] : 0, '0000'); if (!r) continue;
    if (r.v < dMin && r.explicite && +r.v.slice(0, 4) === py && (Date.parse(iso(py + 1, +r.v.slice(5, 7), +r.v.slice(8))) - Date.parse(pubD)) < 200 * 86400000) { r = { v: iso(py + 1, +r.v.slice(5, 7), +r.v.slice(8)) }; note = 'année corrigée (jusqu\'au)'; }
    if (r.v >= dMin) periodes.push({ s: pubD, e: r.v, enCours: true }); mark(m.index, m.index + m[0].length);
  }
  // « les 12 et 13 décembre », « 12, 13 et 14 décembre » puis dates seules
  for (const m of T.matchAll(new RegExp(`((?:\\d{1,2}(?:\\s*(?:,|et|&)\\s*)?)+)\\s+(${MOISRE})\\s*(\\d{4})?`, 'g'))) {
    if (!free(m.index)) continue;
    const mo = mois(m[2]); const jours = [...m[1].matchAll(/\d{1,2}/g)].map(x => +x[0]);
    for (const j of jours) { const r = resolve(j, mo, m[3] ? +m[3] : 0); if (r && valid(...r.v.split('-').map(Number)) && r.v >= dMin) periodes.push({ s: r.v, e: r.v }); }
    mark(m.index, m.index + m[0].length);
  }
  for (const m of T.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/g)) {
    if (!free(m.index) || !valid(+m[3], +m[2], +m[1])) continue;
    const v = iso(+m[3], +m[2], +m[1]); if (v >= dMin) periodes.push({ s: v, e: v });
  }
  const seen = new Set();
  return { periodes: periodes.filter(p => { const k = p.s + p.e; if (seen.has(k)) return false; seen.add(k); return p.e <= new Date(Date.parse(pubD) + 270 * 86400000).toISOString().slice(0, 10); }).sort((a, b) => a.s.localeCompare(b.s)), note };
}

// Heures : « de 10h à 15h », « 20h », « 18h30 ». Première heure trouvée.
export function lireHeures(txt) {
  const T = norm(txt);
  const h = s => { const m = String(s).match(/(\d{1,2})\s*h\s*(\d{2})?/); return m && +m[1] < 24 ? `${String(+m[1]).padStart(2, '0')}:${m[2] || '00'}` : ''; };
  const r = T.match(/(?:de\s+)?(\d{1,2}\s*h\s*\d{0,2})\s*(?:a|-|–)\s*(\d{1,2}\s*h\s*\d{0,2})/);
  if (r && h(r[1]) && h(r[2])) return { st: h(r[1]), et: h(r[2]) };
  const u = T.match(/\b(\d{1,2}\s*h\s*\d{0,2})(?![a-z])/);
  return { st: u ? h(u[1]) : '', et: '' };
}

export function lireLieu(txt) {
  const ou = txt.match(/(?:O[ùu]\s*\?|Lieu\s*:|Adresse\s*:)\s*([^–|]{3,120}?)(?=\s+(?:–|-\s|Quand|Entr[ée]e|Tarif|Infos|Au programme|R[ée]serv)|$)/i);
  const zone = ou ? ou[1] : txt;
  const c = COMMUNES.map(k => ({ k, i: zone.search(k.re) })).filter(x => x.i >= 0).sort((a, b) => a.i - b.i)[0]
    || (ou ? COMMUNES.map(k => ({ k, i: txt.search(k.re) })).filter(x => x.i >= 0).sort((a, b) => a.i - b.i)[0] : null);
  return { commune: c?.k || null, adresse: ou ? ou[1].replace(/\s+/g, ' ').trim().slice(0, 80) : '' };
}

export async function lireFlux(pubMin, maxPages = 20) {
  const items = [];
  for (let p = 1; p <= maxPages; p++) {
    let t = '';
    for (let k = 0; k < 5 && !t; k++) {
      try { const r = await fetch(`https://azenda.re/feed/${p > 1 ? `?paged=${p}` : ''}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }); if (r.status === 404) return items; if (r.ok) t = await r.text(); else await sleep(4000 * (k + 1)); } catch (e) { await sleep(4000 * (k + 1)); }
    }
    if (!t && p === 1) throw new Error('flux Azenda illisible après 5 essais'); // erreur franche plutôt qu'un agenda vide silencieux
    const raw = t.split('<item>').slice(1); if (!raw.length) break;
    let ancien = 0;
    for (const it of raw) {
      const g = n => (it.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`)) || [, ''])[1];
      const pub = new Date(g('pubDate')); if (isNaN(pub)) continue;
      const iso8 = pub.toISOString();
      if (iso8.slice(0, 10) < pubMin) { ancien++; continue; }
      items.push({ titre: ent(g('title')), lien: ent(g('link')), pub: iso8, cats: [...it.matchAll(/<category>([\s\S]*?)<\/category>/g)].map(m => ent(m[1])), texte: ent(g('content:encoded') || g('description')) });
    }
    if (ancien === raw.length) break;
    await sleep(1500);
  }
  return items;
}

// Convertit un article en sortie au format des tuiles, ou null (+ motif) s'il manque une date ou un lieu lisible.
export function enSortie(a, from, to) {
  const d = lireDates(`${a.titre}. ${a.texte}`, a.pub);
  if (!d.periodes.length) return { motif: 'sans date' };
  const lieu = lireLieu(a.texte);
  if (!lieu.commune) return { motif: 'sans lieu', d };
  const h = lireHeures(a.texte);
  const p = d.periodes.filter(x => x.e >= from && x.s <= to).slice(0, 6).map(x => ({ s: x.s, e: x.e, st: x.enCours ? '' : h.st, et: x.enCours ? '' : h.et }));
  if (!p.length) return { motif: 'hors période', d };
  const k = a.cats.map(norm).filter(c => !/^(sorties|toute l.ile|nord|sud|est|ouest|marmay)$/.test(c) && c.length < 25).slice(0, 3);
  if (/gratuit/i.test(a.texte)) k.push('gratuit');
  return { ev: { id: `azenda-${a.lien.replace(/^https?:\/\/azenda\.re\//, '').replace(/\W+/g, '-').replace(/-$/, '')}`, t: a.titre.slice(0, 140), lat: lieu.commune.lat, lon: lieu.commune.lon,
    c: lieu.commune.nom, a: lieu.adresse, cp: lieu.commune.cp, p, d: '', k, u: a.lien }, d, lieu, h };
}

// Un même événement est souvent publié plusieurs fois (une fiche par date) : même titre + même commune = une seule sortie, dates réunies.
export function dedoublonner(evs) {
  const m = new Map();
  for (const e of evs) { const k = `${norm(e.t)}|${e.c}`; const x = m.get(k); if (!x) m.set(k, e); else { x.p = [...x.p, ...e.p.filter(q => !x.p.some(r => r.s === q.s && r.e === q.e))].sort((a, b) => a.s.localeCompare(b.s)).slice(0, 6); } }
  return [...m.values()];
}

// ---- Pages d'article (accord écrit de Pierre, Azenda, du 15 déc 2026 : « récupérer la date, l'heure, le lieu ainsi que l'image sur chaque fiche »).
// On ne lit QUE le tableau des dates (table.post-ticket-table) et l'image principale (og:image). Aucun texte.
// Pierre prévient : une date passée n'est jamais retirée de la page → c'est à nous de l'écarter (filtre from/to dans enSortiePage).
const cell = (tr, c) => ent((tr.match(new RegExp(`<td class="${c}"[^>]*>([\\s\\S]*?)</td>`)) || [, ''])[1]);
export function lirePage(html) {
  const tb = (html.match(/<table class="post-ticket-table">([\s\S]*?)<\/table>/) || [, ''])[1];
  const dates = [];
  for (const tr of tb.split(/<tr\b/).slice(1)) {
    const d = (tr.match(/[?&]date=(\d{4}-\d{2}-\d{2})/) || [])[1]; if (!d) continue;
    const h = cell(tr, 'time').match(/(\d{1,2})\s*h\s*(\d{2})?/);
    dates.push({ s: d, st: h && +h[1] < 24 ? `${String(+h[1]).padStart(2, '0')}:${h[2] || '00'}` : '', lieu: cell(tr, 'artists'), lienLieu: (tr.match(/<td class="artists"[^>]*>\s*<a href="(https:\/\/azenda\.re\/[^"]+)"/) || [])[1] || '', zone: cell(tr, 'location'), gratuit: /gratuit/i.test(cell(tr, 'price')) });
  }
  // Image : l'AFFICHE est dans le texte de l'article, après le tableau des dates et avant « T'as vu ça aussi ? » ;
  // og:image n'est souvent qu'une photo d'ambiance du site (ex. tambours pour tout le maloya) : seulement en dernier recours.
  const og = (html.match(/<meta property="og:image" content="(https:\/\/azenda\.re\/wp-content\/uploads\/[^"]+)"/) || [])[1] || '';
  const i0 = html.indexOf('post-ticket-table"><tr'), i1 = html.search(/T.AS VU [CÇ]A AUSSI|t.as vu [cç]a aussi/i);
  const corps = i0 >= 0 ? html.slice(i0, i1 > i0 ? i1 : undefined) : '';
  const brute = u => u.replace(/-\d{2,4}x\d{2,4}(?=\.\w+$)/, '');
  const aff = [...corps.matchAll(/<img[^>]+src="(https:\/\/azenda\.re\/wp-content\/uploads\/[^"]+\.(?:jpe?g|png|webp))"/gi)].map(m => m[1])
    .find(u => !/\/logo|icon|avatar/i.test(u) && brute(u) !== brute(og));
  return { dates, img: aff || og, affiche: !!aff };
}
export async function chargerPage(url) {
  for (let k = 0; k < 3; k++) {
    try { const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }); if (r.status === 404) return null; if (r.ok) return lirePage(await r.text()); } catch (e) { /* nouvel essai */ }
    await sleep(3000 * (k + 1));
  }
  return null;
}
const communeDe = txt => COMMUNES.map(k => ({ k, i: String(txt || '').search(k.re) })).filter(x => x.i >= 0).sort((a, b) => a.i - b.i)[0]?.k || null;
// Article + sa page → sortie. Le lieu vient du tableau ; s'il nomme une salle et non une commune, on cherche la commune dans le texte du flux.
export function enSortiePage(a, pg, from, to, salle = null) {
  if (!pg || !pg.dates.length) return { motif: 'page sans tableau de dates' };
  const av = pg.dates.filter(x => x.s >= from && x.s <= to).sort((x, y) => x.s.localeCompare(y.s));
  if (!av.length) return { motif: 'dates passées' };
  const lieu = av[0].lieu, c = communeDe(lieu) || lireLieu(a.texte).commune || (salle ? { nom: salle.c, cp: salle.cp, lat: salle.lat, lon: salle.lon } : null);
  if (!c) return { motif: 'salle sans commune', lieu, zone: av[0].zone };
  const k = a.cats.map(norm).filter(x => !/^(sorties|toute l.ile|nord|sud|est|ouest|marmay)$/.test(x) && x.length < 25).slice(0, 3);
  if (av[0].gratuit) k.push('gratuit');
  const ev = { id: `azenda-${a.lien.replace(/^https?:\/\/azenda\.re\//, '').replace(/\W+/g, '-').replace(/-$/, '')}`, t: a.titre.slice(0, 140), lat: c.lat, lon: c.lon,
    c: c.nom, a: salle && !communeDe(lieu) ? (salle.a ? `${lieu.slice(0, 50)}, ${salle.a}` : lieu.slice(0, 50)).slice(0, 160) : communeDe(lieu) && norm(lieu).replace(/[- ]/g, '') === norm(c.nom).replace(/[- ]/g, '') ? '' : lieu.slice(0, 80), cp: c.cp, p: av.slice(0, 6).map(x => ({ s: x.s, e: x.s, st: x.st, et: '' })), d: '', k, u: a.lien };
  if (pg.img) { ev.i = pg.img; ev.ic = 'Azenda.re'; ev.il = 1; } // image autorisée par écrit (Pierre, 15 déc 2026) : il = 1 comme une licence qui permet l'usage
  return { ev, parTableau: !!communeDe(lieu) };
}

// Salle sans commune (« Burrito Bros », « Ciné Cambaie ») : on cherche son adresse dans l'annuaire officiel des entreprises
// (recherche-entreprises.api.gouv.fr, open data, département 974, idée d'Hervé du 15 déc 2026). On n'accepte QUE s'il y a UN SEUL
// établissement actif dont le nom ou l'enseigne contient tous les mots du nom de la salle ; sinon la sortie reste écartée (jamais d'adresse devinée).
const MOTS_VIDES = new Set(['le', 'la', 'les', 'de', 'du', 'des', 'l', 'd', 'a', 'au', 'aux', 'et', 'chez']);
export async function adresseSalle(nom) {
  const mots = norm(nom).split(/[^a-z0-9]+/).filter(m => m && !MOTS_VIDES.has(m));
  if (!mots.length) return null;
  let j = null;
  for (let k = 0; k < 3 && !j; k++) {
    try { const r = await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(nom)}&departement=974&per_page=10&limite_matching_etablissements=5`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) }); if (r.ok) j = await r.json(); } catch (e) { /* nouvel essai */ }
    if (!j) await sleep(2000 * (k + 1));
  }
  if (!j) return undefined; // injoignable : on ne mémorise pas
  const bons = [];
  for (const e of j.results || []) {
    if (e.etat_administratif !== 'A') continue;
    for (const m of [e.siege, ...(e.matching_etablissements || [])].filter(Boolean)) {
      if (m.etat_administratif && m.etat_administratif !== 'A') continue;
      const txt = norm(`${e.nom_complet} ${(m.liste_enseignes || []).join(' ')}`).split(' ');
      if (mots.every(w => txt.includes(w)) && m.latitude && m.longitude && /\d{5}\s+\S/.test(m.adresse || '')) bons.push(m);
    }
  }
  const uniques = [...new Map(bons.map(m => [`${(+m.latitude).toFixed(4)},${(+m.longitude).toFixed(4)}`, m])).values()];
  if (!uniques.length) return null;
  const titre0 = x => x.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  const dec = m => { const f = m.adresse.match(/^(.*?)\s*(\d{5})\s+(.+)$/); return { rue: titre0(f[1] || ''), cp: f[2], c: titre0(f[3]) }; };
  if (uniques.length > 1) {
    // Plusieurs établissements (ex. Burrito Bros : 47 et 51 rue du Général Lambert) : si TOUS sont dans la même commune, la commune est certaine ;
    // on place la sortie au milieu d'eux et on n'affiche PAS de numéro de rue (il pourrait être faux). Communes différentes : on s'abstient.
    const ds = uniques.map(dec);
    if (new Set(ds.map(d => `${d.cp}|${d.c}`)).size !== 1) return null;
    const moy = k => +(uniques.reduce((t, m) => t + +m[k], 0) / uniques.length).toFixed(5);
    // Même rue pour tous (Burrito Bros) : on affiche la rue SANS numéro (décision d'Hervé, 15 déc) ; sinon commune seule.
    const rues = new Set(ds.map(d => d.rue.replace(/^\d+\s*(?:bis|ter|a|b)?\s+/i, '').trim()));
    return { a: rues.size === 1 && [...rues][0] ? [...rues][0].slice(0, 60) : '', cp: ds[0].cp, c: ds[0].c, lat: moy('latitude'), lon: moy('longitude') };
  }
  const m = uniques[0], f = m.adresse.match(/^(.*?)\s*(\d{5})\s+(.+)$/);
  const titre = x => x.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  return { a: titre(f[1] || '').slice(0, 60), cp: f[2], c: titre(f[3]), lat: +(+m.latitude).toFixed(5), lon: +(+m.longitude).toFixed(5) };
}

import CONFIRMEES from './salles-confirmees.json' with { type: 'json' };

// Page « lieux » d'Azenda (accord écrit de Pierre du 17 déc 2026 : lire l'adresse des salles). L'adresse est le titre de la carte
// « J'Y VAIS ! » (iframe Google Maps). On la garde ENTIÈRE (accès décrits à La Réunion), la commune est lue dedans, le point est
// géocodé par l'IGN (data.geopf.fr) ; si l'IGN répond une autre commune, on se contente du centre de la commune lue.
export async function adresseLieuAzenda(url) {
  let h = '';
  for (let k = 0; k < 3 && !h; k++) {
    try { const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }); if (r.status === 404) return null; if (r.ok) h = await r.text(); } catch (e) { /* nouvel essai */ }
    if (!h) await sleep(3000 * (k + 1));
  }
  if (!h) return undefined;
  const t = (h.match(/data-widget_type="google_maps\.default"[\s\S]{0,600}?title="([^"]+)"/) || [])[1];
  if (!t) return null;
  let txt = ent(t).normalize('NFC').replace(/^\s*,/, '').replace(/\s+,/g, ',').trim();
  for (let k = 0; k < 4; k++) txt = txt.replace(/\s*,?\s*(?:La\s+)?R\S{1,3}union\.?\s*$/i, '').trim(); // « …, Réunion, Réunion »
  let c = communeDe(txt), lat = null, lon = null;
  try {
    const g = await (await fetch(`https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(txt + (c ? '' : ' La Réunion'))}&limit=1`, { signal: AbortSignal.timeout(20000) })).json();
    const f = (g.features || [])[0], pr = f?.properties || {};
    const cg = String(pr.postcode || '').startsWith('974') ? COMMUNES.find(k => k.re.test(pr.city || '')) : null;
    if (!c) c = cg;
    if (c && cg === c && (pr.score || 0) >= 0.4) [lon, lat] = f.geometry.coordinates;
  } catch (e) { /* géocodeur muet : centre de la commune */ }
  if (!c) return null;
  const a = txt.replace(/\s*,?\s*\b97\d{3}\b/g, '').trim();
  return { a: a.slice(0, 140), cp: c.cp, c: c.nom, lat: lat != null ? +lat.toFixed(5) : c.lat, lon: lon != null ? +lon.toFixed(5) : c.lon, src: 'azenda-lieux' };
}

// Pages déjà lues : gardées d'une nuit à l'autre dans evenements/azenda-pages.json (branche donnees), pour ne relire que les
// articles nouveaux ou modifiés (date de parution changée). Plus de plafond de pages (Hervé, 15 déc : accord écrit de Pierre) ; 2,5 s entre deux pages
// gardées pour raison technique : le site a cessé de nous répondre ~20 min le 15 déc au matin après 150 pages enchaînées.
const CACHE_URL = 'https://raw.githubusercontent.com/Hfoury/iriscope/donnees/evenements/azenda-pages.json';
export async function lireAvecPages(from, to, { maxPages = 400, dossier = null, log = () => {} } = {}) {
  const items = await lireFlux(new Date(Date.parse(from) - 45 * 86400000).toISOString().slice(0, 10));
  let cache = {};
  try { const r = await fetch(CACHE_URL, { signal: AbortSignal.timeout(20000) }); if (r.ok) cache = await r.json(); } catch (e) { /* première nuit : pas de cache */ }
  const salles = cache.__salles || {};
  for (const v of Object.values(salles)) if (v && v.a) for (let k = 0; k < 4; k++) v.a = v.a.normalize('NFC').replace(/\s*,?\s*(?:La\s+)?R\S{1,3}union\.?\s*$/i, '').trim(); // nettoyage des adresses déjà gardées
  const neuf = { __salles: salles }, evs = []; let lues = 0, reprises = 0, secours = 0, parSalle = 0;
  for (const a of items) {
    let pg = a.lien !== '__salles' && cache[a.lien] && cache[a.lien].pub === a.pub && cache[a.lien].pg.dates.every(d => 'lienLieu' in d) ? cache[a.lien].pg : null; // pages lues avant le 17 déc (sans lien du lieu) : relues une fois
    if (pg) reprises++;
    else if (lues < maxPages) { if (lues) await sleep(2500); pg = await chargerPage(a.lien); lues++; }
    if (pg) neuf[a.lien] = { pub: a.pub, pg };
    let r = pg ? enSortiePage(a, pg, from, to) : enSortie(a, from, to); // page illisible ou pas encore lue : ancien lecteur (texte du flux)
    if (pg && r.motif === 'salle sans commune' && r.lieu) {
      const cle = norm(r.lieu);
      const lien = (pg.dates.find(x => x.lieu === r.lieu) || {}).lienLieu || '';
      if (CONFIRMEES[cle]) salles[cle] = CONFIRMEES[cle];
      else if (lien && /\/lieux\//.test(lien) && !(salles[cle] && salles[cle].src === 'azenda-lieux' && !/union$/i.test(salles[cle].a))) {
        const x = await adresseLieuAzenda(lien); await sleep(2500);
        if (x) salles[cle] = x; else if (x === null && !(cle in salles)) { const y = await adresseSalle(r.lieu); if (y !== undefined) salles[cle] = y; }
      } else if (!(cle in salles)) { const x = await adresseSalle(r.lieu); if (x !== undefined) salles[cle] = x; await sleep(1200); }
      if (salles[cle]) { r = enSortiePage(a, pg, from, to, salles[cle]); if (r.ev) parSalle++; }
    }
    if (!pg) secours++;
    if (r.ev) evs.push(r.ev);
  }
  log(`Azenda : ${items.length} articles, ${lues} pages lues, ${reprises} reprises du cache, ${secours} par le texte du flux, ${parSalle} placées par l'adresse de la salle, ${evs.length} sorties`);
  if (dossier) { const fs = await import('node:fs'), path = await import('node:path'); fs.mkdirSync(dossier, { recursive: true }); fs.writeFileSync(path.join(dossier, 'azenda-pages.json'), JSON.stringify(neuf)); }
  return dedoublonner(evs);
}

export const AZENDA = {
  id: 'azenda', s: 'Azenda.re',
  async lire(from, to) { return lireAvecPages(from, to, { dossier: `${process.argv[2] || 'sortie'}/evenements`, log: console.log }); },
};

// Diagnostic : node outils/azenda.mjs [--diag]  (ne publie rien)
if (process.argv[1]?.endsWith('azenda.mjs')) {
  const today = new Date().toISOString().slice(0, 10), to = new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10);
  const items = await lireFlux(new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10), 30);
  console.log(`Articles lus : ${items.length} (du ${items.at(-1)?.pub.slice(0, 10)} au ${items[0]?.pub.slice(0, 10)})`);
  const cnt = {}; let ok = [];
  for (const a of items) {
    const r = enSortie(a, today, to); cnt[r.ev ? 'ok' : r.motif] = (cnt[r.ev ? 'ok' : r.motif] || 0) + 1;
    if (r.ev) { ok.push(r.ev); console.log(`OK  ${r.ev.t} | ${r.ev.p.map(x => `${x.s}${x.e !== x.s ? '→' + x.e : ''} ${x.st}${x.et ? '-' + x.et : ''}`).join('; ')} | ${r.ev.c} | ${r.ev.a} | ${r.d.note}`); }
    else console.log(`--  [${r.motif}] ${a.titre} (${a.pub.slice(0, 10)}) ${a.lien} :: ${a.texte.slice(0, 260)}`);
  }
  ok = dedoublonner(ok);
  console.log('BILAN', JSON.stringify(cnt), 'sorties exploitables à partir de', today, ':', ok.length);
  const par = {}; for (const e of ok) par[e.c] = (par[e.c] || 0) + 1; console.log('Par commune', JSON.stringify(par));
}
