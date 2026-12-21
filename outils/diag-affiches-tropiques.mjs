// Diagnostic (21 déc 2026) : récupère les affiches de janvier envoyées par Tropiques Atrium
// (lien de transfert de leur mail du 21 déc). Ne publie rien : les images réduites sortent dans le journal.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ID = '01a29a46-e9dc-7737-b919-33cee26ff1b2';
const UA = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) iriscope-sources/1.0' };
const r = await fetch(`https://www.swisstransfer.com/api/links/${ID}`, { headers: UA });
console.log('LIEN', r.status);
const j = await r.json();
const d = j.data || {};
const files = (d.container && d.container.files) || [];
console.log('INFO', JSON.stringify({ host: d.downloadHost, expire: d.expiredDate || (d.container && d.container.expiredDate), mdp: d.container && d.container.needPassword, n: files.length }));
for (const f of files) console.log('FICHIER', f.fileName, f.fileSizeInBytes);

const dir = '/tmp/affiches'; mkdirSync(dir + '/brut', { recursive: true }); mkdirSync(dir + '/zip', { recursive: true });
const images = [];
let i = 0;
for (const f of files) {
  i++;
  const ext = (String(f.fileName).match(/\.([A-Za-z0-9]{2,5})$/) || [, 'bin'])[1].toLowerCase();
  const res = await fetch(`https://${d.downloadHost}/api/download/${d.linkUUID}/${f.UUID}`, { headers: UA });
  if (!res.ok) { console.log('ECHEC', f.fileName, res.status); continue; }
  const p = join(dir, 'brut', `f${i}.${ext}`);
  writeFileSync(p, Buffer.from(await res.arrayBuffer()));
  if (ext === 'zip') {
    const out = join(dir, 'zip', `z${i}`);
    try { execFileSync('unzip', ['-o', '-q', p, '-d', out]); } catch (e) { console.log('ZIP', f.fileName, String(e.message).slice(0, 200)); }
    const marche = (x) => { for (const n of readdirSync(x)) { const q = join(x, n); if (statSync(q).isDirectory()) marche(q); else images.push({ nom: n, p: q }); } };
    try { marche(out); } catch (e) {}
  } else images.push({ nom: f.fileName, p });
}
let k = 0;
for (const im of images) {
  k++;
  if (!/\.(jpe?g|png|webp|gif|tiff?|pdf)$/i.test(im.nom) || /^\._|__MACOSX/.test(im.p)) { console.log('AUTRE', im.nom, statSync(im.p).size); continue; }
  const out = join(dir, `a${k}.jpg`);
  try {
    execFileSync('convert', [im.p + '[0]', '-auto-orient', '-resize', '1000x1000>', '-background', 'white', '-flatten', '-strip', '-quality', '82', out]);
    console.log('IMAGE-DEBUT', JSON.stringify(im.nom));
    const b = readFileSync(out).toString('base64');
    for (let o = 0; o < b.length; o += 20000) console.log('B64 ' + b.slice(o, o + 20000));
    console.log('IMAGE-FIN', JSON.stringify(im.nom));
  } catch (e) { console.log('CONVERSION', im.nom, String(e.message).slice(0, 300)); }
}
console.log('TOTAL', images.length);
