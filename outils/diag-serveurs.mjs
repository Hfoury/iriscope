// État des serveurs utiles à IriScope (lancé à la main par diag-terrain.yml, input script=diag-serveurs.mjs). Ne publie rien.
const T = [
  ['Comptes et aide (Supabase)', 'https://xbkfaeagnegjmtjbxtbi.supabase.co/auth/v1/health', { apikey: 'x' }],
  ['Appli web (GitHub Pages)', 'https://hfoury.github.io/iriscope/'],
  ['Site iriscope-app.fr', 'https://iriscope-app.fr/'],
  ['Données de nuit (GitHub raw)', 'https://raw.githubusercontent.com/Hfoury/iriscope/parkings/parkings/index.json'],
  ['Notifications (ntfy)', 'https://ntfy.sh/v1/health'],
  ['Météo stores (MET Norway)', 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=48.39&lon=-4.49', { 'User-Agent': 'IriScope-diag/1.0 github.com/Hfoury' }],
  ['Météo (Open-Meteo)', 'https://api.open-meteo.com/v1/forecast?latitude=48.39&longitude=-4.49&current=temperature_2m'],
  ['Marées (Open-Meteo marine)', 'https://marine-api.open-meteo.com/v1/marine?latitude=48.3&longitude=-4.6&hourly=sea_level_height_msl&forecast_days=1'],
  ['Qualité de l\'air (Open-Meteo)', 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=48.39&longitude=-4.49&current=european_aqi'],
  ['Vigilance (MeteoAlarm)', 'https://feeds.meteoalarm.org/api/v1/warnings/feeds-france'],
  ['Communes (geo.api.gouv.fr)', 'https://geo.api.gouv.fr/communes?nom=Brest&limit=1'],
  ['Adresses (api-adresse)', 'https://api-adresse.data.gouv.fr/search/?q=Brest&limit=1'],
  ['Carburants (data.economie)', 'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records?limit=1'],
  ['Cartes IGN (Géoplateforme)', 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetCapabilities'],
  ['Lieux (Overpass principal)', 'https://overpass-api.de/api/status'],
  ['Lieux (Overpass kumi)', 'https://overpass.kumi.systems/api/status'],
  ['Lieux (Overpass private.coffee)', 'https://overpass.private.coffee/api/status'],
  ['Restrictions d\'eau (VigiEau)', 'https://api.vigieau.gouv.fr/api/zones?lon=-4.49&lat=48.39&profil=particulier'],
  ['Données data.gouv (tabular)', 'https://tabular-api.data.gouv.fr/api/resources/'],
  ['Transports (proxy transport.data.gouv)', 'https://proxy.transport.data.gouv.fr/'],
  ['Actus (Google News)', 'https://news.google.com/rss/search?q=Brest&hl=fr&gl=FR&ceid=FR:fr'],
  ['Sorties (OpenAgenda)', 'https://api.openagenda.com/v2/agendas?size=1'],
  ['Wikimedia (photos)', 'https://commons.wikimedia.org/w/api.php?action=query&meta=siteinfo&format=json'],
];
const rows = [];
for (const [nom, url, h] of T) {
  const t0 = Date.now();
  let st = '', ok = false;
  try {
    const r = await fetch(url, { headers: h || { 'User-Agent': 'IriScope-diag/1.0' }, signal: AbortSignal.timeout(20000) });
    st = String(r.status); ok = r.status < 500 && r.status !== 429;
    await r.arrayBuffer().catch(() => {});
  } catch (e) { st = (e && e.name === 'TimeoutError') ? 'délai dépassé' : String(e && (e.cause && e.cause.code || e.message)).slice(0, 40); }
  rows.push({ nom, st, ok, ms: Date.now() - t0 });
}
for (const r of rows) console.log(`${r.ok ? 'OK ' : 'KO '} ${String(r.ms).padStart(5)} ms  ${r.st.padEnd(14)} ${r.nom}`);
console.log('RESUME', JSON.stringify(rows));
