// Calcul de marée par constantes harmoniques (2 déc 2026, demande d'Hervé : des heures et des hauteurs justes, comme l'annuaire).
// Les constantes (amplitude en m, phase de Greenwich en degrés) viennent du modèle FES2022 (CNES, LEGOS, NOVELTIS, CLS),
// extraites une fois par outils/fes-marees.py ; le calcul lui-même se fait ici, sans serveur, pour n'importe quelle date.
// Corrections nodales et arguments astronomiques : formules de Schureman (1958), comme les annuaires.
// Aucun import en tête : ce fichier peut être lu par le serveur de notifications (voir verif-imports).

const D = Math.PI / 180;
const norm = a => ((a % 360) + 360) % 360;

// Longitudes moyennes (degrés) : Lune s, Soleil h, périgée lunaire p, nœud N, périhélie p1 ; t en ms (UTC)
function astro(t) {
  const T = (t / 86400000 + 2440587.5 - 2451545.0) / 36525;
  const s = 218.3164477 + 481267.88123421 * T;
  const h = 280.46646 + 36000.76983 * T;
  const p = 83.3532465 + 4069.0137287 * T;
  const N = 125.04452 - 1934.136261 * T;
  const p1 = 282.94 + 1.7192 * T;
  const dayMs = ((t % 86400000) + 86400000) % 86400000;
  const tau = 180 + dayMs / 3600000 * 15; // angle horaire du Soleil moyen (T de Doodson)
  return { T: tau, s, h, p, N, p1 };
}

// Termes nodaux de Schureman (I, ν, ξ, ν', 2ν'') pour la longitude du nœud N
function nodal(Ndeg) {
  const w = 23.452 * D, i = 5.145 * D, N = Ndeg * D;
  const cosI = Math.cos(w) * Math.cos(i) - Math.sin(w) * Math.sin(i) * Math.cos(N);
  const I = Math.acos(cosI);
  const half = N / 2;
  const fix = (a, ref) => a + Math.PI * Math.round((ref - a) / Math.PI);
  const A = 2 * fix(Math.atan(Math.cos((w - i) / 2) / Math.cos((w + i) / 2) * Math.tan(half)), half); // N − ξ + ν
  const B = 2 * fix(Math.atan(Math.sin((w - i) / 2) / Math.sin((w + i) / 2) * Math.tan(half)), half); // N − ξ − ν
  const nu = (A - B) / 2;
  const xi = N - (A + B) / 2;
  const s2I = Math.sin(2 * I), sI = Math.sin(I);
  const nup = Math.atan2(s2I * Math.sin(nu), s2I * Math.cos(nu) + 0.3347);
  const nupp2 = Math.atan2(sI * sI * Math.sin(2 * nu), sI * sI * Math.cos(2 * nu) + 0.0727);
  const fM2 = Math.pow(Math.cos(I / 2), 4) / 0.9154;
  const fO1 = sI * Math.pow(Math.cos(I / 2), 2) / 0.3800;
  const fK1 = Math.sqrt(0.8965 * s2I * s2I + 0.6001 * s2I * Math.cos(nu) + 0.1006);
  const fK2 = Math.sqrt(19.0444 * Math.pow(sI, 4) + 2.7702 * sI * sI * Math.cos(2 * nu) + 0.0981);
  const fJ1 = s2I / 0.7214;
  const fMf = sI * sI / 0.1578;
  const fMm = (2 / 3 - sI * sI) / 0.5021;
  // L2 : facteur et correction propres (Schureman, éq. 215 et 213)
  const P = 83.3532465 * D; // remplacé à l'appel par la vraie valeur de p − ξ
  return { I, nu: nu / D, xi: xi / D, nup: nup / D, nupp2: nupp2 / D, fM2, fO1, fK1, fK2, fJ1, fMf, fMm, P };
}

