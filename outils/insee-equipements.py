# Base permanente des équipements de l'Insee (BPE 2025) -> tuiles de 0,25° par sorte de lieu, pour IriScope.
# usage : python3 -I equip.py mini.csv dossier   (mini.csv : TYPEQU;NOMRS;CNOMRS;NUMVOIE;TYPVOIE;LIBVOIE;LIBCOM;ACCUEIL;CAPACITE;LON;LAT)
# Professionnels de santé : aucun nom de personne repris, regroupés par adresse avec leur nombre (n). Établissements : une ligne par nom et adresse.
import csv,json,re,math,os,sys,collections
src,out=sys.argv[1:3];AN=sys.argv[3]
PRO={'medecins':(['D265'],'Médecin généraliste'),'dentistes':(['D277'],'Dentiste'),'infirmiers':(['D281'],'Infirmier'),'kines':(['D279'],'Kinésithérapeute'),'pediatres':(['D272'],'Pédiatre'),'sagesfemmes':(['D278'],'Sage-femme'),'orthophonistes':(['D282'],'Orthophoniste'),'psychologues':(['D250'],'Psychologue'),'ophtalmos':(['D270'],'Ophtalmologue'),'gynecos':(['D276'],'Gynécologue'),'cardiologues':(['D266'],'Cardiologue'),'dermatologues':(['D267'],'Dermatologue'),'gastros':(['D268'],'Gastro-entérologue'),'psychiatres':(['D269'],'Psychiatre'),'orl':(['D271'],'ORL'),'pneumologues':(['D273'],'Pneumologue'),'neurologues':(['D259'],'Neurologue'),'rhumatologues':(['D261'],'Rhumatologue'),'urologues':(['D262'],'Urologue ou néphrologue'),'endocrinologues':(['D255'],'Endocrinologue'),'allergologues':(['D251'],'Allergologue'),'chirurgiens':(['D253','D254','D275'],'Chirurgien'),'oncologues':(['D260'],'Cancérologue'),'autresspe':(['D252','D256','D257','D258'],'Médecin spécialiste'),'imagerie':(['D274'],'Radiologue'),'pedicures':(['D280'],'Pédicure-podologue'),'dieteticiens':(['D249'],'Diététicien'),'audios':(['D246'],'Audioprothésiste')}
LIEU={'garderies':['D505'],'relaisenfance':['D503','D504'],'alternance':['C602','C603','C604','C610'],'residencesetu':['C701','C702'],'superieur':['C401','C403','C409','C410','C411'],'microcreches':['D509'],'urgences':['D106'],'hopitaux':['D101','D102','D103'],'santementale':['D104'],'maternites':['D107'],'laboratoires':['D302'],'maisonssante':['D108','D113'],'maisonsretraite':['D401'],'aidedomicile':['D402','D403'],'franceservices':['A128'],'piscines':['F101'],'skateparks':['F130'],'supermarches': ['B104', 'B105'], 'superettes': ['B201', 'B202'], 'boucheries': ['B204'], 'poissonneries': ['B206'], 'primeurs': ['B208'], 'cavistes': ['B209'], 'librairies': ['B324'], 'coiffeurs': ['A501'], 'pressings': ['A506'], 'bricolage': ['B103', 'B309'], 'opticiens': ['B313'], 'veterinaires': ['A502'], 'autoecoles': ['A304'], 'banques': ['A203'], 'police': ['A104', 'A140'], 'mairies': ['A129'], 'gares': ['E107', 'E108', 'E109'], 'tennis': ['F103'], 'gymnases': ['F121'], 'sallessport': ['F120'], 'boulodromes': ['F102'], 'equitation': ['F106'], 'golfs': ['F108'], 'bibliotheques': ['F307'], 'musees': ['F312'], 'theatres': ['F315'], 'bowlings': ['F119'], 'stationsservice': ['B316'], 'vtt': ['F128']}
ENS={'supermarches','superettes','boucheries','poissonneries','primeurs','cavistes','librairies','coiffeurs','pressings','bricolage','opticiens','autoecoles','sallessport','veterinaires'} # le nom de l'enseigne d'abord
SITE={'piscines','skateparks','tennis','gymnases','boulodromes','equitation','golfs','sallessport','bowlings','vtt'} # équipements sportifs : un site compte une fois
K={c:(k,lab) for k,(cs,lab) in PRO.items() for c in cs};K.update({c:(k,None) for k,cs in LIEU.items() for c in cs})
L=lambda s:'' if s in('_Z','_U') else s.strip()
TV={'ALL':'allée','AV':'avenue','BD':'boulevard','CHE':'chemin','CITE':'cité','CRS':'cours','IMP':'impasse','LD':'lieu-dit','PL':'place','QUA':'quartier','QU':'quai','QUAI':'quai','RTE':'route','RUE':'rue','SQ':'square','VOIE':'voie','ESP':'esplanade','ESPA':'espace','LOT':'lotissement','RES':'résidence','MNE':'morne','PAS':'passage','PASS':'passage','RPT':'rond-point','ZA':'ZA','ZAC':'ZAC','ZI':'ZI','CC':'centre commercial','HAM':'hameau','VC':'voie communale','CHS':'chaussée','PROM':'promenade','SEN':'sente','SENT':'sentier','VLA':'villa','DOM':'domaine','PARC':'parc','COUR':'cour','CR':'chemin rural','CTRE':'centre','PORT':'port','MAIL':'mail','RLE':'ruelle','MTE':'montée','COTE':'côte','PTTE':'petite','GR':'grande rue'}
SM={'de','des','du','la','le','les','l','d','aux','au','et','en','sur','sous','à'}
SIG={'Chba','Ghbs','Lbm','Cmp','Cattp','Epsm','Hdj','Chi','Ch','Chr','Saad','Ufr','Iut','Cfa','Greta','Mfr','Mfreo','Cfppa','Bts','Ehpad','Usld','Ssiad','Crous','Dojo','Chu','Chru','Ch','Rpe','Ram','Laep','Alsh','Msp','Ifsi','Ccas','Cias','Ssr','Espe','Esat','Afpa','Cci','Cma','Cap','Ide','Ufa','Cfai','Btp','Mjc','Creps','Aftec','Esup','Admr','Spasad','Crd','Crr','Ifas','Irts','Ismac','Irss'}
FR={'Ecole':'École','Ecoles':'Écoles','Superieure':'supérieure','Superieur':'supérieur','Privee':'privée','Prive':'privé','Residence':'Résidence','Universitaire':'universitaire','Universite':'Université','Hospitalier':'hospitalier','Sante':'santé','Pluridisciplinaire':'pluridisciplinaire','Municipale':'municipale','Municipal':'municipal','Intercommunale':'intercommunale','Foret':'Forêt','Periscolaire':'périscolaire','Technique':'technique','Creche':'Crèche','Chateau':'Château','General':'général','Generale':'générale','Departemental':'départemental','Regional':'régional','Medical':'médical','Medico':'médico','Centre':'Centre','Maison':'Maison','Clinique':'Clinique','Hopital':'Hôpital','Accueil':'Accueil','Metiers':'métiers','Elementaire':'élémentaire','Maternelle':'maternelle','Primaire':'primaire','Ste':'Sainte','St':'Saint','Ctre':'Centre','Etablissement':'Établissement','Residences':'Résidences','Epicerie':'Épicerie','Etudiante':'étudiante','Medicales':'médicales','Sejour':'séjour','Prives':'privés','Therapeutique':'thérapeutique','Agees':'âgées','Agee':'âgée','Personnes':'personnes','Domicile':'domicile'}
APO=lambda t:re.sub(r"\b([DdLl]) (?=[aeiouyhàâéèêëîïôœAEIOUYHÀÂÉÈÊËÎÏÔŒ][A-Za-zÀ-ÿ])",lambda m:m[1]+"'",t)
def nice(t):
    t=L(t);return APO(re.sub(r"[a-zà-ÿœ]+",lambda m:m[0] if m.start() and m[0] in SM else m[0].capitalize(),t.lower())) if t==t.upper() else t
