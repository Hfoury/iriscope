// Diagnostic (15 déc 2026) : combien de sorties avec la lecture des pages d'article Azenda (accord de Pierre du 15 déc). Ne publie rien.
import { lireFlux, chargerPage, enSortiePage, dedoublonner } from './azenda.mjs';
const today = new Date().toISOString().slice(0, 10), to = new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10);
const items = await lireFlux(new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10), 30);
console.log(`Articles lus : ${items.length}`);
const cnt = {}, salles = {}; let ok = [], img = 0, tab = 0, t0 = Date.now();
for (const a of items) {
  const pg = await chargerPage(a.lien); const r = enSortiePage(a, pg, today, to);
  const m = r.ev ? 'ok' : r.motif; cnt[m] = (cnt[m] || 0) + 1;
  if (r.ev) { ok.push(r.ev); if (r.ev.i) img++; if (r.parTableau) tab++; console.log(`OK  ${r.ev.t} | ${r.ev.p.map(x => `${x.s} ${x.st}`).join('; ')} | ${r.ev.c} | ${r.ev.a} | ${pg.affiche ? 'AFFICHE ' + r.ev.i : r.ev.i ? 'photo du haut seulement' : 'sans image'}`); }
  else { if (r.lieu) salles[`${r.lieu} (${r.zone})`] = (salles[`${r.lieu} (${r.zone})`] || 0) + 1; console.log(`--  [${m}] ${a.titre} ${a.lien} ${r.lieu || ''} ${pg ? pg.dates.map(x => x.s).slice(-2).join(',') : 'page illisible'}`); }
  await new Promise(z => setTimeout(z, 700));
}
const n0 = ok.length; ok = dedoublonner(ok);
console.log('BILAN', JSON.stringify(cnt), '| sorties :', n0, '→', ok.length, 'après dédoublonnage | avec image', img, '| commune lue dans le tableau', tab, '| durée', Math.round((Date.now() - t0) / 1000), 's');
console.log('SALLES SANS COMMUNE', JSON.stringify(Object.entries(salles).sort((a, b) => b[1] - a[1])));
const par = {}; for (const e of ok) par[e.c] = (par[e.c] || 0) + 1; console.log('Par commune', JSON.stringify(par));
