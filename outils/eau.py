#!/usr/bin/env python3
"""Robot « eau » : température de la mer près des côtes, d'après Copernicus Marine.

Décidé par Hervé le 26 déc 2026 : la température de l'eau vient de Copernicus Marine (gratuite, « for any purpose »,
mention obligatoire « Generated using E.U. Copernicus Marine Service Information »). L'appli ne lit jamais Copernicus en
direct : ce robot lit chaque jour les modèles de prévision (moyenne du jour, eau de surface), garde seulement les mailles
proches des côtes et publie de petits fichiers, un par carré de 1° (format : outils/eau-FORMAT.md), sur la branche « eau ».

Modèles, du plus fin au plus grossier (une maille déjà couverte par un modèle plus fin n'est pas reprise) :
mer du Nord et Manche (NWS), Atlantique Iberie-Gascogne-Irlande (IBI), Baltique, mer Noire, Méditerranée, puis le modèle
mondial pour l'outre-mer et les îles de l'Atlantique. Si un modèle ne répond pas, ses points de la veille sont gardés.

Identifiants en secrets (COPERNICUS_USER, COPERNICUS_PASS), jamais dans le code ni dans les journaux.
Usage : python outils/eau.py <dossier de sortie> [<dossier de la publication précédente>]
"""
import datetime as dt
import json
import math
import os
import sys
import time

import numpy as np

MENTION = 'Generated using E.U. Copernicus Marine Service Information'
BANDE_KM = 8.0     # largeur gardée le long des côtes
PRIO_DEG = 0.1     # grille de priorité entre modèles
MARGE_DEG = 0.2    # un point proche du bord d'un carré est aussi écrit dans le carré voisin

# code, produit, boîtes [lonMin, latMin, lonMax, latMax] (None = tout le domaine du modèle)
MODELES = [
    ('n', 'NWSHELF_ANALYSISFORECAST_PHY_004_013', None),
    ('i', 'IBI_ANALYSISFORECAST_PHY_005_001', None),
    ('b', 'BALTICSEA_ANALYSISFORECAST_PHY_003_006', None),
    ('k', 'BLKSEA_ANALYSISFORECAST_PHY_007_001', None),
    ('m', 'MEDSEA_ANALYSISFORECAST_PHY_006_013', None),
    ('g', 'GLOBAL_ANALYSISFORECAST_PHY_001_024', [
        [-63.3, 14.3, -60.7, 18.2],     # Antilles (Guadeloupe, Martinique, Saint-Martin, Saint-Barthélemy)
        [-54.8, 3.5, -51.4, 6.2],       # Guyane
        [55.1, -21.5, 55.9, -20.8],     # La Réunion
        [44.9, -13.1, 45.4, -12.5],     # Mayotte
        [-56.6, 46.7, -55.9, 47.2],     # Saint-Pierre-et-Miquelon
        [163.4, -23.0, 168.3, -19.4],   # Nouvelle-Calédonie
        [-152.6, -18.0, -148.8, -16.2], # Polynésie (îles de la Société)
        [-178.4, -14.5, -175.9, -13.0], # Wallis-et-Futuna
        [-31.5, 36.8, -24.8, 39.9],     # Açores
        [-17.4, 32.5, -16.2, 33.2],     # Madère
        [-25.5, 63.2, -13.3, 66.7],     # Islande
        [-10.0, 56.0, 13.0, 72.0],      # Norvège, Écosse du Nord (hors des modèles régionaux)
        [13.0, 56.0, 32.0, 72.0],       # Scandinavie du Nord et Finlande (hors Baltique)
    ]),
]


def log(*a):
    print(*a, flush=True)


def jours_voulus(maintenant):
    j0 = maintenant.date()
    return [(j0 + dt.timedelta(days=d)).isoformat() for d in range(-1, 4)]  # veille, aujourd'hui, trois jours suivants


def choisir_jeu(produit):
    """Le jeu de données journalier de prévision (anfc, P1D-m) qui porte la température (thetao), lu au catalogue."""
    import copernicusmarine as cm
    cat = cm.describe(product_id=produit, disable_progress_bar=True)
    candidats = []
    for p in cat.products:
        for d in p.datasets:
            i = d.dataset_id
            if 'anfc' not in i or not i.endswith('P1D-m'):
                continue
            noms = set()
            for v in d.versions[-1:]:
                for part in v.parts:
                    for s in part.services:
                        noms.update(x.short_name for x in s.variables)
            if 'thetao' not in noms:
                continue
            # préférer un jeu de surface (2D) ou de température seule, puis le nom le plus court
            score = (0 if '2D' in i else 1, 0 if ('tem' in i or 'thetao' in i or '-t_' in i) else 1, len(i))
            candidats.append((score, i, d.digital_object_identifier or p.digital_object_identifier))
    if not candidats:
        raise RuntimeError(f'aucun jeu journalier avec thetao dans {produit}')
    candidats.sort()
    log(f'  jeux possibles : {[c[1] for c in candidats]}')
    return candidats[0][1], candidats[0][2]


