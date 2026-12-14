// 14 déc 2026 : les opérateurs de stationnement publient-ils la liste de leurs villes ? (robots.txt + plans du site). Ne publie rien.
const UA='IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const get=(u,ms=20000)=>fetch(u,{headers:{'user-agent':UA},redirect:'follow',signal:AbortSignal.timeout(ms)});
const sites=['https://www.easypark.com','https://easypark.com','https://www.paybyphone.fr','https://www.paybyphone.com','https://www.prestopark.com','https://www.indigoneo.fr','https://www.indigoneo.com','https://www.flowbird.fr'];
for(const s of sites){
  try{const r=await get(s+'/robots.txt');const t=r.ok?await r.text():'';console.log('ROBOTS',s,r.status,(t.match(/sitemap:\s*\S+/gi)||[]).join(' '));
    const maps=(t.match(/sitemap:\s*(\S+)/gi)||[]).map(x=>x.replace(/sitemap:\s*/i,''));if(!maps.length)maps.push(s+'/sitemap.xml');
    const seen=new Set();const q=[...maps];let n=0;
    while(q.length&&n<40){const m=q.shift();if(seen.has(m))continue;seen.add(m);n++;
      try{const x=await (await get(m)).text();const locs=[...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map(a=>a[1]);
        const subs=locs.filter(u=>/sitemap/i.test(u)&&/\.xml/i.test(u));q.push(...subs.filter(u=>/fr|city|cities|ville|location|parking/i.test(u)||subs.length<15));
        const hit=locs.filter(u=>/(\/fr[-_]?[a-z]*\/|\.fr\/).*(city|cities|ville|villes|parking|stationnement|location)/i.test(u)&&!/sitemap/i.test(u));
        console.log('MAP',m,locs.length,'fr-villes:',hit.length,hit.slice(0,6).join(' | '));
      }catch(e){console.log('MAPERR',m,e.message)}}
  }catch(e){console.log('ERR',s,e.message)}
}
