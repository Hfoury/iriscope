// Comparaison ponctuelle (2 déc 2026, demande d'Hervé) : actus locales des 7 derniers jours, Google Actualités RSS vs GDELT DOC 2.0,
// sur ses zones. Affiche le nombre d'articles, les journaux, et ce que l'un a sans l'autre. Ne publie rien (résultat dans le journal du run + artefact).
import fs from 'fs';
const ZONES = ['Châteauneuf-du-Faou', 'Châteaulin', 'Quimper', 'Baden', 'Troyes', 'Rennes', 'Carhaix-Plouguer', 'Albiès', 'Marseille', 'Cestas', 'Arcachon'];
const UA = { 'User-Agent': 'IriScope-comparaison/1.0' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
async function google(z) {
  const r = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(`"${z}" when:7d`)}&hl=fr&gl=FR&ceid=FR:fr`, { headers: UA });
  const x = await r.text();
  return [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => { const t = (m[1].match(/<title>([\s\S]*?)<\/title>/) || [])[1] || ''; const s = (m[1].match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '';
    return { title: t.replace(/ - [^-]+$/, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"'), src: s }; });
}
async function gdelt(z) {
  for (let k = 0; k < 3; k++) {
    const r = await fetch(`https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(`"${z}" sourcelang:french`)}&mode=artlist&format=json&maxrecords=250&timespan=7d`, { headers: UA });
    const t = await r.text();
    try { const j = JSON.parse(t); return (j.articles || []).map(a => ({ title: a.title, src: a.domain, url: a.url })); } catch (e) { await sleep(6000); }
  }
  return null;
}
const out = [];
for (const z of ZONES) {
  const g = await google(z).catch(() => null); await sleep(1500);
  const d = await gdelt(z).catch(() => null); await sleep(6000);
  const gk = new Set((g || []).map(x => norm(x.title).slice(0, 50))), dk = new Set((d || []).map(x => norm(x.title).slice(0, 50)));
  const both = [...gk].filter(k => dk.has(k)).length;
  const srcs = l => [...new Set((l || []).map(x => x.src))].slice(0, 12);
  const row = { zone: z, google: g ? g.length : 'erreur', gdelt: d ? d.length : 'erreur', communs: both, journauxGoogle: srcs(g), journauxGdelt: srcs(d), exGdelt: (d || []).slice(0, 4).map(x => `${x.title} (${x.src})`) };
  out.push(row);
  console.log(`\n=== ${z} : Google ${row.google} · GDELT ${row.gdelt} · communs ${both}`);
  console.log('  journaux Google :', row.journauxGoogle.join(', '));
  console.log('  journaux GDELT  :', row.journauxGdelt.join(', '));
  row.exGdelt.forEach(e => console.log('   - ' + e));
}
fs.writeFileSync('compare-actus.json', JSON.stringify(out, null, 1));
