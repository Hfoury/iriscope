# Constantes de marée FES2022 pour IriScope (2 déc 2026, demande d'Hervé : heures et hauteurs justes, comme l'annuaire).
# Lancé à la main (workflow fes-marees.yml), une fois : les constantes harmoniques ne changent pas d'une année sur l'autre.
# 1. Télécharge depuis le FTP AVISO (identifiants AVISO_USER / AVISO_PASS, secrets du dépôt) les ondes de FES2022b
#    « ocean_tide_extrapolated » (grille 1/30°), une à une pour économiser le disque.
# 2. Garde les mailles d'eau proches des côtes françaises (métropole, Corse, outre-mer) et les découpe en tuiles d'un quart de degré :
#    <sortie>/marees/<lat>_<lon>.json = {"w": [ondes], "p": [[lat, lon, A1 mm, G1 dixièmes de degré, A2, G2, ...], ...]}
# 3. Ajoute les niveaux moyens des ports du Shom (« Références Altimétriques Maritimes », Licence Ouverte 2.0) :
#    <sortie>/marees/ports.json = [[nom, lat, lon, niveau moyen au-dessus du zéro hydrographique en m], ...]
# Licence FES2022 : usage commercial permis pour les hauteurs ; citer « FES2022 … made freely available by AVISO »,
# DOI 10.24400/527896/A01-2024.004 ; les valeurs dérivées (constantes extraites) peuvent être diffusées.
import ftplib
import io
import json
import lzma
import math
import os
import shutil
import sys
import tempfile
import time
from collections import defaultdict
from pathlib import Path

import numpy as np
import requests
from netCDF4 import Dataset

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "sortie") / "marees"
HOST = "ftp-access.aviso.altimetry.fr"
# zones (lat min, lat max, lon min, lon max) en degrés, lon −180..180
ZONES = {
    "metropole": (41.2, 51.3, -5.4, 9.7),
    "antilles": (14.2, 16.7, -62.0, -60.6),
    "guyane": (3.9, 6.1, -54.7, -51.4),
    "reunion": (-21.5, -20.7, 55.1, 55.95),
    "mayotte": (-13.2, -12.4, 44.9, 45.4),
    "spm": (46.65, 47.2, -56.5, -56.05),
}
# ondes principales d'abord : si le temps manque, ce qui est publié sert déjà (9 déc 2026, run annulé à 240 min sans rien publier)
FIRST = ["M2", "S2", "N2", "K2", "K1", "O1", "P1", "Q1", "M4", "MS4", "MN4", "Nu2", "Mu2", "L2", "2N2", "T2", "M6", "Sa", "Ssa", "Lambda2", "R2", "S1"]
BUDGET_MIN = float(os.environ.get("FES_BUDGET_MIN", "320"))  # au-delà, on arrête de télécharger et on publie ce qu'on a
WAVES_OK = {"2n2": "2N2", "eps2": "Eps2", "j1": "J1", "k1": "K1", "k2": "K2", "l2": "L2", "lambda2": "Lambda2", "m2": "M2",
            "m3": "M3", "m4": "M4", "m6": "M6", "m8": "M8", "mf": "Mf", "mks2": "MKS2", "mm": "Mm", "mn4": "MN4", "ms4": "MS4",
            "msf": "MSf", "msqm": "MSqm", "mtm": "Mtm", "mu2": "Mu2", "n2": "N2", "n4": "N4", "nu2": "Nu2", "o1": "O1", "p1": "P1",
            "q1": "Q1", "r2": "R2", "s1": "S1", "s2": "S2", "s4": "S4", "sa": "Sa", "ssa": "Ssa", "t2": "T2"}


def find_dir(ftp):
    """Cherche le dossier fes2022b/ocean_tide_extrapolated sur le FTP (chemin non documenté précisément)."""
    for guess in ["/auxiliary/tide_model/fes2022b/ocean_tide_extrapolated", "/auxiliary/tide_model/fes2022b/ocean_tide_extrapolated/"]:
        try:
            ftp.cwd(guess)
            return guess
        except ftplib.error_perm:
            pass
    seen, todo = set(), ["/"]
    while todo:
        d = todo.pop(0)
        if d in seen or d.count("/") > 5:
            continue
        seen.add(d)
        try:
            names = ftp.nlst(d)
        except ftplib.error_perm:
            continue
        for n in names:
            full = n if n.startswith("/") else d.rstrip("/") + "/" + n
            low = full.lower()
            if low.endswith("ocean_tide_extrapolated") and "fes2022" in low:
                return full
            if any(k in low for k in ("auxiliary", "tide", "fes")) and "." not in full.rsplit("/", 1)[-1]:
                todo.append(full)
    raise SystemExit("Dossier FES2022 introuvable sur le FTP AVISO (accès pas encore validé ?)")


