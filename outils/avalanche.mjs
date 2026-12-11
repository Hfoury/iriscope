// Bulletin d'estimation du risque d'avalanche (Météo-France, API officielle « DPBRA », Licence Ouverte 2.0) :
// lu par le robot (jamais par l'appli en direct), recopié tel quel dans un petit fichier par massif, publié sur la
// branche « avalanche ». AUCUN calcul maison : seuls les chiffres et les textes du bulletin officiel sont repris.
// Un massif dont la lecture échoue garde son fichier précédent (l'appli juge la fraîcheur avec « valide_jusqu »).
// Usage : node outils/avalanche.mjs <dossier de sortie> [dossier de la publication précédente]
// Identifiants (secrets GitHub, jamais dans le code) : MF_API_KEY (clé d'API du portail)
//   OU MF_APPLICATION_ID (« Application ID » du portail, déjà en base64)
//   OU MF_CLIENT_ID + MF_CLIENT_SECRET (jeton OAuth2 d'une heure).
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2] || 'sortie';
const PREV = process.argv[3] || '';
const BASE = process.env.MF_BASE || 'https://public-api.meteofrance.fr/public/DPBRA/v1';
const TOKEN_URL = process.env.MF_TOKEN_URL || 'https://portail-api.meteofrance.fr/token';
const LIEN = 'https://meteofrance.com/meteo-montagne';
const PAUSE = +process.env.MF_PAUSE || 1300; // ms entre deux massifs (quota du portail : 50 requêtes par minute)
const TOL = 0.001;  // simplification des contours, environ 100 m

// Liste de secours (descriptif XML Météo-France du 26 oct. 2023), utilisée seulement si « liste-massifs » ne répond pas.
const SECOURS = {
  'Alpes du Nord': { 1: 'Chablais', 2: 'Aravis', 3: 'Mont-Blanc', 4: 'Bauges', 5: 'Beaufortain', 6: 'Haute-Tarentaise', 7: 'Chartreuse', 8: 'Belledonne', 9: 'Maurienne', 10: 'Vanoise', 11: 'Haute-Maurienne', 12: 'Grandes-Rousses', 14: 'Vercors', 15: 'Oisans' },
  'Alpes du Sud': { 13: 'Thabor', 16: 'Pelvoux', 17: 'Queyras', 18: 'Dévoluy', 19: 'Champsaur', 20: 'Embrunais Parpaillon', 21: 'Ubaye', 22: 'Haut-Var Haut-Verdon', 23: 'Mercantour' },
  'Corse': { 40: 'Cinto Rotondo', 41: 'Renoso Incudine' },
  'Pyrénées': { 64: 'Pays-Basque', 65: 'Aspe Ossau', 66: 'Haute-Bigorre', 67: 'Aure Louron', 68: 'Luchonnais', 69: 'Couserans', 70: 'Haute-Ariège', 71: 'Andorre', 72: 'Orlu St-Barthélemy', 73: 'Capcir Puymorens', 74: 'Cerdagne Canigou' },
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
let auth = null;

async function jeton() {
  const basic = process.env.MF_APPLICATION_ID
    || (process.env.MF_CLIENT_ID && process.env.MF_CLIENT_SECRET
      ? Buffer.from(`${process.env.MF_CLIENT_ID}:${process.env.MF_CLIENT_SECRET}`).toString('base64') : '');
  if (!basic) throw new Error('aucun identifiant Météo-France (secrets MF_API_KEY, MF_APPLICATION_ID ou MF_CLIENT_ID + MF_CLIENT_SECRET)');
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!r.ok) throw new Error(`jeton refusé (HTTP ${r.status})`);
  const j = await r.json();
  if (!j.access_token) throw new Error('jeton absent de la réponse');
  return { Authorization: `Bearer ${j.access_token}` };
}

async function entetes(renouveler) {
  if (process.env.MF_API_KEY) return { apikey: process.env.MF_API_KEY };
  if (!auth || renouveler) auth = await jeton();
  return auth;
}

async function get(u, type, n = 4) {
  let dernier = '';
  for (let i = 0; i < n; i++) {
    try {
      const r = await fetch(u, { headers: { ...(await entetes(dernier === 'HTTP 401')), Accept: type === 'json' ? 'application/json' : '*/*', 'User-Agent': 'Iriscope/1.0 (https://iriscope-app.fr ; bulletin avalanche quotidien)' } });
      if (r.ok) return type === 'json' ? await r.json() : await r.text();
      dernier = `HTTP ${r.status}`;
      if (r.status === 404 || r.status === 400) break; // pas de bulletin pour ce massif : inutile d'insister
      if (r.status === 401 && process.env.MF_API_KEY) break;
    } catch (e) { dernier = e.message; }
    await sleep(3000 * (i + 1));
  }
  throw new Error(dernier || 'pas de réponse');
}

