# Secours OpenStreetMap (30 nov 2026, demande d'Hervé : « OpenStreetMap ne répond pas » trop souvent).
# Une fois par semaine : extraits Geofabrik de la France (anciennes régions + territoires d'outre-mer), lus avec PyOsmium,
# comme le dépôt BOULANGERIES-FRANCE. On en tire les restaurants (et épiceries fines, fromageries, produits de la ferme,
# brasseries artisanales) et les cinémas, découpés en tuiles d'un quart de degré (environ 28 km × 19 km).
# L'appli lit d'abord ces tuiles ; les serveurs Overpass ne servent plus qu'en secours.
# Sortie : <dossier>/osm/<restos|cinemas|bornes|decheteries|pharmacies>/<lat>_<lon>.json, <dossier>/osm/index.json
# Données : © les contributeurs d'OpenStreetMap (ODbL), extraits Geofabrik. Gratuit, sans clé.
# Usage : python outils/osm-lieux.py sortie            (tout télécharger)
#         python outils/osm-lieux.py sortie f1.osm ...  (essai sur des fichiers locaux, sans téléchargement ni contrôle du volume)
import csv
import io
import json
import math
import re
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

import osmium
import requests

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "sortie") / "osm"
LOCAL = sys.argv[2:]
BASE = "https://download.geofabrik.de/europe/france"
REGIONS = [
    "alsace", "aquitaine", "auvergne", "basse-normandie", "bourgogne",
    "bretagne", "centre", "champagne-ardenne", "corse", "franche-comte",
    "haute-normandie", "ile-de-france", "languedoc-roussillon", "limousin",
    "lorraine", "midi-pyrenees", "nord-pas-de-calais", "pays-de-la-loire",
    "picardie", "poitou-charentes", "provence-alpes-cote-d-azur", "rhone-alpes",
]
# territoires d'outre-mer publiés par Geofabrik sous la France : un échec ici n'empêche pas la publication
OUTRE_MER = ["guadeloupe", "guyane", "martinique", "mayotte", "reunion"]
# 3 déc 2026 (Hervé : « Mes lieux » partout, outre-mer, îles anglo-normandes et Andorre compris) : autres territoires, chemins Geofabrik sous
# https://download.geofabrik.de/. Une adresse qui n'existe pas n'empêche pas la publication : elle est notée dans « missing » de index.json.
TERRITOIRES = {
    "andorre": "europe/andorra",
    "anglo-normandes": "europe/guernsey-jersey",
    "nouvelle-caledonie": "australia-oceania/new-caledonia",
    "polynesie": "australia-oceania/polynesie-francaise",
    "wallis-futuna": "australia-oceania/wallis-et-futuna",
}
# Saint-Barthélemy et Saint-Martin sont dans l'extrait « guadeloupe » ; Saint-Pierre-et-Miquelon n'a pas d'extrait Geofabrik (vérifié le 3 déc 2026).
RESTO_AMENITY = {"restaurant", "fast_food"}
RESTO_SHOP = {"deli", "cheese", "farm"}
# 30 nov 2026 (Hervé : bornes et déchèteries lentes) : bornes de recharge, déchèteries et pharmacies, avec leurs balises utiles
# gardées telles quelles (champ « t »), pour que l'appli les lise comme une réponse Overpass.
KEEP = {"name", "operator", "network", "description", "amenity", "recycling_type", "opening_hours", "phone", "contact:phone",
        "website", "contact:website", "addr:housenumber", "addr:street", "addr:city", "capacity", "fee", "access", "lit", "capacity:disabled",
        "charging_station:output", "leisure", "emergency", "motorhome", "wheelchair", "toilets:wheelchair", "defibrillator:location", "drinking_water", "shop", "repair_cafe", "covered", "indoor", "tourism", "guest_house", "stars", "pets", "dog", "pets_allowed", "animals", "url", "brand", "maxheight", "maxheight:physical", "maxlength", "barrier", "parking", "supervised", "fee:conditional", "capacity:motorhome", "hgv", "maxstay", "self_harvesting", "pick_your_own", "self_harvest", "produce", "crop", "addr:postcode", "contact:email", "email"}