def wave_of(name):
    base = name.lower().split("/")[-1].split(".")[0]
    for part in (base.split("_")[0], base):
        if part in WAVES_OK:
            return WAVES_OK[part]
    return None


def read_grid(path):
    ds = Dataset(path)
    v = ds.variables
    lat = np.array(v[[k for k in v if k.lower().startswith("lat")][0]][:])
    lon = np.array(v[[k for k in v if k.lower().startswith("lon")][0]][:])
    ak = [k for k in v if "amp" in k.lower()][0]
    pk = [k for k in v if "pha" in k.lower()][0]
    scale = 0.01 if getattr(v[ak], "units", "cm").strip().lower() in ("cm", "centimeters", "centimetres") else 1.0
    return ds, lat, lon, v[ak], v[pk], scale


def lon_indices(lon, lo0, lo1):
    """Indices des colonnes dont la longitude (ramenée à −180..180) est dans [lo0, lo1], d'ouest en est, sans doublon (360 = 0).
    10 déc 2026 : l'ancien découpage min..max faisait le tour du globe pour la métropole (longitudes de part et d'autre de 0 sur une grille 0..360)."""
    l180 = np.where(lon > 180, lon - 360, lon)
    jj = [j for j in np.where((l180 >= lo0) & (l180 <= lo1))[0] if lon[j] < 360]
    return np.array(sorted(jj, key=lambda j: l180[j]), dtype=int)


def neighbours(vals, grid, wrap):
    """Pour chaque valeur, les indices (bas, haut) des mailles de « grid » (pas régulier) qui l'encadrent ; bas = haut si elle tombe sur une maille."""
    step = (grid[-1] - grid[0]) / (len(grid) - 1)
    f = (vals - grid[0]) / step
    lo, hi = np.floor(f + 1e-3).astype(int), np.ceil(f - 1e-3).astype(int)
    if wrap:
        n = len(grid) - 1 if abs((grid[-1] - grid[0]) - 360) < step / 2 else len(grid)  # 360 = 0 répété ou non
        f = ((vals - grid[0]) % 360) / step
        lo, hi = np.floor(f + 1e-3).astype(int) % n, np.ceil(f - 1e-3).astype(int) % n
    else:
        lo, hi = np.clip(lo, 0, len(grid) - 1), np.clip(hi, 0, len(grid) - 1)
    return lo, hi


def true_flags(valid, lat_t, lon_t, lats, lons):
    """Tableau lats × lons : True si toutes les mailles de la grille non prolongée qui entourent le point sont valides."""
    i0, i1 = neighbours(lats, lat_t, False)
    j0, j1 = neighbours(lons, lon_t, True)
    out = np.ones((len(lats), len(lons)), dtype=bool)
    for i in (i0, i1):
        for j in (j0, j1):
            out &= valid[np.ix_(i, j)]
    return out


def box(V, ii, jj):
    """Lit la boîte lignes ii (contiguës) × colonnes jj (une ou deux plages contiguës) d'une variable, NaN là où elle est masquée."""
    runs, start = [], 0
    for k in range(1, len(jj) + 1):
        if k == len(jj) or jj[k] != jj[k - 1] + 1:
            runs.append((int(jj[start]), int(jj[k - 1])))
            start = k
    parts = [np.ma.filled(np.ma.asarray(V[int(ii.min()):int(ii.max()) + 1, j0:j1 + 1]).astype(float), np.nan) for (j0, j1) in runs]
    return np.concatenate(parts, axis=1)


