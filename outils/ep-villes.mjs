// 14 déc 2026 : liste des villes EasyPark publiée sur sa page d'aide « Où puis-je stationner ? » (trouvée par Hervé), rapprochée des communes. Ne publie rien.
const UA='IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const u='https://www.easypark.com/fr-fr/assistance/ou-stationner/ou-puis-je-stationner-ou-puis-je-stationner--18416522996252';
const h=await (await fetch(u,{headers:{'user-agent':UA,'accept-language':'fr'}})).text();
const t=h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&#x27;|&#39;/g,"'").replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/\s+/g,' ');
const i=t.indexOf('disponible en 2026 :');let body=t.slice(i+20);const end=body.search(/Cet article|Articles|Vous avez|Était-ce|Contactez/);if(end>0)body=body.slice(0,end);
console.log('BODY',body);
const names=body.split(/,|\s[A-Z]\s/).map(s=>s.trim()).filter(Boolean);
console.log('N',names.length);
const nz=x=>x.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
const all=await (await fetch('https://geo.api.gouv.fr/communes?fields=nom,code,population,codeDepartement',{headers:{'user-agent':UA}})).json();
const by={};for(const c of all){(by[nz(c.nom)]??=[]).push(c)}
for(const n of names){const c=n.replace(/\s*-\s*Ville$/,'').trim();const m=(by[nz(c)]||[]).sort((a,b)=>b.population-a.population).map(x=>[x.code,x.nom,x.codeDepartement,x.population]);console.log('@@ '+JSON.stringify({n,m}));}
