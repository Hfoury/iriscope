// Un court extrait du texte de la mairie pour chaque sortie (choix d'Hervé du 28 déc 2026 : « Oui, un court extrait avec la source »).
// Une ou deux phrases entières, telles qu'écrites sur le site ; le nom de la mairie et le lien sont déjà portés par la sortie.
// On ne réécrit rien et on ne devine rien : quand la page n'a pas de vraie phrase sur la sortie, l'extrait reste vide.
import { ent, norm } from './mairies.mjs';

export const EXTRAIT_MAX = 230;
// Ce qui n'est pas une présentation de la sortie : coordonnées, billetterie, informations pratiques, textes du site lui-même
const COORDONNEES = /[\w.+-]+@[\w-]+\.\w{2,}|https?:\/\/|\bwww\.|(?:\+33|\b0)[\s.]?\d(?:[\s.-]?\d{2}){4}\b/i;
const TECHNIQUE = /cookie|consentement|consentir|[\w-]+="|&\w+;|%[0-9a-f]{2}%?|appeared first|est apparu en premier|^en effet|^par ailleurs|^de plus|^enfin|javascript|navigateur|newsletter|mentions legales|donnees personnelles|politique de confidentialite|plan du site|partager (?:sur|cette|cet|la page)|haut de page|tous droits|en savoir plus|lire la suite|imprimer|telecharger|ajouter a (?:mon|l.)|aller au contenu|captcha|\.(?:pdf|docx?|jpe?g|png)\b|nombre de places|retrouvez (?:tou|toutes|ici|l.agenda|l.ensemble|les derniers)|publie le|mis a jour|modifie le|retour (?:a|aux) |consulte[rz] (?:le|la|les|l.)? ?(?:agenda|programme complet)|tous les evenements|toute l.actualite|les champs|formulaire|abonne[rz].vous|credits? photo|google maps|openstreetmap|itineraire/;
const PRATIQUE = /^\W*(?:tarifs?|horaires?|lieux?|adresse|dates?|heures?|ou|quand|contacts?|renseignements?|infos?|informations?|reservations?|inscriptions?|billetterie|telephone|tel|mail|courriel|organisateurs?|organise par|public|duree|age|gratuit|entree|plein tarif|sur (?:reservation|inscription)|places? limitees?|acces|parking|ouverture|le \d|du \d|les \d|(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) \d|a partir de \d|de \d|\d)(?![a-z])/;

// Le texte d'un morceau de page, un paragraphe par ligne
const lignes = x => String(x || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<br\s*\/?>\s*<br\s*\/?>|<\/?(?:p|div|li|ul|ol|h\d|dd|dt|td|tr|section|article|blockquote)\b[^>]*>/gi, '\n').replace(/<br\s*\/?>/gi, ' ')
  .split('\n').map(ent).filter(Boolean);
