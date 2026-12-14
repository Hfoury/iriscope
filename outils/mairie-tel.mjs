// Téléphone et adresse des mairies (annuaire service-public, Licence Ouverte) pour une liste de communes
import fs from 'node:fs';
const L=JSON.parse(fs.readFileSync(new URL('./mairies-tel.json',import.meta.url)));
const val=s=>{try{if(typeof s==='string')s=JSON.parse(s)}catch(e){}return Array.isArray(s)?s.map(x=>x.valeur||x.numero||x).filter(Boolean):s?[s.valeur||s]:[]};
for(const o of L){
  const u=`https://api-lannuaire.service-public.gouv.fr/api/explore/v2.1/catalog/datasets/api-lannuaire-administration/records?where=${encodeURIComponent(`code_insee_commune="${o.insee}" and pivot like "mairie"`)}&limit=10`;
  try{const j=await (await fetch(u,{signal:AbortSignal.timeout(15000)})).json();
    const rs=(j.results||[]).sort((a,b)=>(/arrondissement|annexe|délégu/i.test(a.nom)?1:0)-(/arrondissement|annexe|délégu/i.test(b.nom)?1:0));
    const r=rs[0]||{};console.log('@@',JSON.stringify({i:o.i,nom:r.nom,tel:val(r.telephone),mail:val(r.adresse_courriel),site:val(r.site_internet)[0]||null,form:val(r.formulaire_contact)[0]||null}));
  }catch(e){console.log('@@',JSON.stringify({i:o.i,err:String(e).slice(0,60)}))}
  await new Promise(r=>setTimeout(r,150));
}
console.log('FIN');