def nom(t):
    w=re.sub(r"[A-Za-zÀ-ÿœ]+",lambda m:m[0].upper() if m[0] in SIG else FR.get(m[0],m[0]),acc(nice(re.sub(r'\s+',' ',t))))
    return (w[:1].upper()+w[1:])[:80].strip(' -')
low=lambda q:q[:1].lower()+q[1:] if q.split(' ')[0].lower() in SM else q
RUE={'Republique':'République','Marechal':'Maréchal','General':'Général','Freres':'Frères','Eglise':'Église','Ecole':'École','Ecoles':'Écoles','Hopital':'Hôpital','Liberte':'Liberté','Resistance':'Résistance','Liberation':'Libération','Cote':'Côte','Chateau':'Château','Europe':'Europe','Etang':'Étang','Foret':'Forêt','Pre':'Pré','Pres':'Prés','Chene':'Chêne','Chenes':'Chênes','Verite':'Vérité','Egalite':'Égalité','Fraternite':'Fraternité','Fougeres':'Fougères','Francois':'François','Francoise':'Françoise','Andre':'André','Rene':'René','Lumiere':'Lumière','Angelique':'Angélique','Jeremie':'Jérémie','Helene':'Hélène','Michele':'Michèle','Gue':'Gué','Peche':'Pêche','Pecheurs':'Pêcheurs','Depute':'Député','Independance':'Indépendance','Saone':'Saône','Rhone':'Rhône','Mediatheque':'Médiathèque','Theatre':'Théâtre','College':'Collège','Lycee':'Lycée','Ile':'Île','Prefecture':'Préfecture','Ete':'Été','Genie':'Génie'}
acc=lambda t:re.sub(r"[A-Za-zÀ-ÿœ]+",lambda m:RUE.get(m[0],m[0]),t)
ville=lambda v:re.sub(r' (\d+)E?R? Arrondissement',lambda m:' '+m[1]+('er' if m[1]=='1' else 'e'),nice(v))
G=collections.defaultdict(dict);bad=collections.Counter()
for r in csv.reader(open(src,encoding='utf-8'),delimiter=';'):
    if len(r)!=11 or r[0] not in K: continue
    k,lab=K[r[0]]
    try: lo,la=float(r[9]),float(r[10])
    except ValueError: bad[k]+=1;continue
    v=' '.join(x for x in [L(r[3]).lstrip('0'),TV.get(r[4],L(r[4]).lower()),low(acc(nice(r[5])))] if x);c=ville(r[6]);pla,plo=round(la,5),round(lo,5)
    n='' if lab else nom((r[2] if k!='supermarches' or L(r[2]) else r[1]) if k in ENS else r[1])
    if k=='garderies':
        # « PERI CHEVANNES », « ALSH EXTRA … » : le périscolaire et les vacances d'un même lieu = une seule ligne
        p='péri' if 'PERI' in r[7] else 'extra';n=re.sub(r'^(?:(?:ALSH|Alsh|Peri|Extra|Clsh|Accueil de Loisirs?|Accueil Loisirs?|Périscolaire|Extrascolaire|-)\s+)+','',n,flags=re.I) or 'Accueil de loisirs';n=re.sub(r'\s*\b(?:ALSH|Peri|Extra|Clsh|Periscolaire|Extrascolaire|périscolaire)\b','',n,flags=re.I).strip(' -') or 'Accueil de loisirs';n=n[:1].upper()+n[1:]
    if k=='garderies' and n.lower()==c.lower(): n='Accueil de loisirs'
    key=(v.lower(),c,pla,plo) if lab else ((n.lower(),c) if k in SITE else (round(la,3),round(lo,3)) if k in('hopitaux','urgences','maternites','laboratoires') else (v.lower() or n.lower(),c,round(la,3),round(lo,3)) if k=='garderies' else (n.lower(),v.lower(),c))
    e=G[k].get(key)
    if e:
        if lab: e['t']['n']+=1
        if k=='garderies': e['g'].add(p)
        continue
    t={'name':n} if n else {'name':'Crèche'} if k=='microcreches' else {}
    if k=='microcreches': t['accueil']='Micro-crèche'
    if lab: t['n']=1;t['accueil']=lab
    if v: t['addr:street']=v
    t['addr:city']=c
    G[k][key]={'lat':pla,'lon':plo,'t':t,**({'g':{p}} if k=='garderies' else {})}