// Chaque onde : coefficients sur [T, s, h, p, p1] + décalage, correction u et facteur f (fonctions des termes nodaux)
const M2u = n => 2 * n.xi - 2 * n.nu;
const W = {
  M2: { v: [2, -2, 2, 0, 0, 0], u: M2u, f: n => n.fM2 },
  S2: { v: [2, 0, 0, 0, 0, 0], u: () => 0, f: () => 1 },
  N2: { v: [2, -3, 2, 1, 0, 0], u: M2u, f: n => n.fM2 },
  '2N2': { v: [2, -4, 2, 2, 0, 0], u: M2u, f: n => n.fM2 },
  Mu2: { v: [2, -4, 4, 0, 0, 0], u: M2u, f: n => n.fM2 },
  Nu2: { v: [2, -3, 4, -1, 0, 0], u: M2u, f: n => n.fM2 },
  Lambda2: { v: [2, -1, 0, 1, 0, 180], u: M2u, f: n => n.fM2 },
  L2: { v: [2, -1, 2, -1, 0, 180], u: (n, a) => M2u(n) - l2R(n, a).R, f: (n, a) => n.fM2 / l2R(n, a).Ra },
  T2: { v: [2, 0, -1, 0, 1, 0], u: () => 0, f: () => 1 },
  R2: { v: [2, 0, 1, 0, -1, 180], u: () => 0, f: () => 1 },
  K2: { v: [2, 0, 2, 0, 0, 0], u: n => -n.nupp2, f: n => n.fK2 },
  Eps2: { v: [2, -5, 4, 1, 0, 0], u: M2u, f: n => n.fM2 },
  K1: { v: [1, 0, 1, 0, 0, -90], u: n => -n.nup, f: n => n.fK1 },
  O1: { v: [1, -2, 1, 0, 0, 90], u: n => 2 * n.xi - n.nu, f: n => n.fO1 },
  P1: { v: [1, 0, -1, 0, 0, 90], u: () => 0, f: () => 1 },
  Q1: { v: [1, -3, 1, 1, 0, 90], u: n => 2 * n.xi - n.nu, f: n => n.fO1 },
  J1: { v: [1, 1, 1, -1, 0, -90], u: n => -n.nu, f: n => n.fJ1 },
  S1: { v: [1, 0, 0, 0, 0, 0], u: () => 0, f: () => 1 },
  M3: { v: [3, -3, 3, 0, 0, 0], u: n => 3 * n.xi - 3 * n.nu, f: n => Math.pow(n.fM2, 1.5) },
  M4: { v: [4, -4, 4, 0, 0, 0], u: n => 2 * M2u(n), f: n => n.fM2 * n.fM2 },
  MS4: { v: [4, -2, 2, 0, 0, 0], u: M2u, f: n => n.fM2 },
  MN4: { v: [4, -5, 4, 1, 0, 0], u: n => 2 * M2u(n), f: n => n.fM2 * n.fM2 },
  N4: { v: [4, -6, 4, 2, 0, 0], u: n => 2 * M2u(n), f: n => n.fM2 * n.fM2 },
  S4: { v: [4, 0, 0, 0, 0, 0], u: () => 0, f: () => 1 },
  MKS2: { v: [2, -2, 4, 0, 0, 0], u: n => M2u(n) - n.nupp2, f: n => n.fM2 * n.fK2 },
  M6: { v: [6, -6, 6, 0, 0, 0], u: n => 3 * M2u(n), f: n => Math.pow(n.fM2, 3) },
  M8: { v: [8, -8, 8, 0, 0, 0], u: n => 4 * M2u(n), f: n => Math.pow(n.fM2, 4) },
  Mf: { v: [0, 2, 0, 0, 0, 0], u: n => -2 * n.xi, f: n => n.fMf },
  Mm: { v: [0, 1, 0, -1, 0, 0], u: () => 0, f: n => n.fMm },
  MSf: { v: [0, 2, -2, 0, 0, 0], u: n => -M2u(n), f: n => n.fM2 },
  Mtm: { v: [0, 3, 0, -1, 0, 0], u: n => -2 * n.xi, f: n => n.fMf },
  MSqm: { v: [0, 4, -2, 0, 0, 0], u: n => -2 * n.xi, f: n => n.fMf },
  Ssa: { v: [0, 0, 2, 0, 0, 0], u: () => 0, f: () => 1 },
  Sa: { v: [0, 0, 1, 0, 0, 0], u: () => 0, f: () => 1 },
};

// L2 (Schureman éq. 213-215) : dépend de P = p − ξ
function l2R(n, a) {
  const P = (a.p - n.xi) * D, I = n.I;
  const t2 = Math.pow(Math.tan(I / 2), 2);
  const Ra = 1 / Math.sqrt(1 - 12 * t2 * Math.cos(2 * P) + 36 * t2 * t2);
  const R = Math.atan2(Math.sin(2 * P), 1 / (6 * t2) - Math.cos(2 * P)) / D;
  return { Ra, R };
}

export const WAVES = Object.keys(W);

// Facteurs (f, V+u) de chaque onde pour l'instant t ; les termes nodaux varient lentement : un calcul par jour suffit
const cache = new Map();
function factors(t) {
  const day = Math.floor(t / 86400000);
  let n = cache.get(day);
  if (!n) { const a0 = astro(day * 86400000 + 43200000); n = { nod: nodal(a0.N), a0 }; cache.set(day, n); if (cache.size > 800) cache.delete(cache.keys().next().value); }
  return n;
}

// Hauteur au-dessus du niveau moyen (m) au temps t (ms UTC) ; cons = { M2: [amplitude m, phase °], ... }
export function heightAt(cons, t) {
  const { nod } = factors(t);
  const a = astro(t);
  let z = 0;
  for (const k in cons) {
    const w = W[k];
    if (!w) continue;
    const [A, G] = cons[k];
    const V = w.v[0] * a.T + w.v[1] * a.s + w.v[2] * a.h + w.v[3] * a.p + w.v[4] * a.p1 + w.v[5];
    z += w.f(nod, a) * A * Math.cos(norm(V + w.u(nod, a) - G) * D);
  }
  return z;
}

// Pleines et basses mers entre t0 et t1 (ms) : pas de 10 min puis affinage à la minute ; z0 = niveau moyen au-dessus du zéro des cartes
export function extremesBetween(cons, t0, t1, z0 = 0) {
  const step = 600000, out = [];
  let prev = heightAt(cons, t0), cur = heightAt(cons, t0 + step);
  for (let t = t0 + step; t < t1; t += step) {
    const next = heightAt(cons, t + step);
    const high = cur >= prev && cur > next, low = cur <= prev && cur < next;
    if (high || low) {
      let best = t, bz = cur;
      for (let m = t - step; m <= t + step; m += 60000) { const z = heightAt(cons, m); if (high ? z > bz : z < bz) { bz = z; best = m; } }
      out.push({ type: high ? 'haute' : 'basse', time: new Date(best).toISOString(), height: Math.round((bz + z0) * 100) / 100 });
    }
    prev = cur; cur = next;
  }
  return out;
}

export const FES_CREDIT = 'Marées calculées avec FES2022 (CNES, LEGOS, NOVELTIS, CLS, diffusé par AVISO)';