// ---------- lecture du XML (attributs et textes seulement, sans bibliothèque) ----------
const decode = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&amp;/g, '&');
function attrs(xml, tag) {
  const m = new RegExp(`<${tag}\\b([^>]*)>`).exec(xml);
  if (!m) return null;
  const o = {};
  for (const a of m[1].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) o[a[1]] = decode(a[2] ?? a[3]).trim();
  return o;
}
function texte(xml, tag) {
  const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`).exec(xml);
  if (!m) return null;
  const t = decode(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  return t || null;
}
const niveau = v => (/^[1-5]$/.test(v || '') ? +v : null);
// Les dates du bulletin n'ont pas de fuseau. Elles sont lues comme des heures de Paris (bulletins rédigés « vers 16 h » :
// la plupart portent 16:00 en hiver) et publiées en temps universel. Non confirmé par Météo-France : écart possible d'une
// heure ; ce choix fait expirer le bulletin au plus tôt, jamais trop tard.
function date(v) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(v || '')) return null;
  const naif = Date.parse((v.length === 16 ? v + ':00' : v) + 'Z');
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(naif)).map(x => [x.type, x.value]));
  const decalage = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`) - naif;
  return new Date(naif - decalage).toISOString().replace(/\.\d+Z$/, 'Z');
}
function zone(loc) {
  if (!loc) return null;
  const m = /^([<>])\s*(\d{3,4})$/.exec(loc);
  if (m) return m[1] === '<' ? 'sous' : 'dessus';
  return { N: 'nord', S: 'sud', E: 'est', O: 'ouest', W: 'ouest' }[loc.toUpperCase()] || null;
}

export function lire(xml, id, nom, chaine, releve) {
  const b = attrs(xml, 'BULLETINS_NEIGE_AVALANCHE');
  if (!b || (b.TYPEBULLETIN && b.TYPEBULLETIN !== 'BRA')) throw new Error('ce n\'est pas un bulletin BRA');
  if (b.ID && +b.ID !== +id) throw new Error(`bulletin du massif ${b.ID} reçu pour le massif ${id}`);
  if (+id === 8 || +id === 40) console.log(`brut ${id} : DATEBULLETIN ${b.DATEBULLETIN} DATEDIFFUSION ${b.DATEDIFFUSION} DATEVALIDITE ${b.DATEVALIDITE} DATEECHEANCE ${b.DATEECHEANCE}`);
  const publie = date(b.DATEBULLETIN), valide = date(b.DATEVALIDITE) || date(b.DATEECHEANCE);
  if (!publie || !valide) throw new Error('dates du bulletin illisibles');
  const cart = (/<CARTOUCHERISQUE\b[\s\S]*?<\/CARTOUCHERISQUE>/.exec(xml) || [''])[0];
  const r = attrs(cart, 'RISQUE') || {};
  const risques = [];
  for (const k of ['1', '2']) {
    const n = niveau(r['RISQUE' + k]);
    if (n) risques.push({ niveau: n, puis: niveau(r['EVOLURISQUE' + k]), zone: zone(r['LOC' + k]), repere: r['LOC' + k] || null });
  }
  const p = attrs(cart, 'PENTE') || {};
  const pentes = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].filter(k => p[k] === 'true').map(k => k.replace('W', 'O'));
  const j2 = niveau(r.RISQUEMAXIJ2);
  return {
    v: 1,
    id: +id,
    nom: b.MASSIF || nom,
    chaine: chaine || null,
    publie,
    valide_jusqu: valide,
    amende: b.AMENDEMENT === 'true',
    risque_max: niveau(r.RISQUEMAXI),
    altitude: /^\d{3,4}$/.test(r.ALTITUDE || '') ? +r.ALTITUDE : null,
    risques,
    commentaire: r.COMMENTAIRE || null,
    pentes,
    resume: texte(cart, 'RESUME') || [texte(cart, 'ACCIDENTEL'), texte(cart, 'NATUREL')].filter(Boolean).join('\n') || null,
    lendemain: j2 ? { risque_max: j2, date: date(r.DATE_RISQUE_J2) } : null,
    lien: LIEN,
    source: 'Météo-France',
    licence: 'Licence Ouverte 2.0',
    releve,
  };
}