def lire(jeu, boite, debut, fin):
    import copernicusmarine as cm
    kw = dict(dataset_id=jeu, variables=['thetao'], start_datetime=debut, end_datetime=fin)
    if boite:
        kw.update(minimum_longitude=boite[0], minimum_latitude=boite[1], maximum_longitude=boite[2], maximum_latitude=boite[3])
    for essai in range(3):
        try:
            try:
                ds = cm.open_dataset(minimum_depth=0, maximum_depth=3, **kw)
            except Exception as e:  # jeu sans profondeur
                if 'depth' not in str(e).lower():
                    raise
                ds = cm.open_dataset(**kw)
            da = ds['thetao']
            if 'depth' in da.dims:
                da = da.isel(depth=0)
            da = da.load()
            lat = np.asarray(da['latitude'].values, dtype=float)
            lon = np.asarray(da['longitude'].values, dtype=float)
            tps = [str(t)[:10] for t in np.asarray(da['time'].values).astype('datetime64[D]')]
            val = np.asarray(da.transpose('time', 'latitude', 'longitude').values, dtype=np.float32)
            return lat, lon, tps, val
        except Exception as e:
            log(f'  essai {essai + 1} raté : {type(e).__name__}: {str(e)[:300]}')
            time.sleep(20 * (essai + 1))
    raise RuntimeError(f'lecture impossible : {jeu}')


def bande_cotiere(eau, r):
    """Mailles d'eau qui ont une maille de terre à moins de r mailles. Le bord du tableau ne compte pas comme terre."""
    terre = np.pad(~eau, r, constant_values=False)
    proche = np.zeros_like(eau)
    h, w = eau.shape
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy > r * r:
                continue
            proche |= terre[r + dy:r + dy + h, r + dx:r + dx + w]
    return eau & proche


def points_du_modele(code, lat, lon, tps, val, jours, pris):
    """[(lat, lon, code, [5 valeurs en dixièmes de degré ou None])] pour les mailles côtières pas encore prises."""
    idx = [tps.index(j) if j in tps else None for j in jours]
    ref = next((i for i in (idx[1], idx[2], idx[0]) if i is not None), None)
    if ref is None:
        raise RuntimeError(f'aucun des jours {jours} dans {tps}')
    eau = np.isfinite(val[ref]) & (val[ref] > -3) & (val[ref] < 45)
    dlat = abs(float(np.median(np.diff(lat)))) if len(lat) > 1 else 0.1
    dlon = abs(float(np.median(np.diff(lon)))) if len(lon) > 1 else 0.1
    km = 111.0 * min(dlat, dlon * max(0.2, math.cos(math.radians(float(np.mean(lat))))))
    r = max(1, round(BANDE_KM / max(km, 0.5)))
    pas = 2 if km < 2.0 else 1  # mailles de 1,5 km : une sur deux suffit
    cote = bande_cotiere(eau, r)
    ys, xs = np.nonzero(cote)
    out, neufs = [], set()
    for y, x in zip(ys, xs):
        if pas > 1 and (y % pas or x % pas):
            continue
        la, lo = float(lat[y]), float(lon[x])
        lo = ((lo + 180) % 360) - 180
        cle = (math.floor(la / PRIO_DEG), math.floor(lo / PRIO_DEG))
        if cle in pris:
            continue
        neufs.add(cle)
        vs = []
        for i in idx:
            v = None if i is None else val[i, y, x]
            vs.append(None if v is None or not np.isfinite(v) else int(round(float(v) * 10)))
        out.append((round(la, 3), round(lo, 3), code, vs))
    pris |= neufs
    log(f'  maille {km:.1f} km, bande {r} mailles, {len(out)} points côtiers gardés')
    return out


def anciens_points(precedent, code, jours):
    """Points de la publication précédente pour ce modèle, réalignés sur les jours voulus."""
    out = {}
    if not precedent or not os.path.isdir(os.path.join(precedent, 't')):
        return []
    for f in os.listdir(os.path.join(precedent, 't')):
        try:
            d = json.load(open(os.path.join(precedent, 't', f), encoding='utf-8'))
        except Exception:
            continue
        pj = d.get('jours') or []
        for p in d.get('pts') or []:
            if len(p) < 4 or p[2] != code:
                continue
            vals = dict(zip(pj, p[3:]))
            out[(p[0], p[1])] = (p[0], p[1], code, [vals.get(j) for j in jours])
    return list(out.values())


