// Essai d'une source ouverte de agendas.mjs, sans rien publier : FORME = son identifiant (exemple : bordeaux).
import { AGENDAS } from './agendas.mjs';
const from = new Date().toISOString().slice(0, 10), to = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
const l = (await AGENDAS.find(a => a.id === (process.env.FORME || 'bordeaux')).lire(from, to)).filter(Boolean);
for (const e of l) console.log('SORTIE', JSON.stringify({ ...e, d: '' }));
console.log('TOTAL', l.length);
