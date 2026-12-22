// Essai manuel (22 déc 2026) : lit les agendas des mairies comme le robot de nuit, sans rien publier.
import { AGENDAS_MAIRIES } from './mairies.mjs';
const from = new Date().toISOString().slice(0, 10), to = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
const ev = await AGENDAS_MAIRIES[0].lire(from, to);
const par = {};
for (const e of ev) (par[e.s] ||= []).push(e);
for (const [s, l] of Object.entries(par).sort((a, b) => b[1].length - a[1].length)) console.log('ESSAI', l.length, '|', s, '|', l.slice(0, 2).map(e => `${e.p[0].s} ${e.p[0].st} ${e.t} @ ${e.c} (${e.lat},${e.lon})`).join(' ; '));
console.log('ESSAI TOTAL', ev.length, 'sorties,', Object.keys(par).length, 'mairies');
