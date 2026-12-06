# Diagnostic parkings OpenStreetMap, un extrait Geofabrik à la fois (6 déc 2026, Hervé : toute la France, outre-mer, Jersey/Guernesey, Andorre).
# Ne publie rien : écrit un résumé chiffré (log) et un JSON (artefact) avec les parkings submersibles et à gabarit.
# Usage : python outils/diag-parkings-osm.py <chemin geofabrik sans -latest.osm.pbf> <sortie.json>
import json, re, sys, requests, osmium, tempfile, os
path, out = sys.argv[1], sys.argv[2]
if path.endswith(".pbf"):
    tmp = path  # extrait déjà téléchargé et filtré
else:
    url = f"https://download.geofabrik.de/{path}-latest.osm.pbf"
    tmp = os.path.join(tempfile.mkdtemp(), "x.osm.pbf")
    with requests.get(url, stream=True, timeout=120) as r:
        r.raise_for_status()
        with open(tmp, "wb") as f:
            for c in r.iter_content(1 << 20):
                f.write(c)
FLOOD = re.compile(r"mar[ée]e|submers|immerg|inond|tidal|flood|[Cc]oefficient|grande?s? mar|recouvr|high tide|spring tide", re.I)
KEYS_FLOOD = ("flood_prone", "hazard", "tidal", "description", "description:fr", "note", "note:fr", "inscription", "warning", "access:conditional", "name", "description:en", "note:en", "condition")
S = dict(parkings=0, publics=0, nommes=0, capacity=0, fee=0, fee_yes=0, charge=0, payment=0, hours=0, maxheight=0, maxlength=0, motorhome=0, caravans=0, hgv=0,
         cap_charging=0, cap_motorhome=0, hauteur_barrieres=0, bornes=0, bornes_operator=0, bornes_capacity=0, bornes_output=0, bornes_socket=0, bornes_tesla=0, bornes_sur_parking=0)
flood, gabarit, parks, bornes = [], [], [], []
class H(osmium.SimpleHandler):
    def center(self, o, kind):
        if kind == "n":
            return (o.location.lat, o.location.lon) if o.location.valid() else None
        pts = [(n.lat, n.lon) for n in o.nodes if n.location.valid()]
        return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)) if pts else None
    def look(self, o, kind):
        t = {x.k: x.v for x in o.tags}
        a = t.get("amenity")
        if a == "parking":
            c = self.center(o, kind)
            if not c:
                return
            S["parkings"] += 1
            pub = t.get("access") not in ("private", "no", "customers", "permissive_customers", "delivery") and t.get("parking") not in ("lane", "street_side", "on_kerb", "half_on_kerb", "layby", "carports", "garage_boxes")
            has = lambda *k: any(x in t for x in k)
            if pub:
                S["publics"] += 1
                for key, cond in (("nommes", "name" in t), ("capacity", "capacity" in t), ("fee", "fee" in t), ("fee_yes", t.get("fee") in ("yes", "conditional")), ("charge", has("charge", "fee:conditional", "charge:conditional")),
                                  ("payment", any(k.startswith("payment:") for k in t)), ("hours", "opening_hours" in t), ("maxheight", has("maxheight", "maxheight:physical")), ("maxlength", "maxlength" in t),
                                  ("motorhome", has("motorhome", "motor_vehicle:motorhome")), ("caravans", has("caravans", "caravan")), ("hgv", has("hgv", "capacity:hgv")),
                                  ("cap_charging", "capacity:charging" in t), ("cap_motorhome", "capacity:motorhome" in t)):
                    if cond:
                        S[key] += 1
                parks.append((c[0], c[1], t.get("name", "")))
            if any(k in t for k in KEYS_FLOOD) and any(FLOOD.search(str(t[k])) for k in KEYS_FLOOD if k in t and k != "name") or "flood_prone" in t or t.get("hazard", "").startswith("flood"):
                flood.append({"i": f"{kind}{o.id}", "lat": round(c[0], 5), "lon": round(c[1], 5), "t": {k: v[:160] for k, v in t.items() if k in KEYS_FLOOD + ("capacity", "fee", "parking", "access", "maxheight")}})
            if has("maxheight", "maxheight:physical", "maxlength", "motorhome", "caravans", "hgv", "capacity:motorhome", "caravan", "motor_vehicle:motorhome", "capacity:charging") and t.get("access") not in ("private", "no"):
                gabarit.append({"i": f"{kind}{o.id}", "lat": round(c[0], 5), "lon": round(c[1], 5), "t": {k: v[:100] for k, v in t.items() if k in ("name", "maxheight", "maxheight:physical", "maxlength", "motorhome", "caravans", "caravan", "hgv", "capacity:motorhome", "capacity:charging", "capacity", "fee", "access", "operator")}})
        elif a == "charging_station" and t.get("access") not in ("private", "no"):
            c = self.center(o, kind)
            if not c:
                return
            S["bornes"] += 1
            S["bornes_operator"] += bool(t.get("operator") or t.get("brand") or t.get("network"))
            S["bornes_capacity"] += "capacity" in t
            S["bornes_output"] += any(re.match(r"socket:.*:output$", k) for k in t) or "charging_station:output" in t
            S["bornes_socket"] += any(re.match(r"socket:[a-z0-9_]+$", k) for k in t)
            S["bornes_tesla"] += bool(re.search("tesla", (t.get("operator", "") + t.get("brand", "") + t.get("network", "")), re.I) or any("tesla" in k for k in t))
            bornes.append(c)
        elif t.get("barrier") == "height_restrictor" and (t.get("maxheight") or t.get("maxheight:physical")):
            S["hauteur_barrieres"] += 1
    def node(self, o): self.look(o, "n")
    def way(self, o): self.look(o, "w")
H().apply_file(tmp, locations=True)
grid = {}
for la, lo, n in parks:
    grid.setdefault((round(la, 3), round(lo, 3)), []).append((la, lo))
def near(c):
    for dx in (-.001, 0, .001):
        for dy in (-.001, 0, .001):
            for la, lo in grid.get((round(c[0] + dx, 3), round(c[1] + dy, 3)), []):
                if abs(la - c[0]) < .0005 and abs(lo - c[1]) < .0007:
                    return True
    return False
S["bornes_sur_parking"] = sum(near(c) for c in bornes)
print(path, json.dumps(S))
print("flood/maree :", len(flood), "| gabarit/interdictions :", len(gabarit))
for f in flood[:25]:
    print("  FLOOD", json.dumps(f, ensure_ascii=False)[:420])
json.dump({"stats": S, "flood": flood, "gabarit": gabarit}, open(out, "w"), ensure_ascii=False)
