# Diagnostic ponctuel : communes voisines avec leur site officiel (Wikidata P856)
import json,urllib.request,urllib.parse
# 3e passage : Tessin (italien), Valais et Fribourg (allemand)
ROMANDS='wd:Q11917 wd:Q12771 wd:Q12738 wd:Q12755 wd:Q12640 wd:Q834'
Q={
 'CH':'?c wdt:P31 wd:Q70208. ?c wdt:P131* ?k. VALUES ?k { wd:Q12724 wd:Q834 wd:Q12640 }',
}
out={}
for pays,w in Q.items():
    q=f'SELECT ?c ?cLabel ?site ?coord WHERE {{ {w} ?c wdt:P856 ?site. OPTIONAL {{?c wdt:P625 ?coord}} FILTER NOT EXISTS {{?c wdt:P576 ?fin}} SERVICE wikibase:label {{ bd:serviceParam wikibase:language "fr,de,it,en". }} }}'
    u='https://query.wikidata.org/sparql?format=json&query='+urllib.parse.quote(q)
    for essai in range(5):
        try:
            r=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'IriScope-diagnostic/1.0 (marches)'}),timeout=120)); break
        except Exception as e:
            print('wikidata',e,flush=True); import time; time.sleep(20+essai*20)
    for b in r['results']['bindings']:
        k=pays+'-'+b['c']['value'].rsplit('/',1)[1]
        if k in out: continue
        lat=lon=None
        if 'coord' in b:
            p=b['coord']['value'].replace('Point(','').replace(')','').split(); lon,lat=float(p[0]),float(p[1])
        out[k]={'commune':b['cLabel']['value'],'site':b['site']['value'],'lat':lat,'lon':lon,'pays':pays}
    print(pays,sum(1 for v in out.values() if v['pays']==pays),flush=True)
json.dump(out,open('outils/marches-mairies-liste.json','w'),ensure_ascii=False,indent=1)
