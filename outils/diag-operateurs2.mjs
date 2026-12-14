const UA='IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const get=(u,ms=20000)=>fetch(u,{headers:{'user-agent':UA},redirect:'follow',signal:AbortSignal.timeout(ms)});
const txt=h=>h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
const pm=await (await get('https://www.paybyphone.fr/sitemap.xml')).text();
const pl=[...pm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(a=>a[1]);
console.log('PBPALL',JSON.stringify(pl));
for(const u of ['https://www.paybyphone.fr/nos-villes','https://www.paybyphone.fr/entreprises/carte-villes-pbp-interactive']){const h=await (await get(u)).text();console.log('PAGE',u,h.length,txt(h).slice(0,3000));console.log('JSONHINT',(h.match(/https?:[^"' ]+\.(json|geojson|csv)/g)||[]).slice(0,10).join(' '));}
const em=await (await get('https://www.easypark.com/sitemap.xml')).text();
const el=[...em.matchAll(/<loc>([^<]+)<\/loc>/g)].map(a=>a[1]).filter(u=>/\/fr-fr\//.test(u)&&!/assistance|help|blog|news/.test(u));
console.log('EPFR',el.length,JSON.stringify(el.slice(0,300)));
const ih=await (await get('https://www.indigoneo.fr/fr/parking-cities')).text();console.log('INDIGO',txt(ih).slice(0,2500));
