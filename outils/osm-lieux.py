# Secours OpenStreetMap (30 nov 2026, demande d'Hervé : « OpenStreetMap ne répond pas » trop souvent).
# Une fois par semaine : extraits Geofabrik de la France (anciennes régions + territoires d'outre-mer), lus avec PyOsmium,
# comme le dépôt BOULANGERIES-FRANCE. On en tire les restaurants (et épiceries fines, fromageries, produits de la ferme,
# brasseries artisanales) et les cinémas, découpés en tuiles d'un quart de degré (environ 28 km × 19 km).
# L'appli lit d'abord ces tuiles ; les serveurs Overpass ne servent plus qu'en secours.
# Sortie : <dossier>/osm/restos/<lat>_<lon>.json, <dossier>/osm/cinemas/<lat>_<lon>.json, <dossier>/osm/index.json
# Données : © les contributeurs d'OpenStreetMap (ODbL), extraits Geofabrik. Gratuit, sans clé.
# Usage : python outils/osm-lieux.py sortie            (tout télécharger)
#         python outils/osm-lieux.py sortie f1.osm ...  (essai sur des fichiers locaux, sans téléchargement ni contrôle du volume)
import json
import math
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
RESTO_AMENITY = {"restaurant", "fast_food"}
RESTO_SHOP = {"deli", "cheese", "farm"}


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

    def inspect(self, obj, kind):
        t = {tag.k: tag.v for tag in obj.tags}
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
                h.apply_file(str(p), locations=True)
                p.unlink()
                print(f"cumul : {len(h.restos)} restos, {len(h.cines)} cinémas", flush=True)
        # contrôle minimal du volume : une collecte incomplète ne remplace jamais les tuiles en ligne
        if len(h.restos) < 60000 or len(h.cines) < 1000:
            print(f"Collecte anormale ({len(h.restos)} restos, {len(h.cines)} cinémas) : rien n'est publié.", flush=True)
            sys.exit(3)
    now = datetime.now(timezone.utc).isoformat()
    index = {"updated": now, "step": 0.25, "restos": write("restos", h.restos, now), "cinemas": write("cinemas", h.cines, now)}
    if missing:
        index["missing"] = missing
    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False), encoding="utf-8")
    (OUT.parent / "README.md").write_text(
        "Restaurants et cinémas publiés chaque semaine pour l'appli IriScope, en tuiles d'un quart de degré.\n\n"
        "Données : © les contributeurs d'OpenStreetMap (ODbL), extraits Geofabrik.\n", encoding="utf-8")
    print("PUBLICATION PRÊTE", flush=True)


if __name__ == "__main__":
    main()
