#!/usr/bin/env python3
"""Robot « Réseau » d'IriScope : cartes de couverture 4G annoncées par les opérateurs (Arcep, « Mon Réseau Mobile », licence ouverte)
découpées en petits morceaux que l'appli lit sans peser sur le téléphone.

Entrée  : https://data.arcep.fr/mobile/couvertures_theoriques/<trimestre>/Metropole/00_Metropole/*_4G_data.gpkg.7z (un fichier par opérateur)
Sortie  : <sortie>/index.json + <sortie>/<colonne>_<ligne>.json ; grille Lambert 93, cases de 250 m, morceaux de 200 x 200 cases (50 km).
          Par opérateur, une chaîne de séries « <longueur en chiffres><lettre> » : a = pas de couverture annoncée, b = limitée, c = bonne, d = très bonne.
Usage   : python3 reseau-couverture.py <dossier de travail> <dossier de sortie> [trimestre, ex. 2026_T3 ; défaut : le dernier publié]
Lancé chaque mois par .github/workflows/reseau.yml ; ne refait rien tant que le trimestre en ligne (EN_LIGNE = adresse de l'index publié) est le dernier paru.
"""
import sys, os, re, json, glob, sqlite3, struct, urllib.request
import numpy as np, py7zr, shapely
from rasterio import features
from rasterio.transform import from_origin

BASE = 'https://data.arcep.fr/mobile/couvertures_theoriques'
OPS = {'OF': 'orange', 'BOUY': 'bouygues', 'SFR0': 'sfr', 'FREE': 'free'}
CELL, N = 250, 200
X0, Y1 = 50000, 7150000            # coin haut gauche de la grille (Lambert 93)
COLS, ROWS = 4800, 4800            # 1 200 km x 1 200 km : toute la métropole, Corse comprise
LEVEL = {'CL': 1, 'BC': 2, 'TBC': 3}

def get(url, dest=None):
    req = urllib.request.Request(url, headers={'User-Agent': 'robot-reseau'})
    with urllib.request.urlopen(req, timeout=600) as r:
        if dest is None: return r.read().decode('utf-8', 'replace')
        with open(dest + '.part', 'wb') as f:
            while True:
                b = r.read(1 << 20)
                if not b: break
                f.write(b)
    os.replace(dest + '.part', dest)

def last_quarter():
    q = re.findall(r'(20\d\d_T[1-4])/index\.html', get(BASE + '/index.html'))
    return sorted(set(q))[-1]

def wkb_of(blob):
    # en-tête GeoPackage : « GP », version, drapeaux, srs, puis une enveloppe de taille variable, puis le WKB
    flags = blob[3]; env = (flags >> 1) & 7
    return bytes(blob[8 + {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[env]:])

def raster(gpkg):
    grid = np.zeros((ROWS, COLS), np.uint8)
    tr = from_origin(X0, Y1, CELL, CELL)
    db = sqlite3.connect(gpkg)
    table = db.execute('select table_name from gpkg_contents').fetchone()[0]
    geomcol = db.execute('select column_name from gpkg_geometry_columns').fetchone()[0]
    cols = [r[1] for r in db.execute(f'pragma table_info("{table}")')]
    date = db.execute(f'select max("date") from "{table}"').fetchone()[0] if 'date' in cols else ''
    for name in ('CL', 'BC', 'TBC'):   # du plus faible au meilleur : le meilleur niveau l'emporte
        # une forme à la fois, gravée directement dans la grille : un département pèse plusieurs Mo, tout charger d'un coup demande près de 5 Go
        for (blob,) in db.execute(f'select "{geomcol}" from "{table}" where niveau = ?', (name,)):
            g = shapely.from_wkb(wkb_of(blob))
            if g is not None and not g.is_empty: features.rasterize([(g, LEVEL[name])], out=grid, transform=tr)
    return grid, date

def rle(a):
    a = a.ravel(); cut = np.flatnonzero(np.diff(a)) + 1
    starts = np.concatenate(([0], cut)); lens = np.diff(np.concatenate((starts, [a.size])))
    return ''.join(str(int(n)) + 'abcd'[int(a[s])] for s, n in zip(starts, lens))

def main():
    work, out = sys.argv[1], sys.argv[2]
    quarter = sys.argv[3] if len(sys.argv) > 3 else last_quarter()
    # déjà en ligne pour ce trimestre : rien à refaire (le robot passe chaque mois, les cartes ne changent que quatre fois par an)
    online = os.environ.get('EN_LIGNE')
    if online and not os.environ.get('FORCER'):
        try:
            if json.loads(get(online)).get('trimestre') == quarter: print('Déjà en ligne pour', quarter, ': rien à faire.'); return
        except Exception as e: print('Index en ligne illisible (', e, ') : on refait tout.')
    os.makedirs(work, exist_ok=True); os.makedirs(out, exist_ok=True)
    grids, date = {}, ''
    for code, key in OPS.items():
        name = f'{quarter}_couv_Metropole_{code}_4G_data.gpkg'
        z = os.path.join(work, name + '.7z'); g = os.path.join(work, name)
        if not os.path.exists(g):
            if not os.path.exists(z): print('téléchargement', name, flush=True); get(f'{BASE}/{quarter}/Metropole/00_Metropole/{name}.7z', z)
            with py7zr.SevenZipFile(z) as a: a.extractall(work)
            found = glob.glob(os.path.join(work, '**', name), recursive=True)
            if found and found[0] != g: os.replace(found[0], g)
        print('dessin', key, flush=True)
        grids[key], d = raster(g); date = max(date, d or '')
        os.remove(g)   # près de 1 Go par opérateur : on ne garde que l'archive
    # garde-fou : une carte vide ou minuscule = fichier changé ou cassé, on ne publie rien
    for key, g in grids.items():
        share = float((g > 0).mean())
        print(key, f'{share:.1%} de la grille couverte', flush=True)
        if share < 0.15: sys.exit(f'Carte {key} anormalement vide ({share:.1%}) : rien publié.')
    for f in glob.glob(os.path.join(out, '*.json')): os.remove(f)
    tiles = []
    for ty in range(ROWS // N):
        for tx in range(COLS // N):
            part = {k: g[ty * N:(ty + 1) * N, tx * N:(tx + 1) * N] for k, g in grids.items()}
            if not any(p.any() for p in part.values()): continue
            tiles.append(f'{tx}_{ty}')
            with open(os.path.join(out, f'{tx}_{ty}.json'), 'w') as f:
                json.dump({'v': 1, 'ops': {k: rle(p) for k, p in part.items()}}, f, separators=(',', ':'))
    with open(os.path.join(out, 'index.json'), 'w') as f:
        json.dump({'v': 1, 'trimestre': quarter, 'date': date, 'x0': X0, 'y1': Y1, 'case': CELL, 'n': N, 'ops': list(OPS.values()), 'morceaux': tiles}, f, separators=(',', ':'))
    print(len(tiles), 'morceaux,', sum(os.path.getsize(p) for p in glob.glob(os.path.join(out, '*.json'))) // 1024, 'Ko', flush=True)

if __name__ == '__main__':
    main()
