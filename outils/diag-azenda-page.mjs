// Diagnostic (15 déc 2026) : lecture LENTE de 25 pages d'article Azenda au plus (accord de Pierre du 15 déc). Ne publie rien.
import { lireFlux, chargerPage, enSortiePage } from './azenda.mjs';
const today = new Date().toISOString().slice(0, 10), to = new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10);
const items = (await lireFlux(new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10), 3)).slice(0, 25);
console.log(`Articles : ${items.length}`);
let ok = 0, aff = 0, ill = 0;
for (const a of items) {
  const pg = await chargerPage(a.lien); if (!pg) { ill++; console.log('--  page illisible', a.lien); await new Promise(z => setTimeout(z, 2500)); continue; }
  const r = enSortiePage(a, pg, today, to);
  if (r.ev) { ok++; if (pg.affiche) aff++; console.log(`OK  ${r.ev.t} | ${r.ev.p.map(x => `${x.s} ${x.st}`).join('; ')} | ${r.ev.c} | ${r.ev.a} | ${pg.affiche ? 'AFFICHE' : 'photo du haut'} ${r.ev.i || ''}`); }
  else console.log(`--  [${r.motif}] ${a.titre} ${r.lieu || ''} | ${pg.affiche ? 'AFFICHE' : 'photo du haut'} ${pg.img}`);
  await new Promise(z => setTimeout(z, 2500));
}
console.log('BILAN sorties', ok, '| avec affiche', aff, '| pages illisibles', ill);
