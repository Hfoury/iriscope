// Vérifie les pages sources d'un relevé (ref-herve.json) : la page répond-elle, cite-t-elle la ville et l'appli ?
import fs from 'node:fs';
const UA='IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const [from='0',cnt='300',file='ref-herve.json']=process.argv.slice(2);
const L=JSON.parse(fs.readFileSync(new URL('./'+file,import.meta.url))).slice(+from,+from+ +cnt);
const nz=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const cache={};
const get=u=>cache[u]??=(async()=>{try{const r=await fetch(u,{headers:{'user-agent':UA,'accept-language':'fr'},redirect:'follow',signal:AbortSignal.timeout(20000)});const ct=r.headers.get('content-type')||'';return [r.status,/pdf/.test(ct)?'[pdf]':await r.text()]}catch(e){return [0,String(e).slice(0,60)]}})();
let i=0;await Promise.all(Array.from({length:6},async()=>{while(i<L.length){const o=L[i++];if(!o.u){console.log('@@',JSON.stringify({i:o.i,s:-1}));continue}
  const [s,h]=await get(o.u);const t=nz(h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' '));
  console.log('@@',JSON.stringify({i:o.i,s,pdf:h==='[pdf]'||undefined,v:s===200&&t.includes(nz(o.v)),k:s===200?o.k.filter(k=>t.includes(nz(k))):[],n:t.length}));await new Promise(r=>setTimeout(r,250))}}));
console.log('FIN');
