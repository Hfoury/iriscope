// Sonde (21 déc 2026) : où le service de transfert range la liste des fichiers. Ne publie rien.
const ID = '01a29a46-e9dc-7737-b919-33cee26ff1b2';
const H = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126 Safari/537.36', Accept: 'application/json, text/html, */*' };
const B = 'https://www.swisstransfer.com';
const vu = async (u, o = {}) => { try { const r = await fetch(u, { headers: H, ...o }); const t = await r.text(); console.log('SONDE', r.status, r.headers.get('content-type'), u, '|', t.slice(0, 500).replace(/\s+/g, ' ')); return t; } catch (e) { console.log('SONDE ERR', u, e.message); return ''; } };
const page = await vu(`${B}/dl/${ID}`);
for (const p of [`/api/links/${ID}`, `/api/link/${ID}`, `/api/v1/links/${ID}`, `/api/transfers/${ID}`, `/api/v1/transfers/${ID}`, `/api/2/links/${ID}`, `/api/dl/${ID}`, `/d/${ID}`]) await vu(B + p);
const srcs = [...page.matchAll(/(?:src|href)="([^"]+\.js[^"]*)"/g)].map(m => m[1]);
console.log('SCRIPTS', srcs.join(' '));
for (const s of srcs.slice(0, 12)) {
  const u = s.startsWith('http') ? s : B + (s.startsWith('/') ? s : '/' + s);
  try {
    const t = await (await fetch(u, { headers: H })).text();
    const set = new Set();
    for (const m of t.matchAll(/["'`]([^"'`\s]{0,60}(?:api\/|\/links?\/|\/transfers?|download)[^"'`\s]{0,80})["'`]/g)) set.add(m[1]);
    console.log('JS', u, t.length, [...set].slice(0, 120).join(' ; '));
  } catch (e) { console.log('JS ERR', u, e.message); }
}
