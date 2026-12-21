// Sonde 2 (21 déc 2026) : liste des fichiers du transfert. Ne publie rien.
const ID = '01a29a46-e9dc-7737-b919-33cee26ff1b2';
const H = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126 Safari/537.36', Accept: 'application/json, text/html, */*' };
const B = 'https://www.swisstransfer.com';
const r0 = await fetch(`${B}/dl/${ID}`, { headers: H });
const cookies = (r0.headers.getSetCookie ? r0.headers.getSetCookie() : []).map(c => c.split(';')[0]);
console.log('COOKIES', cookies.map(c => c.split('=')[0]).join(','));
const page = await r0.text();
const dp = (page.match(/data-page="([^"]+)"/) || [])[1];
if (dp) { const t = dp.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'"); for (let o = 0; o < Math.min(t.length, 12000); o += 3000) console.log('PAGE', t.slice(o, o + 3000)); }
else console.log('PAGE-BRUTE', page.replace(/\s+/g, ' ').slice(0, 3000));
const xsrf = decodeURIComponent((cookies.find(c => c.startsWith('XSRF-TOKEN=')) || '').slice(11));
const HC = { ...H, Accept: 'application/json', Cookie: cookies.join('; '), 'X-XSRF-TOKEN': xsrf, 'X-Requested-With': 'XMLHttpRequest', Referer: `${B}/dl/${ID}`, Origin: B };
const vu = async (u, o = {}) => { try { const r = await fetch(u, { headers: HC, ...o }); const t = await r.text(); console.log('SONDE', o.method || 'GET', r.status, r.headers.get('content-type'), u, '|', t.slice(0, 2500).replace(/\s+/g, ' ')); } catch (e) { console.log('SONDE ERR', u, e.message); } };
await vu(`${B}/api/1/links/${ID}`);
await vu(`${B}/api/1/links/${ID}/files`);
await vu(`${B}/api/1/links/${ID}/session`, { method: 'POST', headers: { ...HC, 'Content-Type': 'application/json' }, body: '{}' });
await vu(`${B}/api/1/links/${ID}/files`);
const js = await (await fetch(`${B}/build/assets/use-transfer-downloads-BTwoSebT.js`, { headers: H })).text();
for (const m of js.matchAll(/api\/1\/links/g)) console.log('CODE', js.slice(Math.max(0, m.index - 700), m.index + 900).replace(/\s+/g, ' '));
