// Diagnostic (15 déc 2026) : structure des pages d'article Azenda (accord écrit de Pierre du 15 déc : date, heure, lieu, image). Ne publie rien.
import { lireFlux } from './azenda.mjs';
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const items = await lireFlux(new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 10), 3);
console.log('articles', items.length);
const pick = [items[0], items[3], items[9], items[15], items[22]].filter(Boolean);
for (const a of pick) {
  const r = await fetch(a.lien, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
  const h = await r.text();
  console.log(`\n=========== ${a.titre} | ${a.lien} | HTTP ${r.status} | ${h.length} car.`);
  for (const m of h.matchAll(/<meta[^>]+(?:property|name)="(og:[^"]+|article:[^"]+|twitter:image)"[^>]*>/g)) console.log('META', m[0].slice(0, 300));
  for (const m of h.matchAll(/<script[^>]+ld\+json[^>]*>([\s\S]*?)<\/script>/g)) console.log('LDJSON', m[1].replace(/\s+/g, ' ').slice(0, 1500));
  const cls = new Set(); for (const m of h.matchAll(/class="([^"]*(?:event|date|location|lieu|venue|price|tarif|horaire)[^"]*)"/gi)) cls.add(m[1]);
  console.log('CLASSES', [...cls].slice(0, 60).join(' || '));
  for (const k of ['event-date', 'location']) {
    let i = -1, n = 0;
    while ((i = h.indexOf(k, i + 1)) >= 0 && n < 3) { n++; console.log(`--- ${k} @${i}\n` + h.slice(Math.max(0, i - 300), i + 900).replace(/\s+/g, ' ')); }
  }
  await new Promise(z => setTimeout(z, 2000));
}
