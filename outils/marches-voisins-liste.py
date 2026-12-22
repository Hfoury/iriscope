# Diagnostic ponctuel : communes francophones voisines (Wallonie, Bruxelles, Luxembourg, Suisse romande) avec leur site officiel (Wikidata P856)
import json,urllib.request,urllib.parse
Q={
 'BE':'?c wdt:P31 wd:Q493522; wdt:P131* ?r. VALUES ?r {wd:Q231 wd:Q240}',
 'LU':'?c wdt:P31 wd:Q2919801.',
 'CH':'?c wdt:P31 wd:Q70208; wdt:P131* ?k. VALUES ?k {wd:Q11917 wd:Q12771 wd:Q12738 wd:Q12755 wd:Q12640 wd:Q834}',
}
out={}
for pays,w in Q.items():
    q=f'SELECT ?c ?cLabel ?site ?coord WHERE {{ {w} ?c wdt:P856 ?site. OPTIONAL {{?c wdt:P625 ?coord}} FILTER NOT EXISTS {{?c wdt:P576 ?fin}} SERVICE wikibase:label {{ bd:serviceParam wikibase:language "fr,de,nl,en". }} }}'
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
