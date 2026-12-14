#!/usr/bin/env python3
# Défibrillateurs de la base nationale Géo'DAE (ministère de la Santé, Licence Ouverte), en tuiles d'un quart de degré,
# au même format que les tuiles OpenStreetMap (outils/osm-lieux.py) : l'appli les lit d'abord, OpenStreetMap ne sert qu'en secours.
# 14 déc 2026 (Hervé a fourni le référentiel : 194 000 lignes contre 28 000 défibrillateurs dans OpenStreetMap).
# Usage : python outils/geodae.py <dossier de sortie> [fichier.csv ou .zip]   (sans fichier : recherche sur data.gouv.fr)
import csv, io, json, math, sys, zipfile
from datetime import datetime, timezone
from pathlib import Path

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "sortie") / "geodae"
SRC = sys.argv[2] if len(sys.argv) > 2 else ""
NO_HOURS = {"", "mo-su off", "off"}  # horaires non renseignés


def clean(v, n=160):
    return " ".join(str(v or "").split())[:n]


def nice(s):
    s = clean(s, 90)
    return s.title() if s.isupper() and len(s) > 3 else s


def tile(lat, lon):
    return f"{math.floor(lat * 4)}_{math.floor(lon * 4)}"


def read_text():
    if SRC:
        b = Path(SRC).read_bytes()
    else:
        import requests
        url, seen = "", []
        for q in ("@geo-dae-base-nationale-des-defibrillateurs", "referentiel dae geodae", "base nationale des defibrillateurs", "geodae"):
            try:
                if q.startswith("@"):
                    api = {"data": [requests.get(f"https://www.data.gouv.fr/api/1/datasets/{q[1:]}/", timeout=60).json()]}
                else:
                    api = requests.get("https://www.data.gouv.fr/api/1/datasets/", params={"q": q, "page_size": 20}, timeout=60).json()
            except Exception as e:
                print(f"data.gouv.fr ({q}) : {e}", flush=True)
                continue
            for d in api.get("data", []):
                for r in d.get("resources", []):
                    u, ti, fm = r.get("url") or "", (r.get("title") or ""), (r.get("format") or "").lower()
                    seen.append(f"{d.get('title')} | {ti} | {fm} | {u}")
                    if not url and fm in ("csv", "zip") and ("geodae" in (u + ti).lower().replace("'", "").replace("é", "e") or "referentiel-dae" in u.lower()) and "region" not in (u + ti).lower():
                        url = u
            if url:
                break
        if not url:
            print("Référentiel Géo'DAE introuvable sur data.gouv.fr : rien n'est publié. Ressources vues :", flush=True)
            for x in seen[:80]:
                print("  " + x, flush=True)
            sys.exit(3)
        print(f"Source : {url}", flush=True)
        b = requests.get(url, timeout=300).content
    if b[:2] == b"PK":
        z = zipfile.ZipFile(io.BytesIO(b))
        b = z.read(next(n for n in z.namelist() if n.lower().endswith(".csv")))
    return b.decode("utf-8-sig")


# Le fichier national de data.gouv.fr (geodae.csv) a des noms de colonnes courts (c_…) et des booléens t/f :
# on les ramène aux noms du référentiel fourni par Hervé le 14 déc 2026.
NAT = {"identifiant_geodae_gid": "gid", "etat_fonctionnement": "c_etat_fonct", "latitude": "c_lat_coor1", "longitude": "c_long_coor1",
       "complement_emplacement": "c_acc_complt", "etage": "c_acc_etg", "situation_normalisee": "c_acc", "horaires_acces": "c_dispo_horaires",
       "derniere_maintenance": "c_dermnt", "exploitant_raison_sociale": "c_expt_rais", "commune_declaree": "c_com_nom"}
YES = {"t": "Oui", "true": "Oui", "f": "Non", "false": "Non"}


def norm(r):
    if "c_gid" not in r:
        return r
    o = {k: r.get(v, "") for k, v in NAT.items()}
    o["adresse_complete"] = " ".join(filter(None, [clean(r.get("c_adr_num")), clean(r.get("c_adr_voie"))]))
    for k, v in (("dae_mobile", "c_dae_mobile"), ("doublon_signale_source", "c_doublon"), ("acces_libre", "c_acc_lib")):
        o[k] = YES.get(str(r.get(v, "")).strip().lower(), r.get(v, ""))
    return o


