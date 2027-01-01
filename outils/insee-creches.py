import csv,io,json,os,collections,zipfile,sys
src,out=sys.argv[1:3];AN=sys.argv[4];z=zipfile.ZipFile(src);n=[x for x in z.namelist() if x.lower().endswith('.csv')][0]
h=next(csv.reader(io.TextIOWrapper(z.open(n),'utf-8'),delimiter=';'))
rows=[dict(zip(h,r)) for r in csv.reader(open(sys.argv[3]+'/d502.csv',encoding='utf-8'),delimiter=';')]
rows=[r for r in rows if r['TYPEQU']=='D502']
c=collections.Counter((r['ACCUEIL'] or r['TYPE']) for r in rows);print(len(rows),c.most_common(12));print(collections.Counter(r['QUALITE_XY'] for r in rows))
L=lambda s:'' if s in('_Z','_U') else s
TV={'ALL':'allée','AV':'avenue','BD':'boulevard','CHE':'chemin','CITE':'cité','CRS':'cours','IMP':'impasse','LD':'lieu-dit','PL':'place','QUA':'quartier','QU':'quai','RTE':'route','RUE':'rue','SQ':'square','VOIE':'voie','ESP':'esplanade','LOT':'lotissement','PAS':'passage','RES':'résidence','SEN':'sentier','HAM':'hameau','ZA':'ZA','MAIL':'mail','VLA':'villa','PROM':'promenade','RPT':'rond-point'}
SM={'de','des','du','la','le','les','l','d','aux','au','et','en','sur','sous','à'}
import re
def nice(t):
    t=L(t).strip();
    return re.sub(r"[a-zà-ÿœ]+",lambda m:m[0] if m.start() and m[0] in SM else m[0].capitalize(),t.lower()) if t==t.upper() else t
T=collections.defaultdict(list);k=0
for i,r in enumerate(rows):
    try: la,lo=float(r['LATITUDE']),float(r['LONGITUDE'])
    except ValueError: continue
    k+=1;a=r['ACCUEIL'];ac='Halte-garderie' if 'HALTE' in a else "Jardin d'enfants" if 'JARDIN' in a else 'Micro-crèche' if 'MICRO' in a else 'Crèche parentale' if 'PARENTALE' in a else 'Crèche familiale' if a=='CRECHE FAMILIALE' else 'Multi-accueil' if 'MULTI' in a else 'Crèche collective'
    nom=nice(r['NOMRS']).replace('Creche','Crèche')
    ville=nice(r['LIBCOM']);n2=re.sub(r'^'+re.sub(r'(\\-|\\ |\')','[-\\\\s\']',re.escape(ville))+r'\b[\s-]*','',nom,flags=re.I);n2=re.sub(r'\b(Eaje|Lpcr)\b\s*','',n2).strip(' -')
    if n2.count('(')>n2.count(')'): n2=re.sub(r'\s*\([^)]*$','',n2)
    n2=re.sub(r'^(Ma|Mac|Cc|Hg|Ets Acc Col)\b[ -]+(?=.{4})','',n2);ville=re.sub(r' (\d+)E?R? Arrondissement',lambda m:' '+m[1]+('er' if m[1]=='1' else 'e'),ville)
    n2=re.sub(r'^Multi[ -]Accueil\b','Multi-accueil',n2);nom=n2[:1].upper()+n2[1:] if len(n2)>3 and n2!='Multi-accueil' else 'Crèche'
    v=' '.join(x for x in [L(r['NUMVOIE']).lstrip('0'),TV.get(r['TYPVOIE'],L(r['TYPVOIE']).lower()),(lambda q:q[:1].lower()+q[1:] if q.split(' ')[0].lower() in SM else q)(nice(r['LIBVOIE']))] if x)
    t={'name':nom}
    if v: t['addr:street']=v
    t['addr:city']=ville
    if r['CAPACITE'].isdigit() and int(r['CAPACITE'])>0: t['capacity']=r['CAPACITE']
    if ac: t['accueil']=ac
    import math
    T[f'{math.floor(la/.25)}_{math.floor(lo/.25)}'].append({'i':f'node{i+1}','lat':round(la,5),'lon':round(lo,5),'t':t})