// ---------- contours ----------
function dp(pts, tol) {
  if (pts.length < 5) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let md = 0, mi = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      let d;
      if (L === 0) d = Math.hypot(px - ax, py - ay);
      else { const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)); d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy)); }
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const rond = v => Math.round(v * 1e4) / 1e4;
export function contours(fc) {
  const massifs = [];
  for (const f of fc.features || []) {
    const pr = f.properties || {}, g = f.geometry;
    const id = +pr.code;
    if (!Number.isInteger(id) || !g) continue;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    const out = []; let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
    for (const poly of polys) {
      const anneaux = [];
      for (const ring of poly) {
        const s = dp(ring.map(c => [rond(c[0]), rond(c[1])]), TOL);
        if (s.length < 4) continue;
        for (const [x, y] of s) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        anneaux.push(s);
      }
      if (anneaux.length) out.push(anneaux);
    }
    if (out.length) massifs.push({ id, nom: pr.title || String(id), chaine: pr.mountain || null, boite: [x0, y0, x1, y1], polygones: out });
  }
  return massifs.sort((a, b) => a.id - b.id);
}

// ---------- programme ----------
async function main() {
  const releve = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  fs.mkdirSync(OUT, { recursive: true });
  const ancien = f => { try { return fs.readFileSync(path.join(PREV, f), 'utf8'); } catch { return null; } };

  // 1. Liste officielle des massifs et leurs contours
  let liste = [];
  try {
    const m = contours(await get(`${BASE}/liste-massifs`, 'json'));
    if (m.length < 20) throw new Error(`seulement ${m.length} massifs`);
    liste = m.map(({ id, nom, chaine }) => ({ id, nom, chaine }));
    fs.writeFileSync(path.join(OUT, 'massifs.json'), JSON.stringify({ v: 1, maj: releve, source: 'Météo-France', licence: 'Licence Ouverte 2.0', massifs: m }));
    console.log(`liste-massifs : ${m.length} massifs`);
  } catch (e) {
    console.log(`liste-massifs en échec (${e.message}) : contours précédents gardés`);
    const a = PREV && ancien('massifs.json');
    if (a) { fs.writeFileSync(path.join(OUT, 'massifs.json'), a); liste = JSON.parse(a).massifs.map(({ id, nom, chaine }) => ({ id, nom, chaine })); }
    else for (const [chaine, o] of Object.entries(SECOURS)) for (const [id, nom] of Object.entries(o)) liste.push({ id: +id, nom, chaine });
  }

  // 2. Un bulletin par massif
  const index = []; let lus = 0; const rates = [];
  for (const m of liste) {
    let fiche = null;
    try {
      fiche = lire(await get(`${BASE}/massif/BRA?id-massif=${m.id}&format=xml`, 'xml'), m.id, m.nom, m.chaine, releve);
      lus++;
    } catch (e) {
      rates.push(`${m.id} ${m.nom} : ${e.message}`);
      const a = PREV && ancien(`${m.id}.json`);
      if (a) try { fiche = JSON.parse(a); } catch { /* fichier précédent illisible : rien */ }
    }
    if (fiche) {
      fs.writeFileSync(path.join(OUT, `${m.id}.json`), JSON.stringify(fiche));
      index.push({ id: fiche.id, nom: fiche.nom, chaine: fiche.chaine, risque_max: fiche.risque_max, publie: fiche.publie, valide_jusqu: fiche.valide_jusqu });
    }
    await sleep(PAUSE);
  }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ v: 1, releve, source: 'Météo-France, bulletin d\'estimation du risque d\'avalanche', licence: 'Licence Ouverte 2.0', lien: LIEN, massifs: index }));

  console.log(`${lus} bulletins lus sur ${liste.length} massifs ; ${index.length} fichiers publiés`);
  for (const r of rates) console.log('  manqué :', r);
  const frais = index.filter(x => Date.parse(x.valide_jusqu) > Date.now()).length;
  console.log(`${frais} bulletins encore valides à cette heure`);
  if (!lus) { console.log('Aucun bulletin lu : rien n\'est publié.'); process.exit(1); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  main().catch(e => { console.error('ÉCHEC :', e.message); process.exit(1); });
}
