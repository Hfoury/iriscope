# Diagnostic ponctuel (ne publie rien dans l'appli) : pour chaque mairie de la liste, lit l'accueil du site,
# suit les liens qui parlent de marché, et garde les phrases qui donnent jour / lieu / heure du marché.
import json,re,sys,time,urllib.request,urllib.parse,html
L=json.load(open('outils/marches-mairies-liste.json'))
import os
K=int(os.environ.get('LOT','0')); N=int(os.environ.get('LOTS','1'))
L={k:v for n,(k,v) in enumerate(sorted(L.items())) if n%N==K}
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
JOURS=r'(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)'
MOT=r'(march[eé]|markt|märt|maert|mercat)'
HORS=r'(publics?|kerstmarkt|weihnachts|arbeitsmarkt|immobilienmarkt|woningmarkt|supermarkt|jobmarkt|marktplaats|stellenmarkt|wohnungsmarkt|flohmarkt|rommelmarkt|natal|mercato del lavoro|mercatino delle pulci)'
out={}
for cc,v in L.items():
    base=v['site']; res={'site':base,'pages':[]}
    if not base: out[cc]=res; continue
    u,h=get(base); time.sleep(1.7)
    links=set()
    for m in re.finditer(r'(?is)<a[^>]+href="([^"#]+)"[^>]*>(.*?)</a>',h):
        href,lab=m.group(1),re.sub(r'<[^>]+>','',m.group(2))
        if re.search(MOT,href+' '+lab,re.I) and not re.search(r'march[eé]s?[-_ ]publics?|marches-publics|appel|'+HORS[1:-1],href+' '+lab,re.I):
            links.add(urllib.parse.urljoin(u,href))
    # plan du site : pages dont l'adresse parle de marché
    root=urllib.parse.urlsplit(u); root=f"{root.scheme}://{root.netloc}"
    for sm in ('/sitemap.xml','/wp-sitemap.xml','/sitemap_index.xml','/page-sitemap.xml'):
        su,sh=get(root+sm); time.sleep(1.2)
        locs=re.findall(r'<loc>\s*([^<\s]+)\s*</loc>',sh)
        subs=[l for l in locs if l.endswith('.xml')][:15]
        for s2 in subs:
            _,x=get(s2); time.sleep(1.2); locs+=re.findall(r'<loc>\s*([^<\s]+)\s*</loc>',x)
        for l in locs:
            if re.search(r'march|markt|m%C3%A4rt|maert|mercat',l,re.I) and not re.search(r'publi|noel|no-l|appel|consult|kerst|weihnacht|arbeitsmarkt|supermarkt|natal|appalt',l,re.I) and not l.endswith('.xml'): links.add(l)
        if locs: break
    for p in ('/marches','/marche','/le-marche','/les-marches','/markt','/markten','/weekmarkt','/wochenmarkt','/maerkte','/mercato','/mercati'):
        links.add(root+p)
    pages=[(u,h)]
    for l in sorted(links,key=len)[:12]:
        pu,ph=get(l); time.sleep(1.5)
        if ph: pages.append((pu,ph))
    for pu,ph in pages:
        keep=[]
        for line in text(ph):
            if len(line)>400: line=line[:400]
            if re.search(MOT,line,re.I) and (re.search(JOURS,line,re.I) or re.search(r'\d{1,2} ?h|\d{1,2}[.:]\d\d ?(uur|uhr)?|ore \d',line,re.I)):
                if not re.search(HORS,line,re.I): keep.append(line)
        if keep: res['pages'].append({'url':pu,'lignes':keep[:25]})
    out[cc]=res
    print(v['commune'],len(res['pages']),flush=True)
json.dump(out,open(f'marches-mairies-sortie-{K}.json','w'),ensure_ascii=False,indent=1)
