// Agendas publics des MAIRIES et OFFICES DE TOURISME PUBLICS (règle d'Hervé du 22 déc 2026, remplace celle du 15 déc).
// Base : Code des relations entre le public et l'administration, art. L. 321-1 (information publiée par une administration = réutilisable),
// L. 322-1 (ne pas altérer, citer la source et la date de mise à jour), L. 321-3 (le droit sur les bases de données ne bloque pas).
// Repris même si les mentions légales du site l'interdisent, mais FAITS SEULS : titre, date, heure, lieu, nom de la source, lien.
// Ni texte (d vide), ni photo, ni affiche (droits des tiers, L. 321-2). Retrait dès que la mairie ou l'office le demande : on enlève sa ligne.
// Offices de tourisme en ASSOCIATION et sources privées : jamais ici, accord écrit obligatoire (accords-ecrits-sources).
// Premier lecteur : sites WordPress qui exposent leur agenda en flux (« /feed/?post_type=agenda&paged=N »), comme Saint-Gilles-Croix-de-Vie.
// Le flux ne donne pas de coordonnées : la sortie est posée au centre de la commune, le lieu écrit par la mairie va dans « a ».
// Un lieu situé dans une AUTRE commune (code postal différent) est écarté : on ne devine pas une adresse.
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ent = s => String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ')
  .replace(/&#8211;|&ndash;/g, '–').replace(/&#8217;|&rsquo;/g, '’').replace(/&#038;|&#38;|&amp;/g, '&').replace(/&quot;|&#8220;|&#8221;/g, '"')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const champ = (it, k) => ent((it.match(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`)) || [])[1]);
const jour = v => { const m = String(v || '').match(/^(\d{4})(\d{2})(\d{2})$/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };
const heure = v => { const m = String(v || '').match(/^(\d{1,2})\s*h\s*(\d{2})?$/i); return m && +m[1] < 24 ? `${m[1].padStart(2, '0')}:${m[2] || '00'}` : ''; };
// Vie municipale qui n'est pas une sortie : conseils, permanences, réunions, cérémonies de vœux réservées…
const HORS = /conseils? municipa|permanence|r[ée]union publique|r[ée]union d.information|commission|enqu[êe]te publique|collecte de sang|don du sang|inscriptions? (scolaire|sur les listes)/i;

export const MAIRIES = [
  { id: 'sgcv', nom: 'Mairie de Saint-Gilles-Croix-de-Vie', flux: 'https://www.saintgillescroixdevie.fr/feed/?post_type=agenda',
    c: 'Saint-Gilles-Croix-de-Vie', cp: '85800', lat: 46.689196, lon: -1.928493, horsCat: /conseils municipaux/i },
];

export function lireFlux(xml) {
  return [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => ({
    titre: champ(it, 'title'), lien: champ(it, 'link'), cats: [...it.matchAll(/<category>([\s\S]*?)<\/category>/g)].map(m => ent(m[1])),
    s: jour(champ(it, 'date_de_debut_agenda')), e: jour(champ(it, 'date_de_fin_agenda')), st: heure(champ(it, 'heure_de_debut_agenda')), et: heure(champ(it, 'heure_de_fin_agenda')),
    lieu: champ(it, 'lieu_agenda'), img: [...it.matchAll(/<image_a_la_une>([\s\S]*?)<\/image_a_la_une>/g)].map(m => ent(m[1])).filter(u => /^https:\/\//.test(u)).pop() || '',
    num: champ(it, 'id_evenement_agenda'),
  }));
}

// Article du flux → sortie, ou { motif } quand on l'écarte.
export function enSortie(m, a, from, to) {
  if (!a.titre || !a.lien.startsWith(new URL(m.flux).origin)) return { motif: 'sans titre ou lien hors du site' };
  if (!a.s) return { motif: 'sans date' };
  const e = a.e && a.e >= a.s ? a.e : a.s;
  if (e < from || a.s > to) return { motif: 'hors période' };
  if (HORS.test(a.titre) || a.cats.some(c => (m.horsCat && m.horsCat.test(c)) || HORS.test(c))) return { motif: 'vie municipale' };
  const cpLieu = (a.lieu.match(/\b\d{5}\b/) || [])[0];
  if (cpLieu && cpLieu !== m.cp) return { motif: 'lieu dans une autre commune' };
  const k = a.cats.map(norm).filter(x => x.length < 25 && !/^agenda /.test(x)).slice(0, 3);
  const ev = { id: `mairie-${m.id}-${a.num || a.lien.replace(/\W+/g, '-').slice(-40)}`, t: a.titre.slice(0, 140), lat: m.lat, lon: m.lon, c: m.c, a: a.lieu.replace(/\s*-?\s*\b\d{5}\b.*$/, '').slice(0, 80), cp: m.cp,
    p: [{ s: a.s, e, st: a.st, et: a.et }], d: '', k, u: a.lien };
  // Aucune image : les affiches appartiennent souvent à des tiers (règle du 22 déc 2026).
  return { ev };
}

async function page(url) {
  for (let k = 0; k < 3; k++) {
    try { const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }); if (r.status === 404) return ''; if (r.ok) return await r.text(); } catch (e) { /* nouvel essai */ }
    await sleep(3000 * (k + 1));
  }
  throw new Error(`flux illisible ${url}`);
}

// Lit toutes les pages du flux d'une mairie (30 au plus, une seconde entre deux pages). Renvoie { events, ecartes: { motif: n } }.
export async function lireMairie(m, from, to) {
  const vus = new Set(), events = [], ecartes = {};
  for (let n = 1; n <= 30; n++) {
    const arts = lireFlux(await page(n === 1 ? m.flux : `${m.flux}&paged=${n}`));
    if (!arts.length) break;
    for (const a of arts) {
      const cle = `${norm(a.titre)}|${a.s}|${a.st}`; // même titre, même jour, même heure = doublon du site
      if (vus.has(cle)) { ecartes.doublon = (ecartes.doublon || 0) + 1; continue; }
      vus.add(cle);
      const r = enSortie(m, a, from, to);
      if (r.ev) events.push(r.ev); else ecartes[r.motif] = (ecartes[r.motif] || 0) + 1;
    }
    await sleep(1000);
  }
  return { events, ecartes };
}

// Une entrée par mairie, au format de AGENDAS (agendas.mjs) : { id, s, lire(from, to) }.
export const AGENDAS_MAIRIES = MAIRIES.map(m => ({ id: `mairie-${m.id}`, s: m.nom, async lire(from, to) { const r = await lireMairie(m, from, to); console.log('Mairie', m.id, r.events.length, JSON.stringify(r.ecartes)); return r.events; } }));