# Recycleries, ressourceries, Emmaüs, repair cafés (même règle que l'appli, src/waste.js). Les déchèteries dont le nom dit
# « ressourcerie » sont déjà dans les tuiles des déchèteries : l'appli lit les deux.
REUSE = re.compile(r"recycl|ressourc|emma[uü]s|r[ée]emploi|repair|trocante|troc", re.I)
# Aires de covoiturage : Base nationale des lieux de covoiturage (transport.data.gouv.fr, Licence Ouverte), un simple fichier CSV
BNLC = "https://raw.githubusercontent.com/etalab/transport-base-nationale-covoiturage/main/bnlc-.csv"


# 1 déc 2026 (Hervé : « Fort-de-France, plusieurs résultats à zéro ») : les deux référentiels de boulangeries et de stations Total
# (dépôts BOULANGERIES-FRANCE et STATIONS-TOTAL-FRANCE) ne contiennent que l'Hexagone. Pour l'outre-mer on lit OpenStreetMap :
# boulangeries (shop=bakery) et stations Total (amenity=fuel dont le nom, la marque ou l'exploitant dit « total »), tuiles « boulangeries-om » et « stations-om ».
TOTAL = re.compile(r"total", re.I)


def om_kind(t):
    if t.get("shop") == "bakery":
        return "boulangeries-om"
    if t.get("amenity") == "fuel" and TOTAL.search(f"{t.get('name', '')} {t.get('brand', '')} {t.get('operator', '')}"):
        return "stations-om"
    return None


LODGING = {"camp_site", "caravan_site", "chalet", "guest_house", "hostel", "apartment", "wilderness_hut", "alpine_hut"}


def extra_kind(t):
    a = t.get("amenity")
    if a == "charging_station":
        return None if t.get("access") in ("private", "no") else "bornes"
    if a == "pharmacy":
        return "pharmacies"
    if t.get("tourism") in LODGING:  # 1 déc 2026 : hébergements (campings, gîtes, chambres d'hôtes…) lus dans nos tuiles
        return "hebergements"
    if a == "marketplace":  # 1 déc 2026 (Hervé : les marchés « moulinent ») : lus dans nos tuiles plutôt que sur Overpass
        return "marches"
    if a == "waste_transfer_station" or (a == "recycling" and t.get("recycling_type") == "centre"):
        return "decheteries"
    if a == "car_pooling":
        return None if t.get("access") in ("private", "no") else "covoiturage"
    if t.get("repair_cafe") == "yes" or (t.get("shop") == "second_hand" and REUSE.search(f"{t.get('name', '')} {t.get('operator', '')}")):
        return "recycleries"
    return None


CUEILLETTE_NOM = re.compile(r"(^|[^a-zà-ÿ])(auto-?|libre[- ])?cueillettes?([^a-zà-ÿ]|$)", re.I)
CUEILLETTE_PAS = re.compile(r"champignon|plantes sauvages|cbd|restaurant|bistrot|tisane", re.I)


def cueillette_par_nom(t):
    n = t.get("name") or ""
    if not CUEILLETTE_NOM.search(n) or CUEILLETTE_PAS.search(n) or t.get("highway") or t.get("amenity") or t.get("place") in ("village", "hamlet", "town", "city"):
        return False
    return t.get("shop") in ("farm", "greengrocer") or t.get("landuse") in ("farmland", "orchard", "farmyard", "vineyard", "greenhouse_horticulture") \
        or t.get("place") == "farm" or t.get("building") in ("farm", "barn")


