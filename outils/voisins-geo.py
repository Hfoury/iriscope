# Diagnostic ponctuel : place chaque marché voisin sur sa place (Nominatim, 1 requête / 1,5 s)
import json,time,math,urllib.request,urllib.parse
R=json.load(open('outils/voisins-geo-entree.json'));out={}
for r in R:
    q=urllib.parse.urlencode({'q':r['q'],'format':'jsonv2','limit':1,'countrycodes':r['pays']})
    try: j=json.load(urllib.request.urlopen(urllib.request.Request('https://nominatim.openstreetmap.org/search?'+q,headers={'User-Agent':'IriScope-marches/1.0'}),timeout=30))
    except Exception as e: j=[]
    time.sleep(1.5)
    if j:
        y,x=float(j[0]['lat']),float(j[0]['lon'])
        d=math.hypot((y-r['lat'])*111,(x-r['lon'])*111*math.cos(math.radians(y)))
        out[r['i']]={'lat':round(y,6),'lon':round(x,6),'km':round(d,1),'nom':j[0].get('display_name','')[:120]}
    print(r['q'],out.get(r['i']),flush=True)
json.dump(out,open('voisins-geo-sortie.json','w'),ensure_ascii=False,indent=0)
