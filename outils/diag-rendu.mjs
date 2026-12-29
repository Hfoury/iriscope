// Villes dont l'agenda est dessiné par un script (29 déc 2026) : ouvre la page avec Chrome puis cherche les cartes datées et les familles de fiches. Ne publie rien (« R| »).
import fs from 'node:fs';
import { pageRendue, liensCartes, dateDeCarte, LISTE, ent } from './mairies.mjs';
import { reperer, passe } from './politesse.mjs';
const codes = new Set(JSON.parse(fs.readFileSync(new URL('./essais/' + process.env.FORME, import.meta.url), 'utf8'))), file = LISTE.filter(l => !l.cle && codes.has(l.insee)), today = new Date().toISOString().slice(0, 10);
const J = /\b\d{1,2}(?:er)?\s+(?:janv|f[ée]vr|mars|d[ée]c)[a-zéû]*\.?|\b\d{1,2}[/.]\d{2}[/.](?:20)?2[67]|2027-0\d-\d\d/gi;
await reperer(file, 16);
await passe(file, { par: 4, max24: 1, max16: 2 }, async v => {
  const o = { insee: v.insee, nom: v.nom, agenda: v.agenda };
  try {
    const h = await pageRendue(v.agenda), c = liensCartes(h, v.agenda, today), net = h.replace(/<!--[\s\S]*?-->|<(script|style|svg|nav|footer|noscript|form|select)\b[\s\S]*?<\/\1>/gi, ' ');
    o.taille = h.length; o.cartes = c.length; o.aVenir = c.filter(x => x[3].e >= today).length; o.ex = c.slice(0, 5).map(x => [x[1].slice(-60), x[3].s, x[3].st]);
    o.dates = (ent(net.replace(/<[^>]+>/g, ' ')).match(J) || []).length;
    if (o.aVenir < 2 && o.dates > 2) { const i = net.search(/<h1/i); o.html = net.slice(Math.max(0, i)).replace(/\s(?:style|id|src|srcset|data-[\w-]+|aria-[\w-]+|width|height|alt|sizes|target|rel|loading)="[^"]*"/gi, '').replace(/\s+/g, ' ').slice(0, 9000); }
  } catch (e) { o.err = String(e.message).slice(0, 80); }
  console.log('R|' + JSON.stringify(o));
});
