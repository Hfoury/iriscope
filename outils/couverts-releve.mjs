// Relevé des parkings couverts publiés par les exploitants (Indigo, Q-Park, Parcus)
// usage : couverts-releve.mjs <indigo|qpark|parcus> <début> <nombre>
const UA='IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const [op,from='0',cnt='400']=process.argv.slice(2);
const get=async u=>{try{const r=await fetch(u,{headers:{'user-agent':UA,'accept-language':'fr'},redirect:'follow',signal:AbortSignal.timeout(25000)});return [r.status,await r.text()]}catch(e){return [0,String(e)]}};
const locs=async u=>[...(await get(u))[1].matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m=>m[1].replace(/&amp;/g,'&'));
const CFG={
  indigo:{robots:'https://www.indigoneo.fr/robots.txt',sm:'https://www.indigoneo.fr/sitemap-links-fr.xml',keep:u=>/\/fr\/parkings\//.test(u),app:'Indigo Neo'},
  qpark:{robots:'https://www.q-park.fr/robots.txt',sm:'https://www.q-park.fr/sitemap-FR.fr-FR.xml',keep:u=>/\/fr-fr\/villes\/[^/]+\/[^/]+\/$/.test(u)&&!/point-d/.test(u),app:'Q-Park'},
  parcus:{robots:'https://www.parcus.com/robots.txt',sm:'https://www.parcus.com/parking-sitemap.xml',keep:u=>/\/parkings\/[^/]+\/$/.test(u)&&!/\/(en|de)\//.test(u),app:'Parcus+'},
}[op];
const rb=(await get(CFG.robots))[1];
const dis=[];let star=false;for(const l of rb.split('\n')){const m=l.match(/^\s*([\w-]+)\s*:\s*(.*)$/);if(!m)continue;const k=m[1].toLowerCase();if(k==='user-agent')star=m[2].trim()==='*';else if(k==='disallow'&&star&&m[2].trim())dis.push(m[2].trim())}
const rx=dis.map(d=>new RegExp('^'+d.replace(/[.+?^{}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*').replace(/\\\$$/,'$')));
const ok=u=>{const x=new URL(u);const p=x.pathname+x.search;return !rx.some(r=>r.test(p))};
const all=(await locs(CFG.sm)).filter(CFG.keep);
const list=all.slice(+from,+from+ +cnt);
console.log('TOTAL',op,all.length,'slice',list.length,'disallow',JSON.stringify(dis));
const dec=s=>s==null?s:String(s).replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(n)).replace(/&([a-z]+);/gi,(m,e)=>({amp:'&',eacute:'é',egrave:'è',agrave:'à',acirc:'â',ecirc:'ê',ocirc:'ô',icirc:'î',ccedil:'ç',ucirc:'û',nbsp:' ',rsquo:'’',quot:'"'}[e.toLowerCase()]??m));
async function one(u){
  if(!ok(u)){console.log('@@',JSON.stringify({op,u,skip:'robots'}));return}
  const [s,h]=await get(u);if(s!==200){console.log('@@',JSON.stringify({op,u,err:s}));return}
  const o={op,u,app:CFG.app};
  for(const m of h.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)){let j;try{j=JSON.parse(m[1])}catch{continue}
    const arr=j['@graph']||[j];for(const x of arr){if(x.address&&!o.street){o.street=dec(x.address.streetAddress);o.cp=x.address.postalCode;o.city=dec(x.address.addressLocality);o.country=x.address.addressCountry;o.name=dec(x.name)}
      if(x.geo&&!o.lat){o.lat=+x.geo.latitude;o.lon=+x.geo.longitude}
      for(const f of x.amenityFeature||[])if(/hauteur/i.test(f.name))o.h=+f.value;}}
  if(!o.lat){const m=h.match(/lat(?:itude)?"?\s*[:=]\s*"?(-?\d+\.\d+)[\s\S]{0,60}?(?:lng|lon(?:gitude)?)"?\s*[:=]\s*"?(-?\d+\.\d+)/i);if(m){o.lat=+m[1];o.lon=+m[2]}}
  const t=dec(h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ');
  if(!o.name){const m=h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);if(m)o.name=dec(m[1].replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim()}
  if(!o.h){const m=t.match(/Hauteur[^0-9]{0,30}(\d[.,]\d{1,2})\s*m/i);if(m)o.h=+m[1].replace(',','.')}
  const pl=t.match(/Places de stationnement\s*:\s*(\d+)|(\d+)\s*places voitures/i);if(pl)o.places=+(pl[1]||pl[2]);
  {const m=t.match(/(accessible uniquement aux[^.!]{0,90}|réservé aux (abonnés|clients|résidents|spectateurs|patients|locataires)[^.!]{0,60}|Parking (privé|fermé au public)[^.!]{0,60}|définitivement fermé[^.!]{0,40})/i);if(m)o.prive=m[0].trim()}
  if(/Réserver un stationnement|Stationner dans ce parking|Tarifs/i.test(t))o.public=1;
  if(op==='parcus'){const m=t.match(/(\d{5})\s+([A-ZÉ][\wÉéèêàç' -]+?)\s+(?:J'y vais|Accéder|France)/);if(m){o.cp=m[1];o.city=m[2]}}
  console.log('@@',JSON.stringify(o));
}
const N=5;let i=0;await Promise.all(Array.from({length:N},async()=>{while(i<list.length){const u=list[i++];await one(u);await new Promise(r=>setTimeout(r,300))}}));
console.log('FIN');
