// Diagnostic (15 déc 2026) : retrouver l'adresse d'une salle par l'annuaire officiel des entreprises (open data, Licence Ouverte), département 974. Ne publie rien.
const SALLES = ['Burrito Bros', 'La Cerise', 'Ciné Cambaie', "L'île en lèr", 'Les Toiles Noires', 'le passage du chat blanc', 'La médiathèque du Sud Sauvage', 'Le Toit', 'Kaloubadia', 'Alidou Culture Bar', 'Le Café Domoun', 'Chez JP'];
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
for (const q of SALLES) {
  try {
    const r = await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(q)}&departement=974&per_page=5&limite_matching_etablissements=5`, { headers: { 'User-Agent': 'iriscope-sources/1.0' }, signal: AbortSignal.timeout(20000) });
    const j = await r.json();
    console.log(`\n=== ${q} | HTTP ${r.status} | ${j.total_results} résultats`);
    for (const e of (j.results || []).slice(0, 4)) {
      const m = (e.matching_etablissements || [])[0] || e.siege || {};
      console.log(`  ${e.nom_complet} | siren ${e.siren} | actif ${e.etat_administratif} | ${m.adresse || ''} | ${m.latitude || ''},${m.longitude || ''} | enseigne ${(m.liste_enseignes || []).join('/')}`);
    }
  } catch (x) { console.log(`=== ${q} ERREUR`, String(x.cause?.code || x)); }
  await new Promise(z => setTimeout(z, 1200));
}
