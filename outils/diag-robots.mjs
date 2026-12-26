// Relevé des fichiers robots.txt des sites de la liste des mairies (26 déc 2026). Ne publie rien : tout va dans le journal du
// workflow (diag-agendas-mairies.yml, entrée « outil » = diag-robots.mjs).
// Question posée : combien de sites demandent aux robots de ne pas lire les pages que le robot de nuit y lit ? Une seule lecture par
// site (son fichier robots.txt), politesse par hébergeur (politesse.mjs). La règle est lue par robotsPermet (politesse.mjs), la
// même pièce que le robot de nuit emploiera si l'on décide de respecter ces fichiers.
// Lignes : ROBOTS|INTERDIT ou DELAI|lecteur|code de la commune ou clé|nom|site|règle ou délai|chemin
import { LISTE } from './mairies.mjs';
import { reperer, passe, robotsPermet } from './politesse.mjs';

const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const net = s => String(s || '').replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
const compte = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

// Ce que le robot de nuit lit sur un site, selon son lecteur (mairies.mjs)
function chemins(l) {
  if (l.forme === 'tribe') return ['/wp-json/tribe/events/v1/events?per_page=50'];
  // Autres agendas WordPress : le flux du type, ou la liste de l'interface (lue sans paramètre quand l'adresse à paramètres est fermée)
  if (l.forme === 'wp') return [l.voie === 'flux' ? (l.agenda ? new URL(l.agenda).pathname + new URL(l.agenda).search : `/feed/?post_type=${l.type}`) : `/wp-json/wp/v2/${l.type}`];
  if (l.forme === 'ical' && l.agenda) return [new URL(l.agenda).pathname + new URL(l.agenda).search];
  if (l.forme === 'creasit' || !l.agenda) return ['/feed/?post_type=agenda'];
  const u = new URL(l.agenda), liste = u.pathname + u.search;
  if (l.forme === 'neopse') return [liste, `${liste}?page=2`];
  const tri = l.forme === 'eolas' ? 'Find=1&AGD_PERIODE=PERIODE_DUAU&AGD_DATEDEBUT=01%2F01%2F2027&AGD_DATEFIN=31%2F01%2F2027&mp=100&ip=1' : (l.filtre || 'ip=2').replace(/\{[df]\}/g, '01%2F01%2F2027');
  return [liste, `${liste}${u.search ? '&' : '?'}${tri}`, '/agenda/1/1-sortie.htm', '/evenement/1/1-sortie.htm'];
}

const sites = LISTE.map(l => ({ ...l, site: new URL(l.agenda || l.site).origin }));
await reperer(sites);
const bilan = {}, delais = {};
await passe(sites, { par: 32, max24: 2, max16: 4, ecart: 200 }, async s => {
  let code = 0, texte = '';
  try {
    const r = await fetch(`${s.site}/robots.txt`, { headers: { 'User-Agent': UA, Accept: 'text/plain,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
    code = r.status; texte = r.ok ? (await r.text()).slice(0, 300000) : '';
  } catch (e) { code = String((e.cause && e.cause.code) || e.name).slice(0, 24); }
  const qui = [s.forme, s.cle || s.insee, net(s.nom), s.site];
  if (typeof code !== 'number') return compte(bilan, `${s.forme} : site injoignable`);
  if (code !== 200 || !texte.trim() || /<html|<!doctype/i.test(texte.slice(0, 2000))) return compte(bilan, `${s.forme} : pas de fichier`);
  const avis = chemins(s).map(c => ({ c, ...robotsPermet(texte, c) })), non = avis.find(a => !a.ok), delai = avis[0].delai;
  if (non) { compte(bilan, `${s.forme} : INTERDIT`); console.log(['ROBOTS', 'INTERDIT', ...qui, non.regle, non.c].join('|')); }
  else compte(bilan, `${s.forme} : permis`);
  if (delai) { compte(delais, delai <= 1 ? '1 s ou moins' : delai <= 10 ? '2 à 10 s' : 'plus de 10 s'); if (delai > 1) console.log(['ROBOTS', 'DELAI', ...qui, `${delai} s`, ''].join('|')); }
}, { suivi: (f, n) => { if (f % 400 === 0) console.log(`… ${f}/${n}`); } });
console.log('BILAN robots.txt', sites.length, 'sites', JSON.stringify(Object.fromEntries(Object.entries(bilan).sort())));
console.log('BILAN délais demandés entre deux lectures (Crawl-delay)', JSON.stringify(delais));
