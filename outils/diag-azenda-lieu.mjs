// Diagnostic (17 déc 2026) : structure d'une page « lieux » d'Azenda (accord écrit de Pierre du 17 déc : lire l'adresse des salles). Ne publie rien.
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
for (const u of ['https://azenda.re/lieux/le-toit/', 'https://azenda.re/ouest/jardin-deden/', 'https://azenda.re/lieux/la-mediatheque-du-sud-sauvage/']) {
  const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }); const h = await r.text();
  console.log(`\n=========== ${u} HTTP ${r.status} ${h.length}`);
  for (const m of h.matchAll(/<script[^>]+ld\+json[^>]*>([\s\S]*?)<\/script>/g)) console.log('LDJSON', m[1].replace(/\s+/g, ' ').slice(0, 800));
  for (const k of ['adresse', 'Adresse', 'address', '974', 'maps.google', 'google.com/maps', 'data-lat', 'latitude', 'map']) {
    let i = h.indexOf(k, 150000), n = 0; while (i >= 0 && n < 2) { n++; console.log(`--- ${k} @${i}: ` + h.slice(Math.max(0, i - 250), i + 350).replace(/\s+/g, ' ')); i = h.indexOf(k, i + 400); }
  }
  await new Promise(z => setTimeout(z, 2500));
}
