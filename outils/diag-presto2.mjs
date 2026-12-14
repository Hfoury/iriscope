const UA='IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const h=await (await fetch('https://www.prestopark.com/cities',{headers:{'user-agent':UA,'accept-language':'fr'}})).text();
for(const k of ['Quiberon','Agen','Megève','Rodez']){const i=h.indexOf(k);console.log('AT',k,i,i>=0?h.slice(Math.max(0,i-400),i+400).replace(/\s+/g,' '):'');}
const m=h.match(/var\s+\w+\s*=\s*\[\s*\{[\s\S]{0,300}/g);console.log('VARS',(m||[]).map(x=>x.slice(0,200)).join(' ### '));