def main():
    user, pwd = os.environ.get("AVISO_USER"), os.environ.get("AVISO_PASS")
    if not user or not pwd:
        raise SystemExit("Secrets AVISO_USER et AVISO_PASS absents")
    OUT.mkdir(parents=True, exist_ok=True)
    def connect():
        f = ftplib.FTP(HOST, timeout=120)
        f.login(user, pwd)
        f.set_pasv(True)
        return f

    ftp = connect()
    d = find_dir(ftp)
    files = sorted((n for n in ftp.nlst(d) if wave_of(n)),
                   key=lambda n: (FIRST.index(wave_of(n)) if wave_of(n) in FIRST else len(FIRST), n))
    print("Dossier", d, ":", len(files), "ondes", flush=True)
    t0 = time.time()
    ports = read_ram()
    pts = {}  # (zone, i, j) -> {"lat", "lon", onde: (A, G)}
    tmp = Path(tempfile.mkdtemp())

    def fetch(full, w):
        """Télécharge un fichier d'onde (5 essais, reconnexion : le serveur AVISO coupe parfois, 9 déc 2026) et le décompresse. None si échec."""
        nonlocal ftp
        t1 = time.time()
        raw = tmp / "onde.nc.xz"
        ok = False
        for essai in range(1, 6):
            try:
                with open(raw, "wb") as f:
                    ftp.retrbinary("RETR " + full, f.write, blocksize=1 << 20)
                ok = True
                break
            except (OSError, EOFError, ftplib.Error) as e:
                print(f"{w} : essai {essai} raté ({type(e).__name__}: {e}), reconnexion", flush=True)
                try:
                    ftp.close()
                except Exception:
                    pass
                time.sleep(30 * essai)
                try:
                    ftp = connect()
                except (OSError, EOFError, ftplib.Error) as e2:
                    print(f"reconnexion ratée ({type(e2).__name__}: {e2})", flush=True)
        if not ok:
            return None
        print(f"{w} téléchargé : {raw.stat().st_size / 1e6:.0f} Mo en {time.time() - t1:.0f} s", flush=True)
        nc = tmp / "onde.nc"
        if full.endswith(".xz"):
            with lzma.open(raw) as src, open(nc, "wb") as dst:
                shutil.copyfileobj(src, dst, 1 << 22)
            raw.unlink()
        else:
            raw.rename(nc)
        return nc

    # 12 déc 2026 (demande d'Hervé) : le fichier M2 NON prolongé (dossier voisin « ocean_tide ») dit quelles mailles sont de vraies
    # valeurs d'océan calculées et lesquelles sont du remplissage (autour de Brest, tout l'est de 4,57° O valait 2,19 m / 100°).
    parent = d.rstrip("/").rsplit("/", 1)[0]
    # le dossier s'appelle « ocean_tide_20241025 » (vu le 12 déc 2026), le nom daté peut changer : on prend le plus récent de ce genre
    cands = sorted(n.rstrip("/").rsplit("/", 1)[-1] for n in ftp.nlst(parent))
    cands = [c for c in cands if c.startswith("ocean_tide") and "extrapolated" not in c and "non_structured" not in c]
    d_true = parent + "/" + (cands[-1] if cands else "ocean_tide")
    print("Dossier non prolongé :", d_true, flush=True)
    try:
        m2 = [n for n in ftp.nlst(d_true) if wave_of(n) == "M2"]
    except ftplib.Error as e:
        m2 = []
        print("Lecture de", d_true, "impossible :", e, flush=True)
    if not m2:
        parent = d_true.rsplit("/", 1)[0]
        print("Contenu de", parent, ":", ftp.nlst(parent), flush=True)
        raise SystemExit("Fichier M2 non prolongé introuvable : rien n'est lancé")
    nc = fetch(m2[0] if m2[0].startswith("/") else d_true + "/" + m2[0], "M2 non prolongé")
    if nc is None:
        raise SystemExit("Téléchargement du M2 non prolongé raté")
    ds, lat_t, lon_t, A, G, _ = read_grid(nc)
    # 13 déc 2026 : la grille non prolongée n'est PAS la même que la prolongée (run 49037582694) : on garde tout son masque
    # et chaque point publié est « vrai » si toutes les mailles non prolongées qui l'entourent (1, 2 ou 4) sont valides.
    valid_t = ~(np.ma.getmaskarray(A[:]) | np.ma.getmaskarray(G[:]))
    valid_t &= ~np.isnan(np.ma.filled(A[:].astype(float), np.nan))
    lat_t, lon_t = np.array(lat_t, dtype=float), np.array(lon_t, dtype=float)
    print("Grille non prolongée :", valid_t.shape, "lat", lat_t[:2], lat_t[-1], "lon", lon_t[:2], lon_t[-1], "; mailles valides", int(valid_t.sum()), flush=True)
    ds.close()
    nc.unlink()
    true = {}

    for n in files:
        w = wave_of(n)
        if (time.time() - t0) / 60 > BUDGET_MIN:
            print("Temps écoulé : arrêt avant", w, "; ondes restantes non lues", flush=True)
            break
        t1 = time.time()
        full = n if n.startswith("/") else d.rstrip("/") + "/" + n
        nc = fetch(full, w)
        if nc is None:
            print("Abandon à", w, ": on publie les ondes déjà lues", flush=True)
            break
        ds, lat, lon, A, G, scale = read_grid(nc)
        if not true:
            print("Grille prolongée :", (len(lat), len(lon)), "lat", lat[:2], lat[-1], "lon", lon[:2], lon[-1], flush=True)
        lon180 = np.where(lon > 180, lon - 360, lon)
        for z, (la0, la1, lo0, lo1) in ZONES.items():
            ii = np.where((lat >= la0) & (lat <= la1))[0]
            jj = lon_indices(lon, lo0, lo1)
            if not len(ii) or not len(jj):
                continue
            if z not in true:
                true[z] = true_flags(valid_t, lat_t, lon_t, np.array(lat[ii.min():ii.max() + 1], dtype=float), np.array(lon[jj], dtype=float))
                print(z, ": points vrais", int(true[z].sum()), "sur", true[z].size, flush=True)
            a = box(A, ii, jj) * scale
            g = box(G, ii, jj)
            # le fichier « extrapolated » est prolongé sur les terres : pas de masque de rivage possible, on garde toutes les mailles valides de la boîte
            for (i, j) in np.argwhere(~np.isnan(a) & ~np.isnan(g)):
                key = (z, int(i), int(j))
                p = pts.setdefault(key, {"lat": float(lat[ii.min() + i]), "lon": float(lon180[jj[j]]), "v": int(true[z][i, j])})
                p[w] = (float(a[i, j]), float(g[i, j]) % 360)
        ds.close()
        nc.unlink()
        print(w, "lu,", len(pts), "points,", f"{(time.time() - t0) / 60:.0f} min depuis le début", flush=True)
        write_out(pts, ports)
    try:
        ftp.quit()
    except Exception:
        pass
    waves, tiles = write_out(pts, ports)
    print(len(tiles), "tuiles,", len(pts), "points,", len(ports), "ports,", len(waves), "ondes", flush=True)
    # garde-fou (10 déc 2026 : une extraction « réussie » n'avait aucun point sur la côte bretonne)
    d, v = min(((math.hypot((p["lat"] - 48.3829) * 111, (p["lon"] + 4.4948) * 74), p["v"]) for p in pts.values()), default=(1e9, 0))
    print(f"Point le plus proche de Brest : {d:.1f} km, drapeau {v} ; mailles vraies : {sum(p['v'] for p in pts.values())} sur {len(pts)}", flush=True)
    if d > 10:
        raise SystemExit("Aucun point FES près de Brest : extraction fausse, rien n'est publié")


