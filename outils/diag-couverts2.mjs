// Diagnostic : contenu d'une page de parking par exploitant (JSON-LD, coordonnées, adresse, paiement)
const UA='IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const get=async u=>{try{const r=await fetch(u,{headers:{'user-agent':UA,'accept-language':'fr'},redirect:'follow',signal:AbortSignal.timeout(20000)});return [r.status,await r.text()]}catch(e){return [0,String(e)]}};
const locs=async u=>[...(await get(u))[1].matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m=>m[1].replace(/&amp;/g,'&'));
const ind=(await locs('https://www.indigoneo.fr/sitemap-links-fr.xml')).filter(u=>/\/fr\/parkings\//.test(u));
const qp=(await locs('https://www.q-park.fr/sitemap-FR.fr-FR.xml')).filter(u=>/\/fr-fr\/villes\//.test(u));
const sa=(await locs('https://www.saemes.fr/sitemap.xml')).filter(u=>/\/fr\/parking\//.test(u));
const pa=(await locs('https://www.parcus.com/parking-sitemap.xml')).filter(u=>!/\/(en|de)\//.test(u));
console.log('COUNTS indigo',ind.length,'qpark',qp.length,'saemes',sa.length,'parcus',pa.length);
const depth={};for(const u of qp){const d=u.replace(/\/$/,'').split('/').length;depth[d]=(depth[d]||0)+1}console.log('QP depth',JSON.stringify(depth));
console.log('QP ex',qp.filter((u,i)=>i%200==0).join(' '));
const deep=qp.filter(u=>u.replace(/\/$/,'').split('/').length>=7);
for(const u of [ind[0],ind[400],deep[0],deep[500],sa[0],pa[0]].filter(Boolean)){
  const [s,h]=await get(u);
  console.log('\nPAGE',s,u,h.length);
  for(const m of h.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) console.log(' LD',m[1].replace(/\s+/g,' ').slice(0,700));
  const ll=h.match(/"?(lat(itude)?)"?\s*[:=]\s*"?(-?\d+\.\d+)[\s\S]{0,60}?"?(lng|lon(gitude)?)"?\s*[:=]\s*"?(-?\d+\.\d+)/i);console.log(' LL',ll&&ll[0].slice(0,120));
  const t=h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&#x27;|&#39;/g,"'").replace(/&amp;/g,'&').replace(/\s+/g,' ');
  for(const k of ['appli','application','Indigo Neo','paiement','Payer','hauteur','Hauteur','adresse','Adresse']){const i=t.indexOf(k);if(i>=0)console.log(' T['+k+']',t.slice(Math.max(0,i-80),i+160))}
}