def carre(la, lo):
    return f'{math.floor(la)}_{math.floor(lo)}'


def ecrire(sortie, points, jours, modeles, publie):
    os.makedirs(os.path.join(sortie, 't'), exist_ok=True)
    carres = {}
    for p in points:
        la, lo = p[0], p[1]
        cles = {carre(la, lo)}
        for dla in (-MARGE_DEG, 0, MARGE_DEG):
            for dlo in (-MARGE_DEG, 0, MARGE_DEG):
                cles.add(carre(la + dla, lo + dlo))
        for c in cles:
            carres.setdefault(c, []).append([p[0], p[1], p[2], *p[3]])
    base = {'v': 1, 'publie': publie, 'jours': jours, 'source': 'Copernicus Marine Service', 'mention': MENTION}
    for c, pts in carres.items():
        pts.sort()
        with open(os.path.join(sortie, 't', f'{c}.json'), 'w', encoding='utf-8') as f:
            json.dump({**base, 'carre': c, 'pts': pts}, f, ensure_ascii=False, separators=(',', ':'))
    idx = {**base, 'licence': 'Copernicus Marine Service Licence (gratuite, tout usage, mention obligatoire)',
           'lien': 'https://marine.copernicus.eu/user-corner/service-commitments-and-licence',
           'modeles': modeles, 'carres': sorted(carres)}
    with open(os.path.join(sortie, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump(idx, f, ensure_ascii=False, indent=1)
    taille = sum(os.path.getsize(os.path.join(sortie, 't', x)) for x in os.listdir(os.path.join(sortie, 't')))
    log(f'{len(points)} points, {len(carres)} carrés, {taille / 1e6:.1f} Mo au total, '
        f'plus gros carré {max((len(v) for v in carres.values()), default=0)} points')


def main():
    sortie = sys.argv[1]
    precedent = sys.argv[2] if len(sys.argv) > 2 else None
    if not os.environ.get('COPERNICUSMARINE_SERVICE_USERNAME') and os.environ.get('COPERNICUS_USER'):
        os.environ['COPERNICUSMARINE_SERVICE_USERNAME'] = os.environ['COPERNICUS_USER']
        os.environ['COPERNICUSMARINE_SERVICE_PASSWORD'] = os.environ.get('COPERNICUS_PASS', '')
    maintenant = dt.datetime.now(dt.timezone.utc)
    jours = jours_voulus(maintenant)
    debut, fin = f'{jours[0]}T00:00:00', f'{jours[-1]}T23:59:59'
    publie = maintenant.strftime('%Y-%m-%dT%H:%M:%SZ')
    log(f'Jours voulus : {jours}')
    pris, points, modeles, rates = set(), [], [], []
    for code, produit, boites in MODELES:
        log(f'== {produit}')
        try:
            jeu, doi = choisir_jeu(produit)
            log(f'  jeu retenu : {jeu}')
            pts = []
            for b in (boites or [None]):
                lat, lon, tps, val = lire(jeu, b, debut, fin)
                log(f'  {b or "domaine entier"} : {len(lat)} x {len(lon)} mailles, jours {tps}')
                pts += points_du_modele(code, lat, lon, tps, val, jours, pris)
            modeles.append({'code': code, 'produit': produit, 'jeu': jeu, 'doi': doi, 'points': len(pts), 'releve': publie})
        except Exception as e:
            log(f'  ÉCHEC {produit} : {type(e).__name__}: {str(e)[:400]}')
            rates.append(produit)
            pts = [p for p in anciens_points(precedent, code, jours) if (math.floor(p[0] / PRIO_DEG), math.floor(p[1] / PRIO_DEG)) not in pris]
            for p in pts:
                pris.add((math.floor(p[0] / PRIO_DEG), math.floor(p[1] / PRIO_DEG)))
            modeles.append({'code': code, 'produit': produit, 'jeu': None, 'doi': None, 'points': len(pts), 'releve': None, 'repris_de_la_veille': True})
            log(f'  {len(pts)} points repris de la publication précédente')
        points += pts
    if len(rates) == len(MODELES) or not points:
        log('Rien de lu : rien publié.')
        sys.exit(1)
    ecrire(sortie, points, jours, modeles, publie)
    if rates:
        log(f'Modèles non lus (points de la veille gardés) : {rates}')


if __name__ == '__main__':
    main()