def write_out(pts, ports):
    """Écrit tuiles, ports et index avec les ondes déjà lues (appelé après chaque onde)."""
    waves = sorted({w for p in pts.values() for w in p if w not in ("lat", "lon", "v")})
    tiles = defaultdict(list)
    for p in pts.values():
        row = [round(p["lat"], 4), round(p["lon"], 4)]
        for w in waves:
            A_, G_ = p.get(w, (0.0, 0.0))
            row += [round(A_ * 1000), round(G_ * 10)]
        row.append(p["v"])  # dernier champ : 1 = vraie maille d'océan FES, 0 = valeur prolongée (remplissage)
        tiles[f"{math.floor(p['lat'] * 4) / 4:g}_{math.floor(p['lon'] * 4) / 4:g}"].append(row)
    for k, rows in tiles.items():
        (OUT / f"{k}.json").write_text(json.dumps({"w": waves, "v": 1, "p": rows}, separators=(",", ":")))
    (OUT / "ports.json").write_text(json.dumps(ports, ensure_ascii=False, separators=(",", ":")))
    (OUT / "index.json").write_text(json.dumps({"tuiles": sorted(tiles), "ondes": waves, "points": len(pts), "ports": len(ports),
                                                "drapeau": "dernier champ de chaque point : 1 = vraie maille FES, 0 = valeur prolongée ; tuile marquée \"v\":1",
                                                "source": "FES2022 (CNES, LEGOS, NOVELTIS, CLS ; AVISO) DOI 10.24400/527896/A01-2024.004 ; niveaux moyens Shom RAM (Licence Ouverte 2.0)"},
                                               ensure_ascii=False))
    return waves, tiles


def read_ram():
    """Niveaux moyens (NM) des ports du Shom, au-dessus du zéro hydrographique."""
    import py7zr
    import shapefile
    url = "https://services.data.shom.fr/public/download/prepackageGroup/RAM_PACK_DL/prepackage/RAM_PACK/file/RAM_PACK.7z"
    r = requests.get(url, timeout=300)
    r.raise_for_status()
    tmp = Path(tempfile.mkdtemp())
    with py7zr.SevenZipFile(io.BytesIO(r.content)) as z:
        z.extractall(tmp)
    out = []
    for dbf in tmp.rglob("*.dbf"):
        sf = shapefile.Reader(str(dbf.with_suffix("")))
        names = [f[0] for f in sf.fields[1:]]
        print("RAM", dbf.name, names)
        for rec in sf.iterRecords():
            row = dict(zip(names, rec))
            try:
                nm = float(str(row.get("NM", "")).replace(",", "."))
                la = float(str(row.get("LATITUDE", "")).replace(",", "."))
                lo = float(str(row.get("LONGITUDE", "")).replace(",", "."))
            except ValueError:
                continue
            out.append([str(row.get("SITE", "")).strip(), round(la, 5), round(lo, 5), round(nm, 3)])
    print(len(out), "ports RAM, exemples :", [p for p in out if p[0].lower() in ("brest", "douarnenez", "le havre", "trouville")][:6])
    return out


if __name__ == "__main__":
    main()
