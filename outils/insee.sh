#!/bin/bash
# Listes de l'Insee (Base permanente des équipements, Licence Ouverte) pour « Compter dans un secteur » d'IriScope.
# usage : insee.sh <dossier de la branche creches> <dossier de travail>
# Cherche la dernière édition (BPE27, BPE26…), ne fait rien si elle est déjà en ligne à l'identique, sinon refait TOUTES les listes :
# les lieux nouveaux arrivent, les lieux disparus s'en vont. Une édition incomplète ne remplace jamais les listes en ligne.
set -euo pipefail
ICI=$(cd "$(dirname "$0")" && pwd); EN=$1; W=$2; mkdir -p "$W"
BASE=https://www.insee.fr/fr/statistiques/fichier/8217525
ED=; for a in $(seq $(date +%y) -1 25); do
  if curl -fsSL --retry 3 -A iriscope-robot -o "$W/bpe.zip" "$BASE/BPE$a.zip" && unzip -tq "$W/bpe.zip" >/dev/null 2>&1; then ED=$a; break; fi; done
[ -n "$ED" ] || { echo "Aucune édition lisible sur le site de l'Insee"; exit 1; }
AN=20$ED; SOMME=$(sha256sum "$W/bpe.zip" | cut -c1-16); echo "Édition $AN, empreinte $SOMME"
if [ "$(cat "$EN/edition.txt" 2>/dev/null || true)" = "$AN $SOMME" ]; then echo "Déjà en ligne, rien à faire"; exit 0; fi
# les colonnes doivent être aux places connues
unzip -p "$W/bpe.zip" 2>/dev/null | head -1 | tr -d '"\r' > "$W/entete.txt" || true
awk -F';' '{split("3 NOMRS 4 CNOMRS 5 NUMVOIE 7 TYPVOIE 8 LIBVOIE 14 LIBCOM 17 TYPEQU 41 ACCUEIL 49 CAPACITE 73 LONGITUDE 74 LATITUDE",x," "); for(i=1;i<=22;i+=2) if($(x[i])!=x[i+1]){print "Colonne changée : " x[i+1]; exit 1}}' "$W/entete.txt"
unzip -p "$W/bpe.zip" | awk -v W="$W" 'BEGIN{FS=OFS=";"}{t=$17;gsub(/"/,"",t); if(NR>1){nb[t]++; if(!(t in ex))ex[t]=$3} if(t=="D502")print > (W "/d502.csv"); if(t ~ /^C5/ || t ~ /^C60[234]$/)print > (W "/c5.csv"); if(t ~ /^(C4|C5|C6|C7|D1|D2|D3|D4|D5|D6|D7|E1|F1|F2|F3|B1|B2|B3|A1|A2|A5)/)print t,$3,$4,$5,$7,$8,$14,$41,$49,$73,$74 > (W "/mini.csv")} END{for(k in nb)print k,nb[k],ex[k] > (W "/types.txt")}'
rm -rf "$W/sortie"; mkdir "$W/sortie"
python3 "$ICI/insee-creches.py" "$W/bpe.zip" "$W/sortie" "$W" "$AN" > "$W/journal.txt"
python3 "$ICI/insee-equipements.py" "$W/mini.csv" "$W/sortie" "$AN" >> "$W/journal.txt"
# garde-fou : chaque liste en ligne doit se retrouver, avec au moins 70 % de ses lieux
python3 - "$EN/creches" "$W/sortie" > "$W/bilan.txt" <<'PY' || { cat "$W/bilan.txt"; exit 1; }
import json,os,sys
a,b=sys.argv[1:3];n=json.load(open(b+'/index.json'));p=a+'/index-equipements.json'
o=json.load(open(p if os.path.exists(p) else a+'/index.json'));mal=[]
for k,v in o.items():
    if isinstance(v,int) and (n.get(k,0)<.7*v or not os.path.isdir(f'{b}/{k}')): mal.append(f'{k} : {v} avant, {n.get(k,0)} maintenant')
if mal: print('Édition incomplète, listes en ligne gardées :',*mal,sep='\n');sys.exit(1)
d=[f'{k} {o.get(k,0)} -> {v}' for k,v in n.items() if isinstance(v,int) and v!=o.get(k)];print(len(d),'listes changées',*d,sep='\n')
json.dump(n,open(b+'/index-equipements.json','w'),ensure_ascii=False)
PY
# rapport : sortes d'équipements apparues ou disparues à l'Insee (une sorte nouvelle = peut-être une rubrique à ajouter dans l'appli, donc une version)
{ echo "Édition $AN, lue le $(date -u +%F)"
  cut -d';' -f1 "$W/types.txt" | sort > "$W/t1"; sort "$ICI/insee-types.txt" > "$W/t0"
  echo "SORTES NOUVELLES :"; for c in $(comm -13 "$W/t0" "$W/t1"); do grep "^$c;" "$W/types.txt"; done
  echo "SORTES DISPARUES :"; comm -23 "$W/t0" "$W/t1"
  echo "LISTES :"; cat "$W/bilan.txt"; } > "$W/rapport.txt"; cat "$W/rapport.txt"
rm -rf "$EN/creches"; cp -r "$W/sortie" "$EN/creches"; echo "$AN $SOMME" > "$EN/edition.txt"; cp "$W/rapport.txt" "$EN/rapport.txt"
