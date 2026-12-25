// Relevé des agendas des sites faits avec Neopse (« Réseau des Communes »), 26 déc 2026. Ne publie rien : tout va dans le journal
// du workflow (diag-agendas-mairies.yml, entrée « outil » = diag-neopse.mjs).
// Pour chaque site de la liste (outils/essais/neopse-candidats.json, tirée du relevé des modèles) : sa page d'accueil, l'adresse
// de sa ou ses rubriques d'agenda (/fr/ev/<n°>/<nom>), puis la première page de chacune, lue avec le lecteur du robot (mairies.mjs).
// Le journal donne de quoi remplir outils/mairies-liste.json (forme « neopse », champ « agenda ») et les écritures de dates que le
// lecteur ne sait pas encore lire. Chaque ligne dit aussi si la commune se reconnaît dans le titre du site, sur ses cartes ou dans son
// adresse. Politesse par hébergeur (politesse.mjs) : 3 sites à la fois au plus sur une même machine.
import fs from 'node:fs';
import { lireListeNeopse, periodeNeopse, ent, nommeLaCommune } from './mairies.mjs';
import { reperer, passe } from './politesse.mjs';

const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const net = s => String(s || '').replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
const compte = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const haut = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v} ${k}`).join(' ; ');
const jour = d => d.toISOString().slice(0, 10), from = jour(new Date()), to = jour(new Date(Date.now() + 30 * 86400000));
const sites = JSON.parse(fs.readFileSync(process.env.SITES_FILE || new URL('./essais/neopse-candidats.json', import.meta.url), 'utf8'));

async function get(url) {
  for (let k = 0; k < 2; k++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'Accept-Language': 'fr-FR,fr;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
      if (r.ok) return { code: 200, html: await r.text(), url: r.url || url };
      if (r.status !== 429 && r.status < 500) return { code: r.status, html: '', url: r.url || url };
    } catch (e) { if (k) return { code: String((e.cause && e.cause.code) || e.name).slice(0, 24), html: '', url }; }
    await sleep(4000);
  }
  return { code: 'refus', html: '', url };
}

await reperer(sites);
console.log(`Sites Neopse à relever : ${sites.length} ; machines : ${haut(sites.reduce((o, s) => (compte(o, s.ip || 'sans adresse'), o), {}), 12)}`);
const bilan = {}, illisibles = {}, rubriques = {};
let cartes = 0, dans30 = 0;
await passe(sites, { par: 12, max24: 3, max16: 4, ecart: 250 }, async s => {
  const out = ['NEOPSE', s.type, s.id, s.pop, net(s.nom), s.site];
  const a = await get(s.site);
  if (!a.html) { compte(bilan, 'accueil muet'); console.log([...out, 'ACCUEIL MUET', a.code].join('|')); return; }
  if (!/static\.neopse\.com/.test(a.html)) { compte(bilan, 'plus un site Neopse'); console.log([...out, 'PLUS UN SITE NEOPSE', new URL(a.url).origin].join('|')); return; }
  // Rubriques d'agenda : /fr/ev/<n° de rubrique>/<nom>, sans rien derrière (derrière, c'est la fiche d'une sortie)
  const vus = new Map();
  for (const [, h] of a.html.matchAll(/href="((?:https?:\/\/[^"/]+)?\/[a-z]{2}\/ev\/(?:\d+)\/[^"/?#]+)"/g)) {
    let u; try { u = new URL(h.replace(/&amp;/g, '&'), a.url); } catch { continue; }
    if (u.hostname !== new URL(a.url).hostname) continue;
    const rub = u.pathname.split('/')[3];
    if (!vus.has(rub)) vus.set(rub, u.href);
  }
  if (!vus.size) { compte(bilan, 'sans rubrique agenda'); console.log([...out, 'SANS RUBRIQUE AGENDA', new URL(a.url).origin].join('|')); return; }
  // Le site déclaré dans l'annuaire n'est pas toujours celui de la commune (un village renvoie parfois au site du bourg voisin) :
  // le journal donne le titre du site et les communes écrites sur les cartes, pour ne ranger chaque agenda que sous SA commune.
  const lus = [], communes = {}, titre = net(ent((a.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '')).slice(0, 90);
  for (const u of [...vus.values()].slice(0, 3)) {
    await sleep(700);
    const r = await get(u), l = lireListeNeopse(r.html, u);
    let ok = 0, in30 = 0, premiere = '';
    for (const c of l.arts) {
      if (c.commune) compte(communes, `${c.commune} ${c.cp}`.trim());
      const p = periodeNeopse(c.quand);
      if (!p) { compte(illisibles, c.quand.replace(/\d/g, '9').slice(0, 60)); continue; }
      ok++; if (!premiere) premiere = p.s; if (p.e >= from && p.s <= to) in30++;
    }
    lus.push({ u, n: l.arts.length, pages: l.pages, ok, in30, premiere, code: r.code });
    compte(rubriques, new URL(u).pathname.split('/').pop().replace(/\d+/g, '9'));
  }
  const meilleur = [...lus].sort((x, y) => y.n - x.n)[0];
  cartes += lus.reduce((n, x) => n + x.n, 0); dans30 += lus.reduce((n, x) => n + x.in30, 0);
  compte(bilan, meilleur.n ? 'agenda avec des sorties' : 'agenda vide');
  if (lus.filter(x => x.n).length > 1) compte(bilan, 'dont plusieurs rubriques garnies');
  // La commune est-elle bien celle du site ? Par son titre, sinon par les cartes (la commune la plus souvent écrite), sinon par son adresse.
  const surCartes = Object.entries(communes).sort((x, y) => y[1] - x[1]), hote = new URL(a.url).hostname;
  const sure = nommeLaCommune(s.nom, titre) ? 'titre' : surCartes.length && nommeLaCommune(s.nom, surCartes[0][0].replace(/ \d{5}$/, '')) ? 'cartes' : nommeLaCommune(s.nom, hote) || nommeLaCommune(s.nom, hote, true) ? 'adresse' : '';
  compte(bilan, sure ? `commune reconnue par ${sure === 'titre' ? 'le titre' : sure === 'cartes' ? 'les cartes' : "l'adresse du site"}` : 'COMMUNE NON RECONNUE');
  console.log([...out, meilleur.n ? 'AGENDA' : 'AGENDA VIDE', new URL(a.url).origin, s.ip, vus.size, sure || 'COMMUNE NON RECONNUE', titre, surCartes.slice(0, 4).map(([k, v]) => `${v} ${k}`).join(' ; '),
    ...lus.map(x => `${x.u} : ${x.n} cartes, ${x.pages} p., ${x.ok} dates lues, ${x.in30} dans les 30 jours, première ${x.premiere || '?'}${x.code === 200 ? '' : `, réponse ${x.code}`}`)].join('|'));
}, { suivi: (f, t) => { if (f % 100 === 0) console.log(`… ${f}/${t}`, JSON.stringify(bilan)); } });
console.log('BILAN Neopse', JSON.stringify(bilan), `· ${cartes} cartes sur les premières pages, dont ${dans30} dans les 30 jours`);
console.log('BILAN noms des rubriques', haut(rubriques, 30));
console.log('BILAN dates que le lecteur ne sait pas lire', haut(illisibles, 40) || 'aucune');
