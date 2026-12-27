// Concordance point GPS / adresse (3 déc 2026, Hervé, Vernon ; refaite le 27 déc 2026, Hervé, Quimper).
// 27 déc : « La Station », esplanade François-Mitterrand, guidait vers le centre de la commune. Trois causes : une adresse sans numéro
// n'était jamais cherchée ; une rue à moins de 800 m du point n'était pas recalée, même quand ce point était le centre de la commune ;
// et une panne passagère de la Base Adresse (HTTP 503) faisait sauter le contrôle de toute la France.
//   gv: 1  l'adresse et le point concordent        gd: 1  point recalé sur l'adresse
//   gx: 1  point NON situé (centre de la commune ou point par défaut du site) : l'appli guide vers le lieu écrit, jamais vers ce point
export const VOIE = /\b(rue|place|pl\.|av\.?|avenue|bd|boulevard|chemin|route|rte|all[ée]e|impasse|quai|cours|square|esplanade|parvis|rond-point|lieu-dit|hameau|voie|passage|faubourg|promenade|sentier|cit[ée]|r[ée]sidence|lotissement|parc|zone|za|zi|zac)\b/i;
const HOTES = ['https://data.geopf.fr/geocodage/search/csv', 'https://api-adresse.data.gouv.fr/search/csv/'];
const km = (a, b, c, d) => Math.hypot((a - c) * 111, (b - d) * 111 * Math.cos(a * Math.PI / 180));
const attendre = ms => new Promise(r => setTimeout(r, ms));
const cle = e => `${(+e.lat).toFixed(4)},${(+e.lon).toFixed(4)}`;
const plat = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// « Musée des Beaux-Arts, place Saint-Corentin » : la Base Adresse ne connaît que la voie, on ne lui envoie qu'elle
export const voieDe = a => { const m = /(?:\d+\s*(?:bis|ter)?\s*,?\s*)?\b(?:rue|place|avenue|boulevard|chemin|route|all[ée]e|impasse|quai|cours|square|esplanade|passage|promenade)\b.*/i.exec(a || ''); return (m ? m[0] : a || '').trim(); };

async function centres(lire) {
  try { return new Set((await lire('https://geo.api.gouv.fr/communes?fields=centre&format=json')).filter(c => c.centre).map(c => cle({ lat: c.centre.coordinates[1], lon: c.centre.coordinates[0] }))); }
  catch (e) { console.log('Centres des communes illisibles :', e.message); return new Set(); }
}
const lireJson = async u => { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };

async function envoyer(part) {
  const csv = 'q,postcode\n' + part.map(e => `"${(voieDe(e.a) + ' ' + (e.c || '')).replace(/"/g, ' ')}",${e.cp}`).join('\n');
  let err = '';
  for (let k = 0; k < 6; k++) {
    if (k) await attendre(k * 4000);
    const fd = new FormData(); fd.append('data', new Blob([csv], { type: 'text/csv' }), 'a.csv'); fd.append('columns', 'q'); fd.append('postcode', 'postcode');
    try { const r = await fetch(HOTES[k % 2], { method: 'POST', body: fd, signal: AbortSignal.timeout(120000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); } catch (e) { err = e.message; }
  }
  throw new Error(err);
}

export async function concordance(events) {
  const centre = await centres(lireJson), groupes = {};
  for (const e of events) (groupes[cle(e)] ||= []).push(e);
  const partage = k => new Set(groupes[k].map(e => plat(voieDe(e.a))).filter(Boolean)).size >= 3;
  const doute = new Map(Object.keys(groupes).map(k => [k, centre.has(k) ? 'centre' : partage(k) ? 'partage' : '']));
  const depart = new Map(events.map(e => [e, doute.get(cle(e))])), origine = new Map(events.map(e => [e, cle(e)]));
  const all = events.filter(e => e.a && VOIE.test(e.a) && /^\d{5}$/.test(e.cp || '') && (/\d/.test(e.a) || depart.get(e)));
  let ok = 0, recale = 0, vus = 0, rates = 0; const loin = {}, situes = new Set();
  for (let i = 0; i < all.length; i += 1000) {
    const part = all.slice(i, i + 1000); let txt = '';
    try { txt = await envoyer(part); } catch (e) { rates += part.length; console.log(`Concordance : ${part.length} adresses sans réponse (${e.message}).`); continue; }
    const rows = txt.trim().split(/\r?\n/), head = splitCsv(rows.shift()), ix = k => head.indexOf(k);
    rows.forEach((line, j) => {
      const c = splitCsv(line), e = part[j]; if (!e) return; vus++;
      const sc = +c[ix('result_score')], ty = c[ix('result_type')], la = +c[ix('latitude')], lo = +c[ix('longitude')], d0 = depart.get(e);
      if (!(sc >= 0.6) || !la || !lo || !(ty === 'housenumber' || ty === 'street' || (d0 && ty === 'locality'))) return;
      const d = km(e.lat, e.lon, la, lo), suite = +c[ix('result_score_next')] || 0;
      // Commune nouvelle (Mauges-sur-Loire…) : la même « rue du Stade » existe dans plusieurs villages. Sans numéro, deux réponses
      // presque égales ou un point à plus de 5 km ne prouvent rien : le lieu reste non situé.
      if (d0 && !/\d/.test(e.a) && (sc - suite < 0.05 || d > 5)) return;
      ok++;
      if (d0 && d > 0.3) (loin[origine.get(e)] ||= new Set()).add(`${la.toFixed(3)},${lo.toFixed(3)}`);
      situes.add(e);
      if (d > (d0 ? 0.05 : ty === 'housenumber' ? 0.3 : 0.8)) { e.gd = 1; delete e.gv; e.lat = +la.toFixed(5); e.lon = +lo.toFixed(5); recale++; } else e.gv = 1;
    });
  }
  // ce qui reste sur le centre de la commune, ou sur un point par défaut avéré (deux adresses trouvées ailleurs), n'est pas situé
  let flous = 0;
  for (const e of events) { const o = origine.get(e), d0 = depart.get(e); if (e.pt || situes.has(e)) { delete e.pt; continue; } if (d0 === 'centre' || (d0 === 'partage' && loin[o] && loin[o].size >= 2)) { e.gx = 1; flous++; } }
  console.log(`Concordance : ${all.length} adresses envoyées, ${vus} réponses, ${rates} sans réponse, ${ok} trouvées sûrement, ${recale} points recalés, ${flous} lieux non situés.`);
}
export function splitCsv(line) { const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) { const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; }
  out.push(cur); return out; }
