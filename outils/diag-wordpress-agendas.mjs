// Relevé des agendas des sites WordPress de mairies déjà lisibles par le robot (26 déc 2026). Ne publie rien : tout va dans le
// journal du workflow (diag-agendas-mairies.yml, entrée « outil » = diag-wordpress-agendas.mjs).
// Le relevé du 22 déc 2026 (diag-agendas-mairies.mjs) ne visitait que les communes d'au moins 2 000 habitants et s'était arrêté en
// route. Celui-ci part des sites WordPress trouvés par le relevé des modèles (outils/essais/wordpress-candidats.txt, une ligne par
// site : type|code|population|nom|site), toutes tailles de communes, et cherche les deux formes que le robot sait déjà lire :
//   CREASIT : flux « /feed/?post_type=agenda » avec ses champs de dates (lecteur lireMairie de mairies.mjs) ;
//   TRIBE   : extension « The Events Calendar », /wp-json/tribe/events/v1/events (lecteur lireTribe).
// Sinon il note les types d'articles « agenda / événement » du site (WP-TYPE), pour classer les modèles pas encore lus.
// Pour un site retenu, il lit aussi le titre de l'accueil : un agenda n'est rangé que sous SA commune (nommeLaCommune, mairies.mjs).
// Lignes : WP|type|code|population|nom|site|CREASIT ou TRIBE|commune reconnue par|titre|sorties dans les 30 jours|détail
// Un site déclaré par plusieurs communes n'est visité qu'une fois. Politesse par hébergeur (politesse.mjs).
import fs from 'node:fs';
import { ent, nommeLaCommune } from './mairies.mjs';
import { reperer, passe } from './politesse.mjs';

const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const net = s => String(s || '').replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
const compte = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const haut = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v} ${k}`).join(' ; ');
const jour = d => d.toISOString().slice(0, 10), from = jour(new Date()), to = jour(new Date(Date.now() + 30 * 86400000));
const TEMPS_MIN = +(process.env.TEMPS_MIN || 85);
const lignes = fs.readFileSync(process.env.SITES_FILE || new URL('./essais/wordpress-candidats.txt', import.meta.url), 'utf8').split('\n').filter(Boolean)
  .map(l => { const [type, id, pop, nom, site] = l.split('|'); return { type, id, pop, nom, site }; });
// Un site = une visite, même quand plusieurs communes le déclarent
const parSite = new Map();
for (const l of lignes) { if (!parSite.has(l.site)) parSite.set(l.site, { site: l.site, qui: [] }); parSite.get(l.site).qui.push(l); }
const sites = [...parSite.values()];

async function get(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
    return { code: r.status, texte: r.ok ? (await r.text()).slice(0, 1500000) : '' };
  } catch (e) { return { code: String((e.cause && e.cause.code) || e.name).slice(0, 24), texte: '' }; }
}

await reperer(sites);
console.log(`Sites WordPress à relever : ${sites.length} (déclarés par ${lignes.length} communes, intercommunalités ou offices) ; hébergeurs les plus chargés : ${haut(sites.reduce((o, s) => (compte(o, s.r24), o), {}), 12)}`);
const bilan = {}, types = {}, refus = {};
const reste = await passe(sites, { par: 32, max24: 2, max16: 4, ecart: 200 }, async s => {
  // Une ligne par commune qui déclare ce site ; pour un site retenu, on dit par quoi chaque commune s'y reconnaît
  const dit = async (quoi, retenu, ...d) => {
    let titre = '';
    if (retenu) { await sleep(500); titre = net(ent(((await get(s.site)).texte.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '')).slice(0, 90); }
    for (const q of s.qui) {
      const hote = new URL(s.site).hostname, sure = !retenu ? '' : nommeLaCommune(q.nom, titre) ? 'titre' : nommeLaCommune(q.nom, hote) || nommeLaCommune(q.nom, hote, true) ? 'adresse' : 'COMMUNE NON RECONNUE';
      compte(bilan, quoi); if (retenu) compte(bilan, `${quoi} ${q.type}${sure === 'COMMUNE NON RECONNUE' ? ', commune non reconnue' : ''}`);
      console.log(['WP', q.type, q.id, q.pop, net(q.nom), s.site, quoi, sure, titre, ...d].join('|'));
    }
  };
  const flux = await get(`${s.site}/feed/?post_type=agenda`);
  if (/<date_de_debut_agenda>/.test(flux.texte)) {
    const dates = [...flux.texte.matchAll(/<date_de_debut_agenda>(?:<!\[CDATA\[)?(\d{8})/g)].map(m => m[1]).sort(), d0 = from.replace(/-/g, ''), d1 = to.replace(/-/g, '');
    return dit('CREASIT', true, dates.filter(d => d >= d0 && d <= d1).length, `${dates.length} dans la première page du flux, dernière ${dates[dates.length - 1] || '?'}`);
  }
  await sleep(500);
  const tribe = await get(`${s.site}/wp-json/tribe/events/v1/events?per_page=50&start_date=${from}&end_date=${to}`);
  let j = null; try { j = JSON.parse(tribe.texte); } catch { /* pas cette extension */ }
  if (j && Array.isArray(j.events)) return dit('TRIBE', true, j.total ?? j.events.length, '');
  await sleep(500);
  const t = await get(`${s.site}/wp-json/wp/v2/types`);
  let ty = null; try { ty = JSON.parse(t.texte); } catch { /* pas d'interface WordPress ouverte */ }
  if (ty && typeof ty === 'object' && !Array.isArray(ty)) {
    const k = Object.keys(ty).filter(x => /agenda|event|evenement|manifestation|sortie|animation/i.test(x));
    for (const x of k) compte(types, x);
    return dit(k.length ? 'WP-TYPE' : 'WP-SANS', false, k.map(x => `${x}${ty[x].rest_base ? `→${ty[x].rest_base}` : ''}`).join(','));
  }
  compte(refus, `${flux.code}/${tribe.code}/${t.code}`);
  return dit('FERMÉ', false, flux.code, tribe.code, t.code);
}, { finAvant: Date.now() + TEMPS_MIN * 60000, suivi: (f, n) => { if (f % 500 === 0) console.log(`… ${f}/${n}`, JSON.stringify(bilan)); } });
if (reste) console.log(`ARRÊT AU BOUT DE ${TEMPS_MIN} MINUTES : ${reste} sites non visités sur ${sites.length}`);
console.log('BILAN WordPress', JSON.stringify(bilan));
console.log('BILAN types d’articles « agenda » (nombre de sites)', haut(types, 60));
console.log('BILAN sites fermés (réponses au flux / à The Events Calendar / à la liste des types)', haut(refus, 20));
