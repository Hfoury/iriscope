// Essai d'une source ouverte de agendas.mjs, sans rien publier : FORME = son identifiant (exemple : bordeaux).
import { AGENDAS } from './agendas.mjs';
const from = new Date().toISOString().slice(0, 10), to = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
const l = (await AGENDAS.find(a => a.id === (process.env.FORME || 'bordeaux')).lire(from, to)).filter(Boolean);
for (const e of l) console.log('SORTIE', JSON.stringify({ ...e, d: '' }));
console.log('TOTAL', l.length);
// Un lien construit doit mener à la bonne page : trois sont ouverts pour le vérifier
for (const e of l.filter(x => x.u).slice(0, 3)) { const r = await fetch(e.u, { redirect: 'follow' }).catch(x => ({ status: x.message })); const h = r.text ? await r.text() : ''; console.log('LIEN', r.status, r.url, (h.match(/<title[^>]*>([^<]*)/) || [])[1], '|', e.t); }
