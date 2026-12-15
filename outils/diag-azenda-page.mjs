// Diagnostic (15 déc 2026) : lecteur complet des pages (lent, 6 pages neuves au plus) avec adresse des salles. Ne publie rien.
import { lireAvecPages } from './azenda.mjs';
const today = new Date().toISOString().slice(0, 10), to = new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10);
const evs = await lireAvecPages(today, to, { maxPages: 12, log: console.log });
for (const e of evs) console.log(`OK  ${e.t} | ${e.p.map(x => `${x.s} ${x.st}`).join('; ')} | ${e.c} | ${e.a} | ${e.lat},${e.lon} | ${e.i ? 'AFFICHE' : 'sans image'}`);
console.log('TOTAL', evs.length);
import { adresseSalle } from './azenda.mjs';
for (const n of ['Burrito Bros', 'Ciné Cambaie', 'Les Toiles Noires', 'Le Café Domoun', 'La Cerise']) console.log('SALLE', n, JSON.stringify(await adresseSalle(n)));
