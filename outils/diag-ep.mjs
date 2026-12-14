const UA='IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const u='https://www.easypark.com/fr-fr/assistance/ou-stationner/ou-puis-je-stationner-ou-puis-je-stationner--18416522996252';
const r=await fetch(u,{headers:{'user-agent':UA,'accept-language':'fr'},redirect:'follow'});const h=await r.text();
console.log('STATUS',r.status,h.length);
const t=h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<\/(li|p|tr|td|h\d)>/gi,' ¶ ').replace(/<[^>]+>/g,' ').replace(/&#x27;|&#39;/g,"'").replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/\s+/g,' ');
console.log('TXT',t);
