// Range dans outils/mairies-liste.json les agendas trouvés par un relevé (26 déc 2026). Ne lit aucun site : il relit le journal d'un
// relevé (lignes « NEOPSE| » de diag-neopse.mjs, « WP| » de diag-wordpress-agendas.mjs, « EOLAS| » de diag-modeles-agendas.mjs,
// « W2| » de diag-wordpress-types.mjs).
//   node outils/ranger-mairies.mjs journal.txt            dit ce qu'il ajouterait, sans rien écrire
//   node outils/ranger-mairies.mjs journal.txt --ecrire   complète la liste (rangée par code de commune, même écriture qu'avant)
// Règles : un agenda n'est rangé que sous SA commune (reconnue par le titre du site, ses cartes ou son adresse) ; une commune déjà
// dans la liste n'est pas ajoutée une seconde fois ; un site déclaré par plusieurs communes va à la plus peuplée de celles qu'il nomme ;
// les intercommunalités et les offices de tourisme ne sont pas rangés ici (leurs sorties sont dans plusieurs communes) : ils sont listés.
import fs from 'node:fs';
import { nommeLaCommune, quandOuWp, norm } from './mairies.mjs';

const [journal, ...opts] = process.argv.slice(2), ecrire = opts.includes('--ecrire');
if (!journal) { console.error('Usage : node outils/ranger-mairies.mjs journal.txt [--ecrire]'); process.exit(1); }
const fichier = new URL('./mairies-liste.json', import.meta.url);
const liste = JSON.parse(fs.readFileSync(fichier, 'utf8'));
const lignes = fs.readFileSync(journal, 'utf8').split('\n').map(l => l.replace(/^\S+Z /, '').trim());
const compte = (o, k) => { o[k] = (o[k] || 0) + 1; };

// Chaque sorte de ligne → { type, insee, pop, nom, site, forme, agenda, n, sure } ou rien quand il n'y a pas d'agenda à lire
function candidat(c) {
  const base = { type: c[1], insee: c[2], pop: +c[3] || 0, nom: c[4] };
  if (c[0] === 'NEOPSE' && /^AGENDA/.test(c[6]) && c.length >= 14) {
    const rub = c.slice(13).map(x => { const m = x.match(/^(\S+) : (\d+) cartes.*?(\d+) dans les 30 jours/); return m ? { u: m[1], n: +m[2], n30: +m[3] } : null; }).filter(Boolean).sort((x, y) => y.n - x.n)[0];
    return rub ? { ...base, site: c[7], forme: 'neopse', agenda: rub.u, n: rub.n30, sure: c[10] } : null;
  }
  // Le relevé a pu ne pas reconnaître la commune (« Bœrsch » sur boersch.net) : on revérifie ici avec le titre et l'adresse du site.
  if (c[0] === 'WP' && (c[6] === 'CREASIT' || c[6] === 'TRIBE')) {
    const hote = c[5].replace(/^https?:\/\/(www\.)?/, '').split('/')[0].split('.').slice(0, -1).join(' ');
    const sure = c[7] && !/NON RECONNUE/.test(c[7]) ? c[7] : nommeLaCommune(c[4], c[8] || '') ? 'titre' : nommeLaCommune(c[4], hote, true) ? 'adresse' : c[7];
    return { ...base, site: c[5], forme: c[6].toLowerCase(), n: +c[9] || 0, sure };
  }
  if (c[0] === 'EOLAS' && c[6] === 'LU') return { ...base, site: c[5], forme: 'eolas', agenda: c[7], n: +c[8] || 0, sure: c[9] || '' };
  if (c[0] === 'W2' && c.length >= 13) return candidatWp(c, base);
  return null;
}

