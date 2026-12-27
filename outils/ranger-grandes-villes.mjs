// Range dans mairies-liste.json les villes que le relevé diag-grandes-villes.mjs a trouvées lisibles.
//   node outils/ranger-grandes-villes.mjs journal.txt   (les lignes « V| » du journal)
// Garde : une vraie famille de fiches (pas la racine du site), dont au moins une fiche d'essai a une date et un titre.
import fs from 'node:fs';
const F = new URL('./mairies-liste.json', import.meta.url), liste = JSON.parse(fs.readFileSync(F, 'utf8')), pris = new Set(liste.filter(l => !l.cle).map(l => l.insee));
let n = 0; const laissees = {};
for (const l of fs.readFileSync(process.argv[2], 'utf8').split('\n')) {
  if (!l.startsWith('V|')) continue;
  const v = JSON.parse(l.slice(2)), non = k => { laissees[k] = (laissees[k] || 0) + 1; };
  if (pris.has(v.insee)) continue;
  if (!/^lisible/.test(v.etat)) { non(v.etat); continue; }
  const bons = v.essais.filter(e => e.p.length && e.t && !/^(?:agenda|accueil|[ée]v[ée]nements?)$/i.test(e.t));
  if (!bons.length) { non('fiche sans titre ou sans date'); continue; }
  if (v.famille === '/' || !/agenda|ev[eè]n|event|manif|sorti|anim|spectacle|programm|rendez|fete/i.test(decodeURIComponent(v.famille))) { non(`famille douteuse`); console.log('douteuse', v.nom, v.famille, v.essais.map(e => e.t).join(' / ')); continue; }
  // La liste entière, sans les filtres laissés dans le lien ; page0 = ce site compte ses pages à partir de zéro (Drupal)
  const u = new URL(v.agenda), garde = [...u.searchParams].filter(([k]) => /^(?:id|rubrique|page_id)$/i.test(k));
  const agenda = u.origin + u.pathname + (garde.length ? '?' + new URLSearchParams(garde) : '');
  liste.push({ insee: v.insee, nom: v.nom, site: v.site, forme: 'fiches', agenda, liens: v.famille, ...(v.modele === 'drupal' ? { page0: true } : {}) });
  pris.add(v.insee); n++;
}
fs.writeFileSync(F, JSON.stringify(liste, null, 1).replace(/^ +/gm, '') + '\n');
console.log(n, 'villes rangées, liste à', liste.length, JSON.stringify(laissees));
