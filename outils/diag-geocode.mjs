// Diagnostic : géocode une adresse (BAN) et affiche les coordonnées ; ne publie rien.
const q = process.env.ADRESSE || 'Place Marcel Beaufour 27200 Vernon';
for (const u of [`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(q)}&limit=3`,
                 `https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(q)}&limit=3`]) {
  try { const r = await fetch(u); const j = await r.json();
    console.log(u.slice(0, 40), (j.features || []).map(f => [f.properties.label, f.geometry.coordinates.reverse().join(',')])); }
  catch (e) { console.log('erreur', u.slice(0, 40), e.message); }
}
