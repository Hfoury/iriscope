// 8 déc 2026 (Hervé : « on comble le trou tout de suite ») : pour les 60 scènes nationales absentes ou quasi absentes
// (mesure diag-scenes), cherche le site officiel (Wikipédia fr → Wikidata P856, sinon lien externe de l'infobox) et la position
// de chaque ville (api-adresse). Ne publie rien : sortie JSON à relire avant d'écrire outils/liens-manuels.json.
const SCENES = [["Scène nationale de Bourg-en-Bresse", ["Bourg-en-Bresse"]], ["Hexagone", ["Meylan"]], ["Malraux", ["Chambéry"]], ["GRRRANIT", ["Belfort"]], ["La maison de la culture de Bourges", ["Bourges"]], ["acb", ["Bar-le-Duc"]], ["L'Artchipel", ["Basse-Terre"]], ["Le Manège Maubeuge", ["Maubeuge"]], ["Tandem", ["Douai", "Arras"]], ["Le Channel", ["Calais"]], ["Malakoff scène nationale", ["Malakoff"]], ["Tropiques Atrium", ["Fort-de-France"]], ["Tangram", ["Évreux"]], ["Le Trident", ["Cherbourg-en-Cotentin"]], ["Le Volcan", ["Le Havre"]], ["La Coursive", ["La Rochelle"]], ["Théâtre + Cinéma", ["Narbonne"]], ["Théâtre Molière - Sète", ["Sète"]], ["Scène nationale d'Albi-Tarn", ["Albi"]], ["Le Théâtre", ["Saint-Nazaire"]], ["Le Carré", ["Château-Gontier-sur-Mayenne"]], ["Le Grand R", ["La Roche-sur-Yon"]], ["Théâtre Durance", ["Château-Arnoux-Saint-Auban"]], ["Châteauvallon-Liberté", ["Toulon", "Ollioules"]], ["Les 2 Scènes", ["Besançon"]], ["MA", ["Montbéliard"]], ["L'Arc", ["Le Creusot"]], ["Le Théâtre", ["Mâcon"]], ["Le Quartz", ["Brest"]], ["Théâtre de Cornouaille", ["Quimper"]], ["La Halle aux Grains", ["Blois"]], ["La Comète", ["Châlons-en-Champagne"]], ["CCAM", ["Vandœuvre-lès-Nancy"]], ["Le Bateau feu", ["Dunkerque"]], ["Théâtre du Beauvaisis", ["Beauvais"]], ["Culture commune", ["Loos-en-Gohelle"]], ["MC93 - Maison de la culture de Seine-Saint-Denis", ["Bobigny"]], ["Le Parvis", ["Ibos"]], ["Théâtre La Passerelle", ["Gap"]], ["La Garance", ["Cavaillon"]], ["MC2: Maison de la Culture de Grenoble", ["Grenoble"]], ["La Comédie de Clermont-Ferrand", ["Clermont-Ferrand"]], ["Espace des arts", ["Chalon-sur-Saône"]], ["Le Manège", ["Reims"]], ["La Filature", ["Mulhouse"]], ["Le Phénix", ["Valenciennes"]], ["La Ferme du Buisson", ["Noisiel"]], ["Scène nationale de l'Essonne", ["Évry-Courcouronnes", "Ris-Orangis"]], ["Les Gémeaux", ["Sceaux"]], ["Dieppe scène nationale", ["Dieppe"]], ["Scène nationale du Sud-Aquitain", ["Bayonne", "Anglet", "Boucau", "Saint-Jean-de-Luz"]], ["Le Moulin du Roc", ["Niort"]], ["Les Quinconces & L'Espal", ["Le Mans"]], ["Bonlieu", ["Annecy"]], ["Le Carreau", ["Forbach"]], ["Théâtre-Sénart", ["Lieusaint"]], ["Points communs", ["Cergy", "Pontoise"]], ["Scène nationale 61", ["Alençon", "Flers", "Mortagne-au-Perche"]], ["Equinoxe", ["Châteauroux"]], ["Théâtre d’Orléans", ["Orléans"]]];
const UA = { 'user-agent': 'iriscope-diagnostic (contact@iriscope-app.fr)' };
const get = async (u, t = 'json') => { for (let k = 0; k < 3; k++) { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) }); if (r.status === 429) { await new Promise(z => setTimeout(z, 3000)); continue; } return r.ok ? (t === 'json' ? await r.json() : await r.text()) : null; } catch (e) { await new Promise(z => setTimeout(z, 1000)); } } return null; };
const out = [];
for (const [name, cities] of SCENES) {
  const r = { name, cities, site: '', page: '', coords: [] };
  const s = await get(`https://fr.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=3&srsearch=${encodeURIComponent(name + ' ' + cities[0] + ' scène nationale')}`);
  for (const h of ((s && s.query && s.query.search) || [])) {
    const pp = await get(`https://fr.wikipedia.org/w/api.php?action=query&prop=pageprops&format=json&titles=${encodeURIComponent(h.title)}`);
    const pg = pp && pp.query && Object.values(pp.query.pages)[0]; const qid = pg && pg.pageprops && pg.pageprops.wikibase_item;
    if (!qid) continue;
    const wd = await get(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`);
    const ent = wd && wd.entities && wd.entities[qid]; const site = ent && ent.claims && ent.claims.P856 && ent.claims.P856[0].mainsnak.datavalue && ent.claims.P856[0].mainsnak.datavalue.value;
    if (site) { r.site = site; r.page = h.title; break; }
    if (!r.page) r.page = h.title;
  }
  for (const c of cities) { const g = await get(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(c)}&type=municipality&limit=1`); const f = g && g.features && g.features[0];
    r.coords.push(f ? [c, +f.geometry.coordinates[1].toFixed(4), +f.geometry.coordinates[0].toFixed(4)] : [c, null, null]); }
  out.push(r); console.log(`${r.site ? 'SITE' : '----'} | ${name} | ${cities.join(' / ')} | ${r.site} | ${r.page} | ${r.coords.map(x => x.slice(1).join(',')).join(' ; ')}`);
}
console.log('JSON ' + JSON.stringify(out));
