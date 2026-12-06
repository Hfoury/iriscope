// BRANCHE diag-parkings SEULEMENT (6 déc 2026) : lance par le workflow diag-actus.yml (déjà sur main, manuel, sans écriture)
// le diagnostic parkings OSM sur tous les extraits Geofabrik. L'original est outils/compare-actus.mjs.orig.
import { execSync, spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
const REF = process.env.GITHUB_REF_NAME || '';
if (/irve/.test(REF)) {
  // branche diag-parkings-irve : robot IRVE, tuiles en artefact (compare-actus.json = { stats, files })
  const { stats } = await import('./irve.mjs');
  const { readdirSync } = await import('node:fs'); const files = {};
  for (const f of readdirSync('sortie/irve')) files[f] = readFileSync('sortie/irve/' + f, 'utf8');
  writeFileSync('compare-actus.json', JSON.stringify({ stats, files })); console.log('artefact : ' + Object.keys(files).length + ' fichiers');
  process.exit(0);
}
if (/-ra$/.test(REF)) {
  // branche diag-parkings-ra : Rhône-Alpes département par département (extraits openstreetmap.fr), repli Geofabrik entier
  execSync('sudo apt-get install -y -qq osmium-tool >/dev/null 2>&1 || true; pip install -q "requests>=2.32,<3" "osmium>=4.0,<5"; mkdir -p /tmp/pk', { stdio: 'inherit', shell: '/bin/bash' });
  const DEP = ['ain', 'ardeche', 'drome', 'isere', 'loire', 'rhone', 'savoie', 'haute_savoie'];
  const one = d => new Promise(res => { const c = spawn('bash', ['-c', `set -o pipefail; cd /tmp/pk && curl -sfL --retry 3 -m 500 -o ${d}.pbf https://download.openstreetmap.fr/extracts/europe/france/rhone_alpes/${d}.osm.pbf && osmium tags-filter ${d}.pbf nwr/amenity=parking nwr/amenity=charging_station nwr/barrier=height_restrictor -o ${d}.f.pbf --overwrite && python3 ${process.cwd()}/outils/diag-parkings-osm.py /tmp/pk/${d}.f.pbf /tmp/pk/ra_${d}.json`]); let o = ''; c.stdout.on('data', x => o += x); c.stderr.on('data', x => o += x); c.on('close', code => { console.log(`\n##### rhone-alpes/${d} code ${code}\n` + o.slice(0, 4000)); res(code); }); });
  const q = [...DEP]; await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) await one(q.shift()); }));
  const tot = {}; for (const d of DEP) { const f = `/tmp/pk/ra_${d}.json`; if (!existsSync(f)) continue; const j = JSON.parse(readFileSync(f)); for (const k in j.stats) tot[k] = (tot[k] || 0) + j.stats[k]; }
  console.log('\n##### TOTAL RHONE-ALPES', JSON.stringify(tot)); process.exit(0);
}
const P = ['europe/france/bretagne', 'europe/france/aquitaine', 'europe/france/midi-pyrenees', 'europe/france/provence-alpes-cote-d-azur', 'europe/france/champagne-ardenne', 'europe/france/basse-normandie', 'europe/france/haute-normandie', 'europe/france/pays-de-la-loire', 'europe/france/poitou-charentes', 'europe/france/nord-pas-de-calais', 'europe/france/picardie', 'europe/france/languedoc-roussillon', 'europe/france/corse', 'europe/france/ile-de-france', 'europe/france/rhone-alpes', 'europe/france/alsace', 'europe/france/auvergne', 'europe/france/bourgogne', 'europe/france/centre', 'europe/france/franche-comte', 'europe/france/limousin', 'europe/france/lorraine',
  'europe/france/reunion', 'europe/france/guadeloupe', 'europe/france/martinique', 'europe/france/guyane', 'europe/france/mayotte', 'europe/andorra', 'europe/guernsey-jersey', 'australia-oceania/new-caledonia', 'australia-oceania/polynesie-francaise', 'australia-oceania/wallis-et-futuna'];
const DONE = ['europe/france/pays-de-la-loire','europe/france/ile-de-france','europe/france/limousin','europe/guernsey-jersey','europe/france/bretagne','europe/france/reunion','europe/france/guadeloupe','europe/france/martinique','europe/france/guyane','europe/france/mayotte','europe/andorra','australia-oceania/new-caledonia','australia-oceania/polynesie-francaise','australia-oceania/wallis-et-futuna','europe/france/lorraine','europe/france/franche-comte','europe/france/picardie','europe/france/bourgogne','europe/france/nord-pas-de-calais','europe/france/auvergne','europe/france/alsace','europe/france/midi-pyrenees', 'europe/france/provence-alpes-cote-d-azur', 'europe/france/champagne-ardenne', 'europe/france/basse-normandie', 'europe/france/aquitaine', 'europe/france/haute-normandie'];
const REST = P.filter(x => !DONE.includes(x)); const B = +(process.env.GITHUB_REF_NAME || '').replace(/\D+/g, '') || 0; // branches diag-parkings-1 à -8
P.length = 0; REST.forEach((x, i) => { if (i % 5 === B - 1) P.push(x); }); console.log('lot', B, P.join(' '));
const sh = c => execSync(c, { stdio: 'inherit', shell: '/bin/bash' });
sh('sudo apt-get install -y -qq osmium-tool >/dev/null 2>&1 || true; pip install -q "requests>=2.32,<3" "osmium>=4.0,<5"; mkdir -p /tmp/pk; which osmium');
const runOne = p => new Promise(res => {
  const n = p.replace(/\//g, '_'); const t0 = Date.now();
  const c = spawn('bash', ['-c', `set -o pipefail; cd /tmp/pk && curl -sfL --retry 3 -m 600 -o ${n}.pbf https://download.geofabrik.de/${p}-latest.osm.pbf && osmium tags-filter ${n}.pbf nwr/amenity=parking nwr/amenity=charging_station nwr/barrier=height_restrictor -o ${n}.f.pbf --overwrite && rm ${n}.pbf && python3 ${process.cwd()}/outils/diag-parkings-osm.py /tmp/pk/${n}.f.pbf /tmp/pk/${n}.json`]);
  let out = ''; c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d);
  c.on('close', code => { console.log(`\n##### ${p} (code ${code}, ${Math.round((Date.now() - t0) / 1000)} s)\n${out.slice(0, 9000)}`); res(code); });
});
const q = [...P]; await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) await runOne(q.shift()); }));
const agg = {}; const tot = {};
for (const p of P) { const f = `/tmp/pk/${p.replace(/\//g, '_')}.json`; if (!existsSync(f)) { agg[p] = null; continue; } const j = JSON.parse(readFileSync(f)); agg[p] = j; for (const k in j.stats) tot[k] = (tot[k] || 0) + j.stats[k]; tot.flood = (tot.flood || 0) + j.flood.length; tot.gabarit_lieux = (tot.gabarit_lieux || 0) + j.gabarit.length; }
console.log('\n##### TOTAL', JSON.stringify(tot));
writeFileSync('compare-actus.json', JSON.stringify(agg));
