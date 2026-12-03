// Essai complet du robot des drones dans le CI, sans rien publier.
import { execFileSync } from 'node:child_process';
execFileSync('node', ['outils/drones.mjs', '/tmp/dr'], { stdio: 'inherit' });
console.log(execFileSync('bash', ['-c', 'ls /tmp/dr | wc -l; du -sh /tmp/dr; ls -S /tmp/dr | head -3; for f in $(ls -S /tmp/dr | head -1) 68_-18.json 193_-18.json; do [ -f /tmp/dr/$f ] && ls -la /tmp/dr/$f; done; cat /tmp/dr/index.json']).toString());