// Les phrases d'un paragraphe. Le point d'une abréviation ou d'une initiale (« M. Durand », « St. », « J.-S. Bach ») ne finit pas une phrase.
const phrases = t => String(t).replace(/([.!?…]["»”)]?)\s+(?=["«“(]?\s?[\p{Lu}\d])/gu, (tout, p, i, s) => (p === '.' && /(?:^|[\s(.-])(?:\p{L}|MM?|Mme|Mlle|Dr|Pr|St|Ste|av|bd|env|min|n|cf|ex)$/u.test(s.slice(0, i)) ? tout : `${p}\n`)).split('\n').map(x => x.trim()).filter(Boolean);
const bonne = p => {
  const n = norm(p), w = n.split(/[^a-z0-9]+/).filter(x => x.length > 1), l = p.replace(/[^\p{L}]/gu, '');
  if (w.length < 6 || p.length < 35 || COORDONNEES.test(p) || TECHNIQUE.test(n) || PRATIQUE.test(n)) return false;
  if (l.length && l.replace(/\P{Lu}/gu, '').length / l.length > 0.5) return false; // tout en capitales
  if ((p.match(/\d/g) || []).length > p.length / 6 || (p.match(/[|•›>/]/g) || []).length > 2) return false; // horaires, menus
  return !/[{}<\[\]]/.test(p.replace(/\[(?:…|\.\.\.)\]/g, ''));
};
// Le texte (ou le code de la page) → une ou deux phrases, ou rien
export function extrait(texte, titre = '') {
  const nt = norm(titre).replace(/[^a-z0-9]+/g, ' ').trim();
  for (const l0 of lignes(texte)) {
    // « exceptionnelle.Dès les années 1930 » : l'espace oubliée est remise ; « // Venez… », « – Venez… » : la puce est retirée
    const l = l0.replace(/([\p{Ll}»][.!?])(?=\p{Lu}[\p{Ll}’'])/gu, '$1 ').replace(/^[^\p{L}\d«"“(]+/u, '');
    const coupe = /(?:\[?(?:…|\.\.\.)\]?)\s*$/.test(l), ph = phrases(l.replace(/\s*\[(?:…|\.\.\.)\]\s*$/, '…'));
    let out = '';
    for (const [i, p] of ph.entries()) {
      const nu = norm(p).replace(/[^a-z0-9]+/g, ' ').trim();
      if (!bonne(p) || nu === nt) { if (out) break; continue; }
      if (coupe && i === ph.length - 1 && out) break; // la dernière phrase d'un résumé coupé par le site n'est pas entière
      if (out && out.length + p.length + 1 > EXTRAIT_MAX) break;
      out = out ? `${out} ${p}` : p;
      if (out.length > EXTRAIT_MAX || phrases(out).length >= 2) break;
    }
    if (!out) continue;
    if (out.length > EXTRAIT_MAX + 40) out = `${out.slice(0, EXTRAIT_MAX).replace(/\s+\S*$/, '').replace(/[\s,;:–-]+$/, '')}…`;
    // Sans point final, on ne sait pas si la phrase est entière (étiquette, titre, phrase coupée par la mise en page) : passé
    if (!/[.!?…»”")]$/.test(out)) continue;
    return out.replace(/\s+([,.])/g, '$1');
  }
  return '';
}

// La page d'une sortie → son extrait : la présentation écrite sous le titre, puis celle donnée aux moteurs de recherche.
export function extraitPage(html, titre = '') {
  const h = String(html || '');
  let e = '';
  for (const m of h.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const tous = [].concat(JSON.parse(m[1])).flatMap(x => (x && x['@graph'] ? x['@graph'] : [x]));
      for (const x of tous) if (x && /Event$/.test([].concat(x['@type'] || '').join(' ')) && norm(ent(x.name)) === norm(titre)) e = e || extrait(ent(x.description).includes('<') ? ent(x.description) : x.description, titre);
    } catch { /* données illisibles */ }
  }
  if (e) return e;
  const net = h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|nav|footer|aside|form|figure|noscript|button|select|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi, '\n');
  const nt = norm(titre).replace(/[^a-z0-9]+/g, ' ').trim();
  const T = [...net.matchAll(/<h([12])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].find(m => nt && norm(ent(m[2])).replace(/[^a-z0-9]+/g, ' ').includes(nt)) || net.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/i);
  if (T) {
    // Le corps s'arrête où commencent les autres sorties proposées, ou les blocs communs à toutes les pages
    const corps = net.slice(T.index + T[0].length), fin = corps.search(/<h\d[^>]*>(?:\s|<[^>]+>)*(?:[àa] (?:voir|lire|d[ée]couvrir)|voir aussi|autres?\b|les autres|(?:nos|les) (?:prochains|derni)|dans la m[êe]me|vous aimerez|prochain|[ée]v[ée]nements?\b|agenda\b|actualit|contact|newsletter|suivez|en (?:un clic|1 clic)|acc[èe]s)/i);
    for (const re of [/<p\b[^>]*>([\s\S]*?)<\/p>/gi, null]) {
      const zone = (fin >= 0 ? corps.slice(0, fin) : corps).slice(0, 40000);
      e = extrait(re ? [...zone.matchAll(re)].map(m => `<p>${m[1]}</p>`).join('') : zone.slice(0, 12000), titre);
      if (e) return e;
    }
  }
  // La description de la page : gardée seulement si elle parle bien de cette sortie (un mot du titre), car beaucoup de sites y mettent celle de la ville
  const metas = [...h.matchAll(/<meta\b[^>]*>/gi)].map(m => m[0]).filter(x => /(?:name|property)=["'](?:og:)?description["']/i.test(x)).map(x => ent((x.match(/content="([^"]*)"/i) || x.match(/content='([^']*)'/i) || [])[1]));
  const cles = nt.split(' ').filter(x => x.length > 3);
  for (const x of metas) { const d = extrait(x, titre), n = norm(d); if (d && cles.some(c => n.includes(c))) return d; }
  return '';
}

// Un extrait qui cite un autre jour que ceux de la sortie (« le samedi 9 décembre », texte de l'an dernier resté sur la page) la contredirait.
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const autreDate = (d, p) => [...norm(d).matchAll(new RegExp(`\\b(\\d{1,2})(?:er)? (${MOIS.join('|')})\\b(?: (\\d{4}))?`, 'g'))].some(([, j, m, a]) => {
  const md = `${String(MOIS.indexOf(m) + 1).padStart(2, '0')}-${j.padStart(2, '0')}`;
  return !p.some(q => [...new Set([q.s.slice(0, 4), q.e.slice(0, 4)])].some(y => (!a || a === y) && `${y}-${md}` >= q.s && `${y}-${md}` <= q.e));
});
// Le même extrait sous des titres différents d'un même site parle du site, pas de la sortie : il est retiré.
export function sansRepetes(events) {
  const par = new Map();
  for (const x of events) if (x.d) { if (!par.has(x.d)) par.set(x.d, new Set()); par.get(x.d).add(norm(x.t)); }
  for (const x of events) if (x.d && (par.get(x.d).size > 1 || autreDate(x.d, x.p))) x.d = '';
  return events;
}