def main():
    global TXT
    TXT = read_text()
    rows = map(norm, csv.DictReader(io.StringIO(TXT), delimiter=";"))
    items, seen = {}, set()
    for r in rows:
        if r.get("etat_fonctionnement") != "En fonctionnement" or r.get("dae_mobile") == "Oui" or r.get("doublon_signale_source") == "Oui":
            continue
        try:
            lat, lon = float(r["latitude"]), float(r["longitude"])
        except (TypeError, ValueError):
            continue
        if not (-60 < lat < 60 or 40 < lat < 52) or (lat == 0 and lon == 0):
            continue
        loc = clean(r.get("complement_emplacement"))
        et = clean(r.get("etage"), 20)
        if et and et not in ("0", "RDC", "rdc") and "étage" not in loc.lower():
            loc = f"{loc} ({'étage ' + et if et.lstrip('-').isdigit() else et})".strip()
        k = (round(lat, 4), round(lon, 4), loc.lower())
        if k in seen:
            continue
        seen.add(k)
        t = {"emergency": "defibrillator", "source": "geodae", "name": nice(r.get("exploitant_raison_sociale")),
             "addr:street": clean(r.get("adresse_complete") or " ".join(filter(None, [r.get("adresse_numero"), r.get("adresse_voie")]))),
             "addr:city": clean(r.get("commune_declaree"), 60)}
        if loc:
            t["defibrillator:location"] = loc
        sit = r.get("situation_normalisee")
        t["indoor"] = "yes" if sit == "Intérieur" else "no" if sit == "Extérieur" else ""
        h = clean(r.get("horaires_acces"), 120)
        if h.lower() not in NO_HOURS:
            t["opening_hours"] = h
        m = clean(r.get("derniere_maintenance"), 10)
        if len(m) >= 7 and "2001" <= m[:4] <= str(datetime.now().year):
            t["check_date"] = m[:7]  # date d'entretien déclarée (AAAA-MM) ; les dates fantaisistes (an 2000, 1970…) sont écartées
        if r.get("acces_libre") == "Oui":
            t["dae:libre"] = "yes"
        t = {a: b for a, b in t.items() if b}
        i = "gdae" + clean(r.get("identifiant_geodae_gid"), 20)
        items[i] = {"i": i, "lat": round(lat, 5), "lon": round(lon, 5), "t": t}
    if len(items) < 100000 and not SRC:
        print("Début du fichier lu :\n" + TXT[:1500], flush=True)
        print(f"Collecte anormale ({len(items)} défibrillateurs) : rien n'est publié.", flush=True)
        sys.exit(3)
    now = datetime.now(timezone.utc).isoformat()
    by = {}
    for it in items.values():
        by.setdefault(tile(it["lat"], it["lon"]), []).append(it)
    folder = OUT / "defibrillateurs"
    folder.mkdir(parents=True, exist_ok=True)
    big = 0
    for k, lst in by.items():
        txt = json.dumps({"updated": now, "items": sorted(lst, key=lambda x: x["i"])}, ensure_ascii=False, separators=(",", ":"))
        big = max(big, len(txt.encode()))
        (folder / f"{k}.json").write_text(txt, encoding="utf-8")
    (OUT / "index.json").write_text(json.dumps({"updated": now, "step": 0.25, "defibrillateurs": {"count": len(items), "tiles": len(by)}}), encoding="utf-8")
    (OUT.parent / "README.md").write_text("Défibrillateurs publiés chaque semaine pour l'appli IriScope, en tuiles d'un quart de degré.\n\n"
                                         "Données : base nationale Géo'DAE (ministère chargé de la Santé), Licence Ouverte Etalab.\n", encoding="utf-8")
    print(f"defibrillateurs : {len(items)} lieux, {len(by)} tuiles, la plus lourde {big // 1024} Ko", flush=True)
    print("PUBLICATION PRÊTE", flush=True)


if __name__ == "__main__":
    main()
