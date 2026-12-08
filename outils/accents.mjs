// Réparation des lettres accentuées cassées (« Suc��-sur-Erdre » pour « Sucé-sur-Erdre »).
// Cause : une partie des fiches DATAtourisme arrive déjà avec deux caractères de remplacement (U+FFFD) à la place de chaque lettre accentuée.
// Méthode : on essaie chaque lettre accentuée possible à la place de chaque paire cassée et on garde le mot qui existe ailleurs dans les données
// (noms de communes, catégories, titres bien écrits). Sans mot connu : « é » (lettre la plus fréquente) ou « É » si le mot est en majuscules.
const BAD = /\uFFFD+/;
const LOW = ['é', 'è', 'ê', 'ë', 'à', 'â', 'î', 'ï', 'ô', 'ù', 'û', 'ç', 'ü', 'ö', 'ä', 'œ'];
const UP = ['É', 'È', 'Ê', 'Ë', 'À', 'Â', 'Î', 'Ï', 'Ô', 'Ù', 'Û', 'Ç', 'Ü', 'Ö', 'Ä', 'Œ'];
const WORD = /[\p{L}\uFFFD]+/gu;
const key = w => w.toLowerCase();

export function lexiconFrom(strings) {
  const lex = new Map();
  for (const s of strings) { if (!s || BAD.test(s)) continue;
    for (const w of s.match(WORD) || []) { if (/[^\x00-\x7F]/.test(w)) lex.set(key(w), (lex.get(key(w)) || 0) + 1); } }
  return lex;
}
// un mot cassé : chaque suite de U+FFFD (1 à 3 signes) = une lettre accentuée
function fixWord(w, lex) {
  const parts = w.split(/\uFFFD{2}|\uFFFD/);
  const n = parts.length - 1; if (!n) return w;
  const upper = w === w.toUpperCase() && w.replace(/\uFFFD+/g, '').length >= 2;
  const first = w.startsWith('\uFFFD');
  const set = upper ? UP : LOW;
  let best = null, bestN = 0;
  if (n <= 3) {
    const rec = (i, acc, cur) => { if (i === n) { const c = acc + parts[n]; const f = lex.get(key(c)) || 0; if (f > bestN) { bestN = f; best = c; } return; }
      for (const ch of [...set, ...(upper ? [] : UP.slice(0, 1))]) rec(i + 1, acc + parts[i] + ch, cur); };
    rec(0, '', 0);
  }
  const g = byRule(w, parts, n, upper); if (g) return g;
  if (best) return best;
  return parts.map((p, i) => i < n ? p + ((upper || (first && i === 0)) ? 'É' : 'é') : p).join('');
}
// règles du français quand le mot est inconnu : Château/Châtel, Île, -ière/-ère/-ères, lès, -ée
function byRule(w, parts, n, upper) {
  if (n !== 1) return null;
  const [a, b] = parts, A = a.toLowerCase(), B = b.toLowerCase(), pick = (lo, up) => a + (upper ? up : lo) + b;
  if (/(^|[^a-z])ch$/i.test(a) && /^(teau|tel|tain|tillon|teaubriant)/.test(B)) return pick('â', 'Â');
  if (A === '' && /^le(s)?$/.test(B)) return pick('Î', 'Î');
  if (/i$/.test(A) && /^r(e|es)?$/.test(B)) return pick('è', 'È');
  if (/^(re|res)$/.test(B) && /[bcdfgmnprstv]$/.test(A)) return pick('è', 'È');
  if (/^s$/.test(B) && /l$/.test(A)) return pick('è', 'È');
  return null;
}
// trois signes cassés = un caractère de 3 octets : l'apostrophe courbe entre deux lettres, le tiret long entre deux espaces
const pre = s => String(s).replace(/(?<=\p{L})\uFFFD{3}(?=\p{L})/gu, '’').replace(/(?<=\s)\uFFFD{3}(?=\s)/g, '–');
export function repair(s, lex) { return BAD.test(s || '') ? pre(s).replace(WORD, w => (BAD.test(w) ? fixWord(w, lex) : w)).replace(/�+/g, '') : s; }
export function repairEvents(lists) {
  const all = lists.flat(), L = lexiconFrom(all.flatMap(e => [e.c, e.t, e.a, e.n, ...(e.k || []), e.d]));
  let n = 0;
  for (const e of all) for (const f of ['c', 't', 'a', 'n', 'd']) if (BAD.test(e[f] || '')) { e[f] = repair(e[f], L); n++; }
  for (const e of all) if ((e.k || []).some(x => BAD.test(x))) { e.k = e.k.map(x => repair(x, L)); n++; }
  return n;
}