def more_kinds(t):
    """Catégories de « Mes lieux » (3 déc 2026) : un même objet peut compter dans plusieurs (une aire de camping-cars est aussi un hébergement)."""
    a, out = t.get("amenity"), []
    acc = t.get("access")
    if a == "toilets" and acc not in ("private", "customers", "no"):
        out.append("toilettes")
    if a == "drinking_water" and acc not in ("private", "no") and t.get("drinking_water") != "no":
        out.append("eau")
    if a == "shower" and acc not in ("private", "no"):
        out.append("douches")
    if t.get("shop") == "laundry" or a == "laundry":
        out.append("laveries")
    if a == "sanitary_dump_station" and acc not in ("private", "no"):
        out.append("vidange")
    if t.get("tourism") == "caravan_site" or (a == "parking" and t.get("motorhome") == "yes"):
        out.append("campingcars")
    # 3 déc 2026 (Hervé) : parkings avec barrière de gabarit et parkings pour camping-cars, vans et fourgons (hauteur maxi, tag motorhome)
    if (a == "parking" and acc not in ("private", "no") and (t.get("maxheight") or t.get("maxheight:physical") or t.get("motorhome") in ("yes", "designated", "no") or t.get("capacity:motorhome"))) \
            or (t.get("barrier") == "height_restrictor" and (t.get("maxheight") or t.get("maxheight:physical"))):
        out.append("parkings-gabarit")
    # 3 déc 2026 (carte « Se garer », idée de Régis) : parkings publics qui comptent (nommés, souterrains ou à étages, ou 30 places et plus)
    if a == "parking" and acc not in ("private", "no", "customers", "permissive_customers", "delivery") and t.get("parking") not in ("lane", "street_side", "layby", "on_kerb", "half_on_kerb", "carports", "garage_boxes", "rooftop_private"):
        try:
            cap = int(str(t.get("capacity", "0")).strip())
        except ValueError:
            cap = 0
        if t.get("name") or t.get("parking") in ("multi-storey", "underground") or cap >= 30:
            out.append("parkings")
    # 3 déc 2026 (Hervé) : cueillettes à la ferme (on cueille soi-même), lues dans les extraits plutôt que sur Overpass (saturé)
    # 21 déc 2026 (choix d'Hervé : sources libres) : ces balises ne couvrent qu'une poignée de fermes en France ; on prend aussi les fermes
    # NOMMÉES « Cueillette de… » (ferme, primeur de la ferme, verger, champ), sans les rues, restaurants, épiceries ni crèches « L'Accueillette »
    if "yes" in (t.get("self_harvesting"), t.get("pick_your_own"), t.get("self_harvest")) or cueillette_par_nom(t):
        out.append("cueillettes")
    if t.get("leisure") == "playground" and acc not in ("private", "no"):
        out.append("jeux")
    if t.get("emergency") == "defibrillator" and acc not in ("private", "no"):
        out.append("defibrillateurs")
    # 16 déc 2026 (Hervé : « je n'ai pas le nom des stations-service ») : stations et supermarchés nommés, pour retrouver l'enseigne
    # d'une station du fichier officiel des prix (qui ne donne que l'adresse) sans interroger Overpass depuis le téléphone
    if (a == "fuel" or t.get("shop") in ("supermarket", "hypermarket")) and (t.get("brand") or t.get("name") or t.get("operator")):
        out.append("enseignes")
    return out


# 31 déc 2026 (Hervé : « j'ai choisi Mairies, je n'ai pas l'icône de la mairie » ; les serveurs Overpass répondaient « trop occupé ») :
# la cinquantaine de sortes de lieux que chacun peut ajouter à « Mes lieux » (mairies, fleuristes, coiffeurs…) est lue ici aussi.
# outils/extra-lieux.json reprend tels quels les filtres de l'appli (src/extraplaces.js) : { "x-mairies": [[["amenity", "=", "townhall", 0]]], … }
# Une sorte = plusieurs filtres possibles (l'un ou l'autre) ; un filtre = plusieurs conditions (toutes) : [clé, =|!=|~|!~|?, valeur, sans casse].
try:
    EXTRA_LIEUX = json.loads((Path(__file__).parent / "extra-lieux.json").read_text(encoding="utf-8"))
