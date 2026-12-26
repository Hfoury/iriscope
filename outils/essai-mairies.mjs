// Essai manuel (22 déc 2026) : lit les agendas des mairies comme le robot de nuit, sans rien publier.
// FORME=eolas : un seul modèle de site (voir LECTEURS dans mairies.mjs) ; FORME=fiches:38229,epci-thonon : seulement ces communes
// (codes de commune ou clés de la liste), pour vérifier un changement sans relire tous les sites. DETAIL=1 : toutes les sorties lues.
import { AGENDAS_MAIRIES } from './mairies.mjs';
const from = new Date().toISOString().slice(0, 10), to = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
const [forme, seuls] = (process.env.FORME || '').split(':'), codes = seuls ? seuls.split(',').map(x => x.trim()) : null;
const ev = await AGENDAS_MAIRIES[0].lire(from, to, l => (!forme || l.forme === forme) && (!codes || codes.includes(l.cle || l.insee)));
const par = {};
for (const e of ev) (par[e.s] ||= []).push(e);
for (const [s, l] of Object.entries(par).sort((a, b) => b[1].length - a[1].length)) console.log('ESSAI', l.length, '|', s, '|', l.slice(0, 2).map(e => `${e.p[0].s} ${e.p[0].st} ${e.t} @ ${e.c} (${e.lat},${e.lon})`).join(' ; '));
if (process.env.DETAIL === '1') for (const e of ev) console.log('SORTIE', JSON.stringify(e));
console.log('ESSAI TOTAL', ev.length, 'sorties,', Object.keys(par).length, 'mairies', forme ? `(forme ${forme})` : '');
