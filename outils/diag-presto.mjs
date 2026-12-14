const UA='IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const get=(u,ms=30000)=>fetch(u,{headers:{'user-agent':UA,'accept-language':'fr'},redirect:'follow',signal:AbortSignal.timeout(ms)});
const r0=await get('https://www.prestopark.com/robots.txt');console.log('ROBOTS',r0.status,(await r0.text()).slice(0,500).replace(/\n/g,' | '));
const r=await get('https://www.prestopark.com/cities');const h=await r.text();console.log('LEN',r.status,h.length);
console.log('JSON',(h.match(/(\/api\/[^"' ]+|https?:[^"' ]+\.json)/g)||[]).slice(0,20).join(' '));
const t=h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' | ').replace(/&#x27;|&#39;/g,"'").replace(/&amp;/g,'&').replace(/(\s*\|\s*)+/g,' | ');
console.log('TXT',t.slice(0,12000));
const e=await get('https://www.easypark.com/fr-fr/villes-et-operateurs');const eh=await e.text();console.log('EP',e.status,eh.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,1500));