except Exception as e:
    EXTRA_LIEUX = {}
    print(f"extra-lieux.json illisible : {e}", flush=True)
EXTRA_KEYS = {c[0] for fs in EXTRA_LIEUX.values() for f in fs for c in f if c[1] in ("=", "~", "?")}
EXTRA_RE = {}


def cond_ok(t, c):
    k, op, v, nocase = c
    x = t.get(k)
    if op == "?":
        return x is not None
    if op == "=":
        return x == v
    if op == "!=":
        return x != v
    r = EXTRA_RE.get((v, nocase))
    if r is None:
        r = EXTRA_RE[(v, nocase)] = re.compile(v, re.I if nocase else 0)
    hit = x is not None and r.search(x) is not None
    return hit if op == "~" else not hit


def extra_lieux(t):
    if not EXTRA_KEYS.intersection(t):
        return []
    return [k for k, fs in EXTRA_LIEUX.items() if any(all(cond_ok(t, c) for c in f) for f in fs)]


def covoiturage():
    """Lieux de covoiturage ouverts de la base nationale, sous la même forme que les autres lieux. Une panne ne bloque rien."""
    out = {}
    try:
        res = requests.get(BNLC, timeout=(30, 120), headers={"User-Agent": "Iriscope/1.0 (https://iriscope-app.fr)"})
        res.raise_for_status()
        res.encoding = "utf-8"
        for r in csv.DictReader(io.StringIO(res.text)):
            if str(r.get("ouvert", "")).strip().lower() in ("false", "non", "0"):
                continue
            try:
                lat, lon = float(r["Ylat"]), float(r["Xlong"])
            except (KeyError, ValueError):
                continue
            if not (-90 <= lat <= 90 and -180 <= lon <= 180) or (lat == 0 and lon == 0):
                continue
            t = {"amenity": "car_pooling", "name": clean(r.get("nom_lieu"), 120)}
            for k, col, n in (("addr:street", "ad_lieu", 120), ("addr:city", "com_lieu", 80), ("kind", "type", 60), ("opening_hours", "horaires", 120)):
                if clean(r.get(col), n):
                    t[k] = clean(r.get(col), n)
            if str(r.get("nbre_pl") or "").strip().isdigit() and int(r["nbre_pl"]) > 0:
                t["capacity"] = str(int(r["nbre_pl"]))
            if str(r.get("nbre_pmr") or "").strip().isdigit() and int(r["nbre_pmr"]) > 0:
                t["capacity:disabled"] = str(int(r["nbre_pmr"]))
            if str(r.get("lumiere", "")).strip().lower() in ("true", "oui", "1"):
                t["lit"] = "yes"
            i = "bnlc" + clean(r.get("id_lieu"), 40)
            out[i] = {"i": i, "lat": round(lat, 5), "lon": round(lon, 5), "t": t}
    except Exception as e:
        print(f"Base nationale des lieux de covoiturage indisponible : {e}", flush=True)
        return {}
    print(f"covoiturage : {len(out)} lieux lus", flush=True)
    return out


def tile(lat, lon):
    return f"{math.floor(lat * 4)}_{math.floor(lon * 4)}"


def clean(v, n=200):
    return " ".join(str(v or "").split())[:n]


def addr(t):
    return clean(" ".join(filter(None, [t.get("addr:housenumber"), t.get("addr:street"), t.get("addr:city")])))


def site(t):
    w = clean(t.get("website") or t.get("contact:website") or t.get("url") or "")
    return w if w.startswith(("http://", "https://")) else ""