os.makedirs(out+'/creches',exist_ok=True)
for a,b in T.items(): json.dump({'items':b},open(f'{out}/creches/{a}.json','w'),ensure_ascii=False,separators=(',',':'))

# facs et écoles supérieures (types C501 à C509)
TY={'C501':'Faculté','C502':'IUT ou institut universitaire','C503':"École d'ingénieurs",'C504':'École supérieure','C505':'École supérieure agricole ou vétérinaire','C509':'Enseignement supérieur'}
AB={'Ufr','Iut','Inspe','Ens','Enspe','Ecam','Ensa','Ensam','Isara','Isa','Envt','Engees','Esigetel','Epf','Esiee','Insa','Iae','Ubo','Ubs','Uca','Iup','Cnam','Staps'}
AC={'Universite':'Université','Ecole':'École','Ec':'École','Superieure':'supérieure','Superieur':'supérieur','Sup':'supérieure','Ingenieurs':'ingénieurs','Ingenieur':'ingénieurs','Faculte':'Faculté','Medecine':'Médecine','Sante':'Santé','Sc':'Sciences','Inst':'Institut','Ant':'Antenne','Etablissement':'Établissement','Prive':'privé','Libre':'libre','Economie':'Économie','Academie':'académie','Univ':'Université','Et':'et','Etudes':'études','Metiers':'Métiers','Lettres':'lettres','Technologie':'technologie','Polytechnique':'polytechnique','Universitaire':'universitaire','Enseignement':'enseignement'}
def fac(t):
    t=re.sub(r'ETABLISSEMENT SUPERIEUR LIBRE |ETAB PR ENSEIGNEMENT SUP LIBRE |ETS D.ENSEIGNEMENT SUP LIBRE |ETABLISSEMENT PRIVE D.ENSEIGNEMENT SUPERIEUR |AUTRE COMPOSANTE ','',t)
    w=[x.upper() if x in AB else AC.get(x,x) for x in nice(t).split(' ')]
    n=' '.join(w).replace('Antenne UFR','UFR').strip();return (n[:1].upper()+n[1:])[:80]
F=collections.defaultdict(list);f=0
for i,r in enumerate(csv.reader(open(sys.argv[3]+'/c5.csv',encoding='utf-8'),delimiter=';')):
    r=dict(zip(h,r))
    if r['TYPEQU'] not in TY: continue
    try: la,lo=float(r['LATITUDE']),float(r['LONGITUDE'])
    except ValueError: continue
    f+=1;v=' '.join(x for x in [L(r['NUMVOIE']).lstrip('0'),TV.get(r['TYPVOIE'],L(r['TYPVOIE']).lower()),(lambda q:q[:1].lower()+q[1:] if q.split(' ')[0].lower() in SM else q)(nice(r['LIBVOIE']))] if x)
    ville=re.sub(r' (\d+)E?R? Arrondissement',lambda m:' '+m[1]+('er' if m[1]=='1' else 'e'),nice(r['LIBCOM']))
    t={'name':fac(r['NOMRS']),'addr:city':ville,'accueil':TY[r['TYPEQU']]}
    if v: t['addr:street']=v
    F[f'{math.floor(la/.25)}_{math.floor(lo/.25)}'].append({'i':f'node{900000+i}','lat':round(la,5),'lon':round(lo,5),'t':t})
os.makedirs(out+'/facs',exist_ok=True)
for a,b in F.items(): json.dump({'items':b},open(f'{out}/facs/{a}.json','w'),ensure_ascii=False,separators=(',',':'))
json.dump({'step':.25,'creches':k,'facs':f,'source':'Insee, Base permanente des équipements '+AN+', types D502 et C501 à C509, Licence Ouverte'},open(out+'/index.json','w'),ensure_ascii=False)
print('facs',f,len(F));import random;random.seed(4);print(*random.sample([x['t']['name']+' | '+x['t']['accueil'] for l in F.values() for x in l],16),sep='\n');
