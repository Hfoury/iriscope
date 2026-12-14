// Diagnostic : listes de parkings couverts publiées par les exploitants (sitemaps, robots.txt)
const UA='IriScope-releve-stationnement/1.0 (+https://iriscope-app.fr)';
const get=async u=>{try{const r=await fetch(u,{headers:{'user-agent':UA,'accept-language':'fr'},redirect:'follow',signal:AbortSignal.timeout(20000)});return [r.status,await r.text(),r.url]}catch(e){return [0,String(e),u]}};
const sites=['https://www.indigoneo.fr','https://www.q-park.fr','https://www.effia.com','https://www.saemes.fr','https://www.interparking-france.com','https://www.onepark.fr','https://www.zenpark.com','https://www.parkindigo.fr','https://www.urbis-park.com','https://www.sagsparking.fr','https://www.transdev-parking.fr','https://www.lpa.fr','https://www.citedia.com','https://www.parcus.com','https://www.sareco.fr','https://www.parkopolis.fr'];
for(const s of sites){
  const [st,rb]=await get(s+'/robots.txt');
  const sm=st===200?[...rb.matchAll(/sitemap:\s*(\S+)/gi)].map(m=>m[1]):[];
  if(!sm.length) sm.push(s+'/sitemap.xml');
  console.log('SITE',s,'robots',st,'sitemaps',sm.join(' '));
  const seen=new Set();const q=[...sm];let n=0;const locs=[];
  while(q.length&&n<25){const u=q.shift();if(seen.has(u))continue;seen.add(u);n++;
    const [s2,x]=await get(u);const l=[...x.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m=>m[1].replace(/&amp;/g,'&'));
    console.log('  SM',s2,u,l.length);
    if(/<sitemapindex/i.test(x)) q.push(...l); else locs.push(...l);}
  const park=locs.filter(u=>/parking|parc-|\/p\/|car-park/i.test(u));
  console.log('  LOCS',locs.length,'PARK',park.length);
  for(const u of park.slice(0,8)) console.log('   ex',u);
  const pfx={};for(const u of locs){const k=u.split('/').slice(3,5).join('/');pfx[k]=(pfx[k]||0)+1}
  console.log('  PFX',JSON.stringify(Object.entries(pfx).sort((a,b)=>b[1]-a[1]).slice(0,12)));
}
