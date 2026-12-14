// 14 déc 2026 : lit la page de chaque ville sur paybyphone.fr/nos-villes (liste publiée par l'opérateur) et la rapproche des communes. Ne publie rien.
import fs from 'node:fs';
const UA='IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const get=(u,ms=20000)=>fetch(u,{headers:{'user-agent':UA},redirect:'follow',signal:AbortSignal.timeout(ms)});
const ent=s=>s.replace(/&#x27;|&#39;/g,"'").replace(/&amp;/g,'&').replace(/&nbsp;/g,' ');
const txt=h=>ent(h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ');
const nz=x=>x.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
const all=await (await get('https://geo.api.gouv.fr/communes?fields=nom,code,population,codeDepartement',60000)).json();
const by={};for(const c of all){(by[nz(c.nom)]??=[]).push(c)}
const slugs=JSON.parse(fs.readFileSync(new URL('./pbp-new.json',import.meta.url),'utf8'));
const q=[...slugs];
await Promise.all(Array.from({length:6},async()=>{while(q.length){const s=q.shift();const o={slug:s};try{const r=await get('https://www.paybyphone.fr/nos-villes/'+s);o.status=r.status;const h=await r.text();o.h1=txt((h.match(/<h1[\s\S]*?<\/h1>/i)||[''])[0]).trim();const t=txt(h);const i=t.search(/voirie|dans la rue|stationnement payant|horodateur|code (de )?zone|zone de stationnement/i);o.ex=i>=0?t.slice(Math.max(0,i-200),i+300):t.slice(1400,1900);o.fps=/FPS/.test(t);}catch(e){o.err=e.message}
 o.geo=(by[nz(s)]||[]).map(c=>[c.code,c.nom,c.codeDepartement,c.population]);console.log('@@ '+JSON.stringify(o));}}));
