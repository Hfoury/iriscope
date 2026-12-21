// Diagnostic (21 déc 2026) : lecteur de Tropiques Atrium, 12 pages au plus. Ne publie rien.
import { lireTropiques } from './tropiques.mjs';
const today = new Date().toISOString().slice(0, 10), to = new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10);
const evs = await lireTropiques(today, to, { maxPages: 40, log: console.log });
for (const e of evs) console.log(`OK  ${e.t} | ${e.p.map(x => `${x.s}${x.e !== x.s ? '→' + x.e : ''} ${x.st}${x.et ? '-' + x.et : ''}`).join('; ')} | ${e.n} | ${e.k.join(', ')} | ${e.u} | ${e.i || 'sans affiche'}`);
console.log('TOTAL', evs.length);

// où est le lien de billetterie dans une fiche ?
const h = await (await fetch('https://tropiques-atrium.fr/scene-nationale/events/musique-raul-paz/', { headers: { 'User-Agent': 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)' } })).text();
for (const m of h.matchAll(/billetterie/gi)) console.log('BIL', h.slice(Math.max(0, m.index - 90), m.index + 110).replace(/\s+/g, ' '));