// Autres agendas WordPress (relevé W2) : la voie de lecture se décide ici, avec la même reconnaissance des champs que le lecteur
// (quandOuWp), sur le premier article que le relevé a montré. Ordre : champs de date dans l'interface, calendrier de l'extension,
// balises de date dans le flux, puis données d'événement de la page de chaque sortie (voie « fiches »). Les sites dont la date n'est
// écrite qu'en clair sur la page ne sont pas rangés ici.
function pose(o, chemin, v) {
  const pas = chemin.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean);
  let x = o;
  pas.forEach((k, i) => { if (i === pas.length - 1) x[k] = v; else { if (x[k] == null || typeof x[k] !== 'object') x[k] = /^\d+$/.test(pas[i + 1]) ? [] : {}; x = x[k]; } });
}
// Une adresse courte dit aussi la commune, quand elle ne dit rien d'autre : « nice.fr », « sagy.fr », « villedegien.fr »,
// « alex-village.com », « villederueil.fr » (Rueil-Malmaison), « mairie-castelnau-medoc.fr » (Castelnau-de-Médoc), « ville-montereau77.fr ».
// Deux sites qui s'écrivent en initiales sont connus à la main.
const INITIALES = { 'ville-jsv.fr': '30135', 'stgo.fr': '31483', 'prunellidifiumorbu.fr': '2B251', 'rostrenn.bzh': '22266', 'ville-lepecq.fr': '78481' }; // noms corse et breton, « Le Pecq » collé
function adresseCourte(nom, site) {
  const h = site.replace(/^https?:\/\/(www\d?\.)?/, '').split('/')[0], colle = x => norm(x).replace(/[^a-z0-9]/g, '');
  const entier = colle(nom.replace(/^(?:Le|La|Les|L')\s*/i, '')), court = colle(nom.replace(/\b(?:de|du|des|d'|le|la|les|l'|sur|sous|en|et)\b/gi, ' '));
  const nu = colle(h.split('.').slice(0, -1).join('')), sans = nu.replace(/^(?:ville|mairie|commune)(?:de|du|des|d)?/, '').replace(/(?:village|ville|mairie)$/, '').replace(/\d+$/, '');
  return [nu, sans].some(x => x && (x === entier || x === court || (x.length >= 5 && (entier.startsWith(x) || court.startsWith(x)))));
}
function candidatWp(c, base) {
  const site = c[5], hote = site.replace(/^https?:\/\/(www\.)?/, '').split('/')[0].split('.').slice(0, -1).join(' ');
  // Le relevé W2 ne dit pas si le site est bien celui de la commune : on le lit dans son adresse, sinon dans le nom que porte la fiche
  const nomFiche = (c[11].match(/ ; titre: (.*?) ; dates lues/) || [])[1] || '';
  const sure = nommeLaCommune(c[4], hote, true) || adresseCourte(c[4], site) || INITIALES[site.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]] === c[2] ? 'adresse' : nommeLaCommune(c[4], nomFiche) ? 'titre' : 'NON RECONNUE';
  const inter = c[8].match(/^INTERFACE (sans paramètre )?200 .*? ; dates: (.*?) ; lieux: (.*?) ; acf: /);
  if (inter && inter[2] !== 'aucune') {
    const o = {}, chemins = [];
    for (const x of `${inter[2]} ; ${inter[3] === 'aucun' ? '' : inter[3]}`.split(' ; ')) { const i = x.indexOf('='); if (i > 0) { pose(o, x.slice(0, i), x.slice(i + 1)); chemins.push(x.slice(0, i)); } }
    const q = quandOuWp(o, '2026-12-26');
    if (q) {
      const plus = [...new Set(q.champs.split(/ → | ; heure /).map(x => x.split(/[.[]/)[0]).filter(x => x && x !== 'meta' && x !== 'acf'))];
      const debut = q.champs.split(/ → | ; heure /)[0].split('.').pop().replace(/\[\d+\]$/, '').toLowerCase();
      return { ...base, site, forme: 'wp', sure, n: 1, plus: { type: c[7], voie: 'interface', debut, ...(plus.length ? { plus } : {}) }, note: q.champs };
    }
  }
  const cal = c[10].match(/^ICAL (\S+) 200 (\d+) sorties/);
  if (cal && +cal[2] > 0) return { ...base, site, forme: 'ical', agenda: site + cal[1], sure, n: +cal[2], note: `calendrier ${cal[1]}` };
  const balise = /(?:^|[ ;:])start_?date=\S/i;
  if (/^FLUX 200 /.test(c[9]) && balise.test(c[9])) return { ...base, site, forme: 'wp', sure, n: 1, plus: { type: c[6], voie: 'flux' }, note: 'flux du type' };
  if (/ = FLUX 200 /.test(c[10]) && balise.test(c[10])) return { ...base, site, forme: 'wp', sure, n: 1, plus: { type: c[6], voie: 'flux', agenda: site + c[10].match(/^ICAL (\S+)/)[1] }, note: 'flux de l’extension' };
  // Ni champs ni flux ni calendrier, mais la page de chaque sortie porte des données d'événement : la liste par l'interface, la date par la page
  if (/^INTERFACE (sans paramètre )?200 /.test(c[8]) && /données Event: oui|startDate: oui/.test(c[11])) return { ...base, site, forme: 'wp', sure, n: 1, plus: { type: c[7], voie: 'fiches' }, note: 'données d’événement de la page de chaque sortie' };
  return null;
}

// Une entrée qui porte une « cle » est une intercommunalité, rangée sous la commune de son siège : elle n'empêche pas d'ajouter cette commune.
const bilan = {}, deja = new Set(liste.filter(l => !l.cle).map(l => l.insee)), parSite = new Map(), aPart = [], douteux = [];
for (const l of lignes) {
  if (!/^(NEOPSE|WP|EOLAS|W2)\|/.test(l)) continue;
  const c = candidat(l.split('|'));
  if (!c) continue;
  if (c.type !== 'mairie') { compte(bilan, `mis de côté : ${c.type}`); aPart.push(c); continue; }
  // Une mairie qui déclare pour site celui de son office de tourisme : ce n'est pas le site d'une mairie (un office peut être associatif)
  if (/touris|otsi/.test(c.site.replace(/^https?:\/\/(www\.)?/, '').split('/')[0])) { compte(bilan, 'mis de côté : site d’un office de tourisme'); aPart.push({ ...c, type: 'office' }); continue; }
  if (!c.sure || /NON RECONNUE/.test(c.sure)) { compte(bilan, 'mis de côté : commune non reconnue sur le site'); douteux.push(c); continue; }
  if (deja.has(c.insee)) { compte(bilan, 'déjà dans la liste'); continue; }
  const cle = c.site.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), autre = parSite.get(cle);
  if (autre) { compte(bilan, 'site déclaré par deux communes (la plus peuplée gardée)'); if (autre.pop >= c.pop) continue; }
  parSite.set(cle, c);
}
const neuves = [...parSite.values()].map(c => ({ insee: c.insee, nom: c.nom, site: c.site, forme: c.forme, ...(c.agenda ? { agenda: c.agenda } : {}), ...(c.plus || {}), ...(c.n && c.forme !== 'wp' ? { n: c.n } : {}) }));
if (opts.includes('--detail')) for (const c of parSite.values()) if (c.note) console.log('VOIE |', c.insee, c.nom, '|', c.site, '|', c.forme, c.plus ? c.plus.voie : '', '|', c.note, '| commune reconnue par', c.sure);
for (const c of parSite.values()) compte(bilan, `à ajouter, forme ${c.forme}${c.n ? '' : ' (agenda vide le jour du relevé)'}`);
console.log('Liste actuelle :', liste.length, '· à ajouter :', neuves.length);
console.log(JSON.stringify(bilan, null, 1));
for (const c of douteux) console.log('COMMUNE NON RECONNUE |', c.insee, c.nom, '|', c.site, '|', c.forme);
for (const c of aPart) console.log('MIS DE CÔTÉ |', c.type, c.insee, c.nom, '|', c.site, '|', c.forme, '|', c.n, 'sorties dans les 30 jours');
if (ecrire && neuves.length) {
  const tout = [...liste, ...neuves].sort((a, b) => a.insee.localeCompare(b.insee) || a.site.localeCompare(b.site));
  fs.writeFileSync(fichier, JSON.stringify(tout, null, 1).replace(/^ +/gm, ''));
  console.log('Liste écrite :', tout.length, 'entrées');
}
