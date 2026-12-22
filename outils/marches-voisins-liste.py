# Diagnostic ponctuel : communes voisines avec leur site officiel (Wikidata P856)
import json,urllib.request,urllib.parse
# 2e passage : Flandre, Pays-Bas, Suisse alémanique (néerlandais, allemand)
ROMANDS='wd:Q11917 wd:Q12771 wd:Q12738 wd:Q12755 wd:Q12640 wd:Q834'
Q={
 'BE':'?c wdt:P31 wd:Q493522; wdt:P131* wd:Q9337.',
 'NL':'?c wdt:P31 wd:Q2039348.',
 'CH':'?c wdt:P31 wd:Q70208. FILTER NOT EXISTS { ?c wdt:P131* ?k. VALUES ?k { '+ROMANDS+' wd:Q12724 } }',
}
out={}
for pays,w in Q.items():
    q=f'SELECT ?c ?cLabel ?site ?coord WHERE {{ {w} ?c wdt:P856 ?site. OPTIONAL {{?c wdt:P625 ?coord}} FILTER NOT EXISTS {{?c wdt:P576 ?fin}} SERVICE wikibase:label {{ bd:serviceParam wikibase:language "nl,de,fr,en". }} }}'
    u='https://query.wikidata.org/sparql?format=json&query='+urllib.parse.quote(q)
    r=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'IriScope-diagnostic/1.0 (marches)'}),timeout=120))
    for b in r['results']['bindings']:
        k=pays+'-'+b['c']['value'].rsplit('/',1)[1]
        if k in out: continue
        lat=lon=None
        if 'coord' in b:
            p=b['coord']['value'].replace('Point(','').replace(')','').split(); lon,lat=float(p[0]),float(p[1])
        out[k]={'commune':b['cLabel']['value'],'site':b['site']['value'],'lat':lat,'lon':lon,'pays':pays}
    print(pays,sum(1 for v in out.values() if v['pays']==pays),flush=True)
json.dump(out,open('outils/marches-mairies-liste.json','w'),ensure_ascii=False,indent=1)
