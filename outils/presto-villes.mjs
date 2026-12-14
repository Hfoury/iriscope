// 14 déc 2026 : villes PrestoPark avec paiement mobile (liste publiée par l'opérateur sur prestopark.com/cities), rapprochées des communes par leurs coordonnées. Ne publie rien.
const UA='IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const get=(u,ms=30000)=>fetch(u,{headers:{'user-agent':UA,'accept-language':'fr'},signal:AbortSignal.timeout(ms)});
const h=await (await get('https://www.prestopark.com/cities')).text();
const out=[];
for(const m of h.matchAll(/PP_CITIES\.push\(\{([\s\S]*?)\}\);/g)){const b=m[1];const g=k=>(b.match(new RegExp(k+':\\s*"([^"]*)"'))||[])[1];const n=k=>+((b.match(new RegExp(k+':\\s*(-?[\\d.]+)'))||[])[1]);
 const sv=[...b.matchAll(/name:\s*"([^"]+)"/g)].map(a=>a[1]);const sup=(b.match(/supports:\s*\[([^\]]*)\]/)||[])[1]||'';
 out.push({value:g('value'),label:g('label'),country:g('country'),lat:n('lat'),lng:n('lng'),services:sv,supports:sup.replace(/"/g,'')});}
console.log('TOTAL',out.length,'FR',out.filter(c=>c.country==='fr').length);
const fr=out.filter(c=>c.country==='fr'&&c.services.includes('mobile-payment'));
console.log('FR_MOBILE',fr.length);
for(const c of fr){try{const r=await (await get(`https://geo.api.gouv.fr/communes?lat=${c.lat}&lon=${c.lng}&fields=nom,code,codeDepartement,population`)).json();c.geo=r.map(x=>[x.code,x.nom,x.codeDepartement,x.population]);}catch(e){c.err=e.message}console.log('@@ '+JSON.stringify(c));}
console.log('AUTRES_FR',JSON.stringify(out.filter(c=>c.country==='fr'&&!c.services.includes('mobile-payment')).map(c=>[c.label,c.services.join('+')])));
