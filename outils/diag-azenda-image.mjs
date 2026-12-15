// Diagnostic (15 déc 2026) : récupère UNE image d'Azenda (autorisée par Pierre le 15 déc) pour une maquette à lui montrer. Ne publie rien.
let b = null;
for (let k = 0; k < 5 && !b; k++) {
  try { const r = await fetch('https://azenda.re/wp-content/uploads/2026/07/maloya-1.webp', { headers: { 'User-Agent': 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)' }, signal: AbortSignal.timeout(30000) }); console.log('HTTP', r.status, r.headers.get('content-type')); if (r.ok) b = Buffer.from(await r.arrayBuffer()); } catch (e) { console.log('essai', k, String(e.cause?.code || e)); }
  if (!b) await new Promise(z => setTimeout(z, 5000 * (k + 1)));
}
try { const f = await fetch('https://azenda.re/feed/', { signal: AbortSignal.timeout(30000) }); console.log('FLUX HTTP', f.status); } catch (e) { console.log('FLUX', String(e.cause?.code || e)); }
if (!b) throw new Error('image illisible');
const s = b.toString('base64'); console.log('octets', b.length); for (let i = 0; i < s.length; i += 3000) console.log('B64 ' + s.slice(i, i + 3000));
