import { adresseSalle } from './azenda.mjs';
for (const n of ['Burrito Bros', 'Ciné Cambaie', 'La Cerise']) console.log('SALLE', n, JSON.stringify(await adresseSalle(n)));
