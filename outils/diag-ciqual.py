# Lit la table officielle Ciqual de l'Anses (Licence Ouverte) et affiche, pour chaque aliment, les valeurs pour 100 g
# utiles aux recettes : énergie, protéines, glucides, sucres, lipides, acides gras saturés, fibres, sel.
# Outil de mesure : n'écrit rien dans le dépôt. Lancé à la main par diag-ciqual.yml.
import io, json, sys, urllib.request, urllib.parse

DIRECT = [
    "https://ciqual.anses.fr/cms/sites/default/files/inline-files/Table%20Ciqual%202020_FR_2020%2007%2007.xls",
]

def get(url, n=60):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (diagnostic)"})
    with urllib.request.urlopen(req, timeout=n) as r:
        return r.read()

def candidates():
    out = list(DIRECT)
    try:
        j = json.loads(get("https://www.data.gouv.fr/api/1/datasets/?q=" + urllib.parse.quote("table ciqual composition nutritionnelle") + "&page_size=10"))
        for d in j.get("data", []):
            if "ciqual" not in (d.get("title", "") + d.get("slug", "")).lower():
                continue
            print("# jeu data.gouv :", d.get("title"), "| licence", d.get("license"), "|", d.get("page"))
            for r in d.get("resources", []):
                u, f = r.get("url", ""), (r.get("format") or "").lower()
                print("#   ressource :", f, r.get("title"), u)
                if f in ("xls", "xlsx", "csv") or u.lower().endswith((".xls", ".xlsx", ".csv")):
                    out.append(u)
    except Exception as e:
        print("# data.gouv injoignable :", e)
    return out

def table(raw, url):
    import pandas as pd
    low = url.lower()
    if low.endswith(".csv"):
        for sep in (";", ",", "\t"):
            try:
                df = pd.read_csv(io.BytesIO(raw), sep=sep, dtype=str, encoding_errors="replace")
                if df.shape[1] > 10:
                    return df
            except Exception:
                pass
        raise ValueError("csv illisible")
    return pd.read_excel(io.BytesIO(raw), dtype=str)

WANT = [("nom", ["alim_nom_fr"]), ("kcal", ["kcal/100", "règlement ue"]), ("prot", ["protéines, n x 6.25", "protéines"]),
        ("gluc", ["glucides"]), ("sucres", ["sucres"]), ("lip", ["lipides"]), ("sat", ["ag saturés"]), ("fibres", ["fibres"]), ("sel", ["sel chlorure"])]

def pick(cols, keys, kcal=False):
    for c in cols:
        l = c.lower()
        if kcal:
            if "kcal" in l and "ue" in l:
                return c
        elif any(k in l for k in keys):
            return c
    if kcal:
        for c in cols:
            if "kcal" in c.lower():
                return c
    return None

for url in candidates():
    try:
        raw = get(url, 120)
        df = table(raw, url)
    except Exception as e:
        print("# échec", url, ":", e)
        continue
    cols = list(df.columns)
    sel = {k: pick(cols, keys, kcal=(k == "kcal")) for k, keys in WANT}
    print("# source lue :", url, "|", len(df), "lignes")
    print("# colonnes retenues :", json.dumps(sel, ensure_ascii=False))
    if not sel["nom"] or not sel["kcal"]:
        print("# colonnes :", cols[:80])
        continue
    grp = next((c for c in cols if c.lower() == "alim_grp_nom_fr"), None)
    code = next((c for c in cols if c.lower() == "alim_code"), None)
    print("\t".join(["code", "groupe"] + [k for k, _ in WANT]))
    for _, r in df.iterrows():
        v = [str(r[sel[k]]).strip() if sel[k] else "" for k, _ in WANT]
        print("\t".join([str(r[code]).strip() if code else "", str(r[grp]).strip()[:28] if grp else ""] + v))
    sys.exit(0)
print("# aucune source lisible")
sys.exit(1)
