// Diagnostic : télécharge le fichier des parkings de GéoDataMine, montre l'en-tête, des lignes d'exemple et des comptes. Ne publie rien.
import { execSync } from 'node:child_process';
import { writeFileSync, readFileSync, readdirSync } from 'node:fs';
const URL = 'https://geodatamine.fr/dump/parking_csv.zip';
const r = await fetch(URL, { headers: { 'User-Agent': 'IriScope-diag' } });
console.log('HTTP', r.status, r.headers.get('content-type'), r.headers.get('content-length'), r.headers.get('last-modified'));
if (!r.ok) process.exit(0);
writeFileSync('/tmp/p.zip', Buffer.from(await r.arrayBuffer()));
execSync('mkdir -p /tmp/p && unzip -oq /tmp/p.zip -d /tmp/p');
console.log(execSync('ls -la /tmp/p').toString());
for (const f of readdirSync('/tmp/p')) {
  if (!f.endsWith('.csv')) continue;
  const t = readFileSync('/tmp/p/' + f, 'utf8').split('\n');
  console.log(f, t.length, 'lignes');
  console.log(t.slice(0, 4).join('\n'));
}
