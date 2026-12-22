# Diagnostic ponctuel (ne publie rien dans l'appli) : pour chaque mairie de la liste, lit l'accueil du site,
# suit les liens qui parlent de marché, et garde les phrases qui donnent jour / lieu / heure du marché.
import json,re,sys,time,urllib.request,urllib.parse,html
L=json.load(open('outils/marches-mairies-liste.json'))
UA={'User-Agent':'Mozilla/5.0 (IriScope verification marches; lecture lente)'}
def get(u):
    try:
        r=urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=25)
        return r.geturl(), r.read(1500000).decode('utf-8','ignore')
    except Exception as e: return u, ''
def text(h):
    h=re.sub(r'(?is)<(script|style|noscript)[^>]*>.*?</\1>',' ',h)
    h=re.sub(r'(?i)<br\s*/?>|</(p|li|div|h\d|tr|td)>','\n',h)
    t=html.unescape(re.sub(r'<[^>]+>',' ',h))
    return [re.sub(r'\s+',' ',l).strip() for l in t.split('\n') if l.strip()]
JOURS=r'(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)'
out={}
for cc,v in L.items():
    base=v['site']; res={'site':base,'pages':[]}
    if not base: out[cc]=res; continue
    u,h=get(base); time.sleep(1.7)
    links=set()
    for m in re.finditer(r'(?is)<a[^>]+href="([^"#]+)"[^>]*>(.*?)</a>',h):
        href,lab=m.group(1),re.sub(r'<[^>]+>','',m.group(2))
        if re.search(r'march[eé]',href+' '+lab,re.I) and not re.search(r'march[eé]s?[-_ ]publics?|marches-publics|appel',href+' '+lab,re.I):
            links.add(urllib.parse.urljoin(u,href))
    pages=[(u,h)]
    for l in list(links)[:6]:
        pu,ph=get(l); time.sleep(1.7); pages.append((pu,ph))
    for pu,ph in pages:
        keep=[]
        for line in text(ph):
            if len(line)>400: line=line[:400]
            if re.search(r'march[eé]',line,re.I) and (re.search(JOURS,line,re.I) or re.search(r'\d{1,2} ?h',line)):
                if not re.search(r'publics?',line,re.I): keep.append(line)
        if keep: res['pages'].append({'url':pu,'lignes':keep[:25]})
    out[cc]=res
    print(v['commune'],len(res['pages']),flush=True)
json.dump(out,open('marches-mairies-sortie.json','w'),ensure_ascii=False,indent=1)
