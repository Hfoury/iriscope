# Robot « eau » : format des fichiers (v 1, 26 déc 2026)

Branche `eau` du dépôt Hfoury/iriscope : `https://raw.githubusercontent.com/Hfoury/iriscope/eau/<fichier>`

Source : Copernicus Marine Service, modèles de prévision journaliers (moyenne du jour, eau de surface `thetao`).
Licence gratuite, tout usage. Mention OBLIGATOIRE, visible : « Generated using E.U. Copernicus Marine Service Information ».

## `t/<lat>_<lon>.json` : un fichier par carré de 1° (lat et lon = arrondis vers le bas, ex. `47_-5`)
| champ | sens |
|---|---|
| `v` | 1 |
| `publie` | heure du passage du robot, ISO en temps universel (Z) |
| `jours` | 5 dates (jour en temps universel) : la veille, aujourd'hui, puis les trois jours suivants |
| `pts` | `[lat, lon, modèle, t1, t2, t3, t4, t5]` : températures en DIXIÈMES de °C (127 = 12,7 °C), `null` si absente, dans l'ordre de `jours` |
| `source`, `mention` | à afficher (Réglages > Sources) |

Seules les mailles de mer à moins d'environ 8 km d'une côte sont gardées. Un point à moins de 0,2° du bord d'un carré
est aussi écrit dans le carré voisin : l'appli ne lit qu'UN fichier, celui du carré de la plage, et prend le point le plus proche.
Aucun point à moins de 20 km : pas de température (pas de chiffre inventé).

Modèles (`modèle`) : `n` mer du Nord et Manche (1,5 km), `i` Atlantique Ibérie-Gascogne-Irlande (3 km), `b` Baltique,
`k` mer Noire, `m` Méditerranée (4 km), `g` modèle mondial (9 km : outre-mer, Açores, Madère, Islande, Norvège du Nord).

## `index.json`
`{v, publie, jours, source, mention, licence, lien, modeles:[{code, produit, jeu, doi, points, releve}], carres:[…]}`
Un modèle qui n'a pas répondu porte `repris_de_la_veille: true` : ses points sont ceux de la publication précédente.
