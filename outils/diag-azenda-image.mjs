// Diagnostic (15 déc 2026) : récupère UNE image d'Azenda (autorisée par Pierre le 15 déc) pour une maquette à lui montrer. Ne publie rien.
const r = await fetch('https://azenda.re/wp-content/uploads/2026/07/maloya-1.webp', { headers: { 'User-Agent': 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)' } });
const b = Buffer.from(await r.arrayBuffer());
console.log('HTTP', r.status, r.headers.get('content-type'), b.length);
const s = b.toString('base64'); for (let i = 0; i < s.length; i += 3000) console.log('B64 ' + s.slice(i, i + 3000));
