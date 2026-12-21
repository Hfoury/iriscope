// Tropiques Atrium, scène nationale de Martinique (Fort-de-France). Accord écrit du 10 déc 2026 (« pas d'objection à ce que vous
// partagiez les spectacles de notre programmation ») ; lecture de leur site public décidée par Hervé le 21 déc 2026.
// FAITS SEULS : titre, date, heure, salle, commune + « Tropiques Atrium » (champ s) + lien vers leur fiche (réservation). Aucun texte, aucune image.
// Source : WordPress EventON. La liste donne le titre, la salle et le genre (classes) ; la date exacte (secondes Unix, année comprise)
// est dans la page de chaque fiche (attribut data-time="début-fin"). Pages gardées d'une nuit à l'autre (evenements/tropiques-pages.json).
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const API = 'https://tropiques-atrium.fr/scene-nationale/wp-json/wp/v2/ajde_events';
const CACHE_URL = 'https://raw.githubusercontent.com/Hfoury/iriscope/donnees/evenements/tropiques-pages.json';
const ent = s => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&#8211;|&ndash;/g, '–').replace(/&#8217;|&rsquo;/g, '’')
  .replace(/&#038;|&#38;|&amp;/g, '&').replace(/&quot;|&#8220;|&#8221;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/\s+/g, ' ').trim();
// Le bâtiment : 6 rue Jacques Cazotte, 97200 Fort-de-France (point de la Base Adresse, IGN). Seules les salles du bâtiment sont reprises :
// les séances hors les murs (Madiana, Toiles du Sud) attendent une adresse vérifiée.
const ICI = { lat: 14.60559, lon: -61.0673, c: 'Fort-de-France', cp: '97200', a: '6 rue Jacques Cazotte' };
const SALLES = {
  'salle-aime-cesaire': 'Salle Aimé Césaire', 'salle-frantz-fanon': 'Salle Frantz Fanon',
  'galerie-andre-arsenec-hall-christiane-eda-pierre': 'Galerie André Arsenec', 'galerie-la-veranda': '', // nommée « Galerie Jean-Paul Césaire » dans leurs textes : on ne nomme pas la salle
};
const GENRES = { musique: 'Concert', theatre: 'Théâtre', danse: 'Danse', expositions: 'Exposition', cinema: 'Cinéma', 'jeune-public': 'Jeune public',
  'spectacle-vivant': 'Spectacle', cirque: 'Cirque', 'conte-pawol': 'Conte', festivals: 'Festival' };
const PREFIXE = /^(?:musique|th[ée][âa]tre|danse|arts visuels|cin[ée]ma|cirque|conte|pawol|jeune public|exposition)\s*:\s*/i;

async function get(url, json) {
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
      if (r.status === 400 && json) return null; // page au-delà de la dernière
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return json ? await r.json() : await r.text();
    } catch (e) { if (k >= 3) throw e; await sleep(4000 * (k + 1)); }
  }
}
// Heure de la Martinique : UTC−4 toute l'année (pas d'heure d'été).
const local = t => { const d = new Date((t - 4 * 3600) * 1000).toISOString(); return { j: d.slice(0, 10), h: d.slice(11, 16) }; };
export function periodes(html) {
  const vus = new Set(), out = [];
  for (const m of String(html).matchAll(/data-time="(\d{9,11})-(\d{9,11})"/g)) {
    if (vus.has(m[0])) continue; vus.add(m[0]);
    const a = local(+m[1]), b = local(+m[2]);
    // sans heure de fin saisie, EventON met la fin du jour (23 h 50 et plus) : on ne l'annonce pas
    const e = b.j < a.j ? a.j : b.j, long = e !== a.j; // exposition sur plusieurs jours : l'heure saisie est celle du vernissage, on ne l'annonce pas
    out.push({ s: a.j, e, st: long || a.h === '00:00' ? '' : a.h, et: long || b.h >= '23:45' || b.h <= a.h ? '' : b.h });
  }
  return out.sort((x, y) => `${x.s}${x.st}`.localeCompare(`${y.s}${y.st}`));
}
// 21 déc 2026, mail de Tropiques Atrium : le lien pour réserver est celui de leur billetterie (payant, ou « entrée libre »).
// Il est sur chaque fiche : on le lit là, plutôt que de le recopier, pour suivre leurs changements. Fiche sans billetterie : lien de la fiche.
export function billetterie(html) {
  const m = String(html).replace(/\\\//g, '/').match(/https?:\/\/tropiques-atrium\.notre-billetterie\.fr\/billets\?[A-Za-z0-9=&;#_.\-]{3,120}/);
  return m ? m[0].replace(/^http:/, 'https:').replace(/&amp;|&#038;/g, '&') : '';
}
// Leur mail du 21 déc 2026 : la billetterie de la saison 2026-2027 pour les spectacles (sert quand la fiche ne porte pas le lien).
const SAISON = 'https://tropiques-atrium.notre-billetterie.fr/billets?kld=2627';
// Affiches envoyées par la scène (accord écrit du 10 déc 2026, envoi du 21 déc), rangées dans affiches/tropiques/.
const AFFICHES_URL = 'https://raw.githubusercontent.com/Hfoury/iriscope/main/affiches/tropiques/';
const AFFICHES = [[/beethova obas/, 'beethova-obas'], [/chimen chyen/, 'chimen-chyen'], [/la politesse/, 'la-politesse'], [/architectes du rire/, 'les-architectes-du-rire'], [/raul paz/, 'raul-paz'], [/bruissement de fourmilieres/, 'un-bruissement-de-fourmilieres']];
const simple = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
export const affiche = titre => { const a = AFFICHES.find(x => x[0].test(simple(titre))); return a ? AFFICHES_URL + a[1] + '.jpg' : ''; };
const VIVANT = /^event_type-(spectacle-vivant|musique|theatre|danse|cirque|conte-pawol)$/;
export async function lireTropiques(from, to, { maxPages = 150, dossier = null, log = () => {} } = {}) {
  const liste = [];
  for (let p = 1; p <= 2; p++) { // les 200 fiches les plus récentes : la saison en cours et au-delà
    const rows = await get(`${API}?per_page=100&page=${p}&orderby=date&order=desc&_fields=id,link,title,class_list,modified`, true);
    if (!rows || !rows.length) break; liste.push(...rows); if (rows.length < 100) break; await sleep(1500);
  }
  if (!liste.length) throw new Error('liste des spectacles vide');
  let cache = {};
  try { const r = await fetch(CACHE_URL, { signal: AbortSignal.timeout(20000) }); if (r.ok) cache = await r.json(); } catch (e) { /* première nuit */ }
  const neuf = {}, evs = []; let lues = 0, reprises = 0, ailleurs = 0, sansDate = 0;
  for (const r of liste) {
    const cls = r.class_list || [];
    const lieu = cls.map(c => (c.match(/^event_location-(.+)$/) || [])[1]).find(Boolean) || '';
    if (!(lieu in SALLES)) { ailleurs++; continue; }
    let pg = cache[r.link] && cache[r.link].modified === r.modified && 'b' in cache[r.link] ? cache[r.link] : null; // sans « b » : page lue avant le 21 déc au soir, relue une fois
    if (pg) reprises++;
    else if (lues < maxPages) {
      if (lues) await sleep(1500);
      try { const h = await get(r.link); pg = { modified: r.modified, p: periodes(h), b: billetterie(h) }; lues++; } catch (e) { log(`Tropiques Atrium : page illisible ${r.link} (${e.message})`); }
    }
    if (!pg) continue;
    neuf[r.link] = pg;
    const p = pg.p.filter(x => x.e >= from && x.s <= to);
    if (!pg.p.length) sansDate++;
    if (!p.length) continue;
    const k = [...new Set(cls.map(c => GENRES[(c.match(/^event_type-(.+)$/) || [])[1]]).filter(Boolean))];
    const img = affiche(r.title && r.title.rendered);
    evs.push({ ...(img ? { i: img, ic: 'Tropiques Atrium', il: 1 } : {}), id: `ta-${r.id}`, t: ent(r.title && r.title.rendered).replace(PREFIXE, '').slice(0, 140), lat: ICI.lat, lon: ICI.lon, c: ICI.c, a: ICI.a,
      n: SALLES[lieu] ? `Tropiques Atrium · ${SALLES[lieu]}` : 'Tropiques Atrium', cp: ICI.cp, p, d: '', k: /entreelibre/.test(pg.b || '') ? [...k, 'gratuit'] : k, u: pg.b || (cls.some(c => VIVANT.test(c)) && p[p.length - 1].e <= '2027-08-31' ? SAISON : r.link) });
  }
  log(`Tropiques Atrium : ${liste.length} fiches, ${ailleurs} hors les murs ou salle inconnue, ${lues} pages lues, ${reprises} reprises du cache, ${sansDate} sans date, ${evs.length} sorties`);
  if (dossier) { const fs = await import('node:fs'); fs.mkdirSync(dossier, { recursive: true }); fs.writeFileSync(`${dossier}/tropiques-pages.json`, JSON.stringify(neuf)); }
  return evs;
}
export const TROPIQUES = {
  id: 'tropiques', s: 'Tropiques Atrium',
  async lire(from, to) { return lireTropiques(from, to, { dossier: `${process.argv[2] || 'sortie'}/evenements`, log: console.log }); },
};