class Handler(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.restos = {}
        self.cines = {}
        self.om = False  # vrai pendant la lecture d'un extrait d'outre-mer
        self.extra = {"bornes": {}, "decheteries": {}, "pharmacies": {}, "recycleries": {}, "covoiturage": {}, "marches": {}, "hebergements": {}, "boulangeries-om": {}, "stations-om": {},
                      "parkings-gabarit": {}, "parkings": {}, "cueillettes": {}, "toilettes": {}, "eau": {}, "douches": {}, "laveries": {}, "vidange": {}, "campingcars": {}, "jeux": {}, "defibrillateurs": {}, "enseignes": {}}
        for k in EXTRA_LIEUX:
            self.extra[k] = {}

    def keep(self, obj, kind, t, ek):
        if kind == "n":
            if not obj.location.valid():
                return
            lat, lon = obj.location.lat, obj.location.lon
        else:
            pts = [(n.lat, n.lon) for n in obj.nodes if n.location.valid()]
            if not pts:
                return
            lat, lon = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
        tags = {k: clean(v, 160) for k, v in t.items() if k in KEEP or (ek == "bornes" and k.startswith("socket:") and v != "no")}
        i = f"{'node' if kind == 'n' else 'way'}{obj.id}"
        self.extra[ek][i] = {"i": i, "lat": round(lat, 5), "lon": round(lon, 5), "t": tags}

    def inspect(self, obj, kind):
        t = {tag.k: tag.v for tag in obj.tags}
        ek = extra_kind(t) or (om_kind(t) if self.om else None)
        if ek:
            self.keep(obj, kind, t, ek)
        for mk in more_kinds(t):
            self.keep(obj, kind, t, mk)
        for xk in extra_lieux(t):
            self.keep(obj, kind, t, xk)
        if not t.get("name"):
            return
        a, s, c = t.get("amenity"), t.get("shop"), t.get("craft")
        is_resto = a in RESTO_AMENITY or s in RESTO_SHOP or c == "brewery"
        is_cine = a == "cinema"
        if not (is_resto or is_cine):
            return
        if kind == "n":
            if not obj.location.valid():
                return
            lat, lon = obj.location.lat, obj.location.lon
        else:
            pts = [(n.lat, n.lon) for n in obj.nodes if n.location.valid()]
            if not pts:
                return
            lat, lon = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
        o = {"i": f"{'node' if kind == 'n' else 'way'}{obj.id}", "n": clean(t["name"], 120),
             "lat": round(lat, 5), "lon": round(lon, 5)}
        if addr(t):
            o["a"] = addr(t)
        if site(t):
            o["w"] = site(t)
        tel = clean(t.get("phone") or t.get("contact:phone"), 40)
        if tel:
            o["tel"] = tel
        # une enseigne nationale (balises brand / brand:wikidata / operator:wikidata) : l'appli l'écarte, comme avec Overpass
        if t.get("brand") or t.get("brand:wikidata") or t.get("operator:wikidata"):
            o["br"] = 1
        if t.get("operator"):
            o["op"] = clean(t["operator"], 80)
        if is_resto:
            r = dict(o)
            if t.get("opening_hours"):
                r["h"] = clean(t["opening_hours"], 160)
            if t.get("cuisine"):
                r["c"] = clean(t["cuisine"], 60)
            r["k"] = a if a in RESTO_AMENITY else (s if s in RESTO_SHOP else "brewery")
            self.restos[r["i"]] = r
        if is_cine:
            sc = t.get("screen") or t.get("screens")
            if sc and str(sc).isdigit():
                o["sc"] = int(sc)
            self.cines[o["i"]] = o

    def node(self, obj):
        self.inspect(obj, "n")

    def way(self, obj):
        self.inspect(obj, "w")


def download(url, path):
    headers = {"User-Agent": "Iriscope/1.0 (https://iriscope-app.fr ; tuiles OpenStreetMap hebdomadaires)"}
    for attempt in range(1, 7):
        try:
            size = 0
            with requests.get(url, headers=headers, stream=True, timeout=(30, 300)) as res:
                if res.status_code in (429, 500, 502, 503, 504):
                    raise requests.exceptions.HTTPError(f"HTTP {res.status_code}", response=res)
                res.raise_for_status()
                with path.open("wb") as out:
                    for chunk in res.iter_content(1024 * 1024):
                        out.write(chunk)
                        size += len(chunk)
            if size < 100 * 1024:
                raise RuntimeError(f"Extrait anormalement petit : {url}")
            print(f"Téléchargé {path.name} : {size / 1024 / 1024:.1f} Mio", flush=True)
            return
        except (requests.exceptions.RequestException, RuntimeError) as e:
            status = getattr(getattr(e, "response", None), "status_code", None)
            if status is not None and status not in (429, 500, 502, 503, 504):
                raise
            if attempt == 6:
                raise
            delay = min(15 * 2 ** (attempt - 1), 180)
            print(f"{url} indisponible ({e}), nouvel essai dans {delay} s", flush=True)
            time.sleep(delay)


def write(kind, items, updated):
    by = {}
    for it in items.values():
        by.setdefault(tile(it["lat"], it["lon"]), []).append(it)
    folder = OUT / kind
    folder.mkdir(parents=True, exist_ok=True)
    biggest = 0
    for t, lst in by.items():
        txt = json.dumps({"updated": updated, "items": sorted(lst, key=lambda x: x["i"])}, ensure_ascii=False, separators=(",", ":"))
        biggest = max(biggest, len(txt.encode()))
        (folder / f"{t}.json").write_text(txt, encoding="utf-8")
    print(f"{kind} : {len(items)} lieux, {len(by)} tuiles, la plus lourde {biggest // 1024} Ko", flush=True)
    return {"count": len(items), "tiles": len(by)}


def main():
    h = Handler()
    missing = []
    if LOCAL:
        for f in LOCAL:
            h.om = any(n in Path(f).name for n in OUTRE_MER + list(TERRITOIRES))
            h.apply_file(f, locations=True)
    else:
        with tempfile.TemporaryDirectory() as tmp:
            for i, name in enumerate(REGIONS + OUTRE_MER, 1):
                print(f"=== {i}/{len(REGIONS) + len(OUTRE_MER)} {name} ===", flush=True)
                p = Path(tmp) / f"{name}.osm.pbf"
                try:
                    download(f"{BASE}/{name}-latest.osm.pbf", p)
                except Exception as e:
                    if name in OUTRE_MER:
                        print(f"{name} ignoré : {e}", flush=True)
                        missing.append(name)
                        continue
                    raise
                h.om = name in OUTRE_MER
                h.apply_file(str(p), locations=True)
                p.unlink()
                print(f"cumul : {len(h.restos)} restos, {len(h.cines)} cinémas, " + ", ".join(f"{len(v)} {k}" for k, v in h.extra.items() if not k.startswith("x-")) + f", {sum(len(v) for k, v in h.extra.items() if k.startswith('x-'))} lieux à ajouter", flush=True)
            # autres territoires (Andorre, îles anglo-normandes, Nouvelle-Calédonie, Polynésie, Wallis-et-Futuna)
            for name, path in TERRITOIRES.items():
                print(f"=== {name} ===", flush=True)
                p = Path(tmp) / f"{name}.osm.pbf"
                try:
                    download(f"https://download.geofabrik.de/{path}-latest.osm.pbf", p)
                except Exception as e:
                    print(f"{name} ignoré : {e}", flush=True)
                    missing.append(name)
                    continue
                h.om = True
                h.apply_file(str(p), locations=True)
                p.unlink()
                print(f"cumul : " + ", ".join(f"{len(v)} {k}" for k, v in h.extra.items() if not k.startswith("x-")) + f", {sum(len(v) for k, v in h.extra.items() if k.startswith('x-'))} lieux à ajouter", flush=True)
        # contrôle minimal du volume : une collecte incomplète ne remplace jamais les tuiles en ligne
        if len(h.restos) < 60000 or len(h.cines) < 1000 or len(h.extra["pharmacies"]) < 12000 or len(h.extra["bornes"]) < 8000 or len(h.extra["decheteries"]) < 1500:
            print(f"Collecte anormale ({len(h.restos)} restos, {len(h.cines)} cinémas) : rien n'est publié.", flush=True)
            sys.exit(3)
    now = datetime.now(timezone.utc).isoformat()
    index = {"updated": now, "step": 0.25, "restos": write("restos", h.restos, now), "cinemas": write("cinemas", h.cines, now)}
    # aires de covoiturage : la base nationale d'abord, complétée par celles d'OpenStreetMap qui n'y sont pas (à plus de 150 m environ)
    cov = covoiturage()
    cells = {(round(v["lat"] / 0.0015), round(v["lon"] / 0.002)) for v in cov.values()}
    for i, v in h.extra["covoiturage"].items():
        a, b = round(v["lat"] / 0.0015), round(v["lon"] / 0.002)
        if not any((a + x, b + y) in cells for x in (-1, 0, 1) for y in (-1, 0, 1)):
            cov[i] = v
    h.extra["covoiturage"] = cov if (len(cov) > 1000 or LOCAL) else {}
    # 20 déc 2026 (Hervé : le marché de Châteauneuf-du-Faou manquait) : notre liste de complément des marchés, vérifiés un par un
    # (outils/marches-plus.json). Depuis le 22 déc : listes des villes, des départements (Finistère, Morbihan…) et des offices de
    # tourisme (DATAtourisme), chaque marché avec sa source (iri:src) et sa date de vérification (iri:vu). Elle passe devant : un marché de la collecte situé à moins de 250 m environ lui cède la place.
    try:
        plus = json.loads((Path(__file__).parent / "marches-plus.json").read_text(encoding="utf-8"))
    except Exception as e:
        plus = []
        print(f"marches-plus.json illisible : {e}", flush=True)
    plus_ids = {m.get("i") for m in plus if isinstance(m, dict)}
    for m in plus:
        if not isinstance(m, dict) or not m.get("i") or not isinstance(m.get("lat"), (int, float)) or not isinstance(m.get("lon"), (int, float)):
            continue
        for i, v in list(h.extra["marches"].items()):
            # un marché de la liste ne chasse jamais un autre marché de la liste (même place, autre jour)
            if i in plus_ids:
                continue
            if abs(v["lat"] - m["lat"]) < 0.0022 and abs(v["lon"] - m["lon"]) < 0.0033:
                del h.extra["marches"][i]
        # 22 déc 2026 : la liste officielle remplace aussi les marchés de la collecte qu'elle couvre (même marché un peu plus loin,
        # ou commune entièrement décrite par la liste du département), calculés à l'avance dans « remplace »
        for i in m.get("remplace") or []:
            h.extra["marches"].pop(i, None)
        t = dict(m.get("t") or {})
        t.setdefault("amenity", "marketplace")
        h.extra["marches"][m["i"]] = {"i": m["i"], "lat": round(m["lat"], 5), "lon": round(m["lon"], 5), "t": t}
    if plus:
        print(f"marchés de complément : {len(plus)}", flush=True)
    for k, v in h.extra.items():
        if v or k != "covoiturage":
            index[k] = write(k, v, now)
    if missing:
        index["missing"] = missing
    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False), encoding="utf-8")
    (OUT.parent / "README.md").write_text(
        "Restaurants et cinémas publiés chaque semaine pour l'appli IriScope, en tuiles d'un quart de degré.\n\n"
        "Données : © les contributeurs d'OpenStreetMap (ODbL), extraits Geofabrik.\n", encoding="utf-8")
    print("PUBLICATION PRÊTE", flush=True)


if __name__ == "__main__":
    main()