# imagerie : on compte les centres, pas les radiologues
for e in G['imagerie'].values(): n=e['t'].pop('n');e['t'].update(name='Centre d’imagerie médicale',accueil=f"{n} radiologue{'s' if n>1 else ''}")
idx={}
for k,d in G.items():
    T=collections.defaultdict(list);tot=0
    for i,e in enumerate(d.values()):
        g=e.pop('g',None)
        if g: e['t']['accueil']='Garderie du matin et du soir, et vacances' if len(g)==2 else 'Garderie du matin et du soir' if 'péri' in g else 'Mercredis ou vacances'
        tot+=e['t'].get('n',1);T[f"{math.floor(e['lat']/.25)}_{math.floor(e['lon']/.25)}"].append({'i':f'node{(list(G).index(k)+1)*1000000+i}',**e})
    os.makedirs(f'{out}/{k}',exist_ok=True)
    for a,b in T.items(): json.dump({'items':b},open(f'{out}/{k}/{a}.json','w'),ensure_ascii=False,separators=(',',':'))
    idx[k]=tot;print(k,tot,len(d),'lieux',len(T),'tuiles, plus lourde',max(os.path.getsize(f'{out}/{k}/{a}.json') for a in T)//1024,'Ko','sans place',bad[k]);print('   ',[x['t'] for x in T.get('190_-12',[])][:2])
p=out+'/index.json';o=json.load(open(p)) if os.path.exists(p) else {'step':.25}
o.update(idx);o['source']='Insee, Base permanente des équipements '+AN+', Licence Ouverte';json.dump(o,open(p,'w'),ensure_ascii=False)
