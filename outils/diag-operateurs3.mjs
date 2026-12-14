const UA='IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const get=(u,ms=20000)=>fetch(u,{headers:{'user-agent':UA},redirect:'follow',signal:AbortSignal.timeout(ms)});
const txt=h=>h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&#x27;/g,"'").replace(/\s+/g,' ');
for(const u of ['https://www.easypark.com/fr-fr/ou-se-garer','https://www.easypark.com/fr-fr/ou-se-garer/parking','https://www.prestopark.com/','https://www.prestopark.com/fr','https://www.prestopark.com/villes','https://www.prestopark.com/fr/villes']){
 try{const r=await get(u);const h=await r.text();const links=[...new Set([...h.matchAll(/href=["']([^"']+)["']/g)].map(a=>a[1]).filter(x=>/ville|city|cities|ou-se-garer\/|garer-a|stationnement-a/i.test(x)))];console.log('PAGE',u,r.status,h.length,'LINKS',links.length,links.slice(0,60).join(' '));console.log('TXT',txt(h).slice(0,1500));}catch(e){console.log('ERR',u,e.message)}}
