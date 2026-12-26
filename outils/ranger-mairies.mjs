// Range dans outils/mairies-liste.json les agendas trouvés par un relevé (26 déc 2026). Ne lit aucun site : il relit le journal d'un
// relevé (lignes « NEOPSE| » de diag-neopse.mjs, « WP| » de diag-wordpress-agendas.mjs, « EOLAS| » de diag-modeles-agendas.mjs).
//   node outils/ranger-mairies.mjs journal.txt            dit ce qu'il ajouterait, sans rien écrire
//   node outils/ranger-mairies.mjs journal.txt --ecrire   complète la liste (rangée par code de commune, même écriture qu'avant)
// Règles : un agenda n'est rangé que sous SA commune (reconnue par le titre du site, ses cartes ou son adresse) ; une commune déjà
// dans la liste n'est pas ajoutée une seconde fois ; un site déclaré par plusieurs communes va à la plus peuplée de celles qu'il nomme ;
// les intercommunalités et les offices de tourisme ne sont pas rangés ici (leurs sorties sont dans plusieurs communes) : ils sont listés.
import fs from 'node:fs';
import { nommeLaCommune } from './mairies.mjs';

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
  return null;
}

// Une entrée qui porte une « cle » est une intercommunalité, rangée sous la commune de son siège : elle n'empêche pas d'ajouter cette commune.
const bilan = {}, deja = new Set(liste.filter(l => !l.cle).map(l => l.insee)), parSite = new Map(), aPart = [], douteux = [];
for (const l of lignes) {
  if (!/^(NEOPSE|WP|EOLAS)\|/.test(l)) continue;
  const c = candidat(l.split('|'));
  if (!c) continue;
  if (c.type !== 'mairie') { compte(bilan, `mis de côté : ${c.type}`); aPart.push(c); continue; }
  if (!c.sure || /NON RECONNUE/.test(c.sure)) { compte(bilan, 'mis de côté : commune non reconnue sur le site'); douteux.push(c); continue; }
  if (deja.has(c.insee)) { compte(bilan, 'déjà dans la liste'); continue; }
  const cle = c.site.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), autre = parSite.get(cle);
  if (autre) { compte(bilan, 'site déclaré par deux communes (la plus peuplée gardée)'); if (autre.pop >= c.pop) continue; }
  parSite.set(cle, c);
}
const neuves = [...parSite.values()].map(c => ({ insee: c.insee, nom: c.nom, site: c.site, forme: c.forme, ...(c.agenda ? { agenda: c.agenda } : {}), ...(c.n ? { n: c.n } : {}) }));
for (const n of neuves) compte(bilan, `à ajouter, forme ${n.forme}${n.n ? '' : ' (agenda vide le jour du relevé)'}`);
console.log('Liste actuelle :', liste.length, '· à ajouter :', neuves.length);
console.log(JSON.stringify(bilan, null, 1));
for (const c of douteux) console.log('COMMUNE NON RECONNUE |', c.insee, c.nom, '|', c.site, '|', c.forme);
for (const c of aPart) console.log('MIS DE CÔTÉ |', c.type, c.insee, c.nom, '|', c.site, '|', c.forme, '|', c.n, 'sorties dans les 30 jours');
if (ecrire && neuves.length) {
  const tout = [...liste, ...neuves].sort((a, b) => a.insee.localeCompare(b.insee) || a.site.localeCompare(b.site));
  fs.writeFileSync(fichier, JSON.stringify(tout, null, 1).replace(/^ +/gm, ''));
  console.log('Liste écrite :', tout.length, 'entrées');
}
