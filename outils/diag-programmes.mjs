// Relevé du texte de quelques pages de programme (fêtes annoncées sur une seule ligne dans l'agenda). Ne publie rien : le journal montre,
// pour chaque adresse, les lignes utiles de la page. PAGES = adresses, ou le fichier outils/essais/programmes.txt (une par ligne).
// Suit aussi, une fois, le lien « programme » le plus proche quand la page n'a pas d'horaires.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { ent } from './mairies.mjs';
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)', F = new URL('./essais/programmes.txt', import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const urls = (process.env.PAGES || (fs.existsSync(F) ? fs.readFileSync(F, 'utf8') : '')).split(/\s+/).filter(Boolean);
// Dépliant en PDF : son texte, mis en page (pdftotext, paquet poppler-utils). Les « < » du texte sont neutralisés : la suite lit du HTML.
const textePdf = b => { try { return execFileSync('pdftotext', ['-layout', '-', '-'], { input: b, maxBuffer: 5e7 }).toString().replace(/</g, ' ').replace(/\n/g, '<br>'); } catch { return ''; } };
const lire = async u => { try { const r = await fetch(u, { headers: { 'User-Agent': UA, 'Accept-Language': 'fr-FR,fr;q=0.9' }, signal: AbortSignal.timeout(45000) }); return { code: r.status, url: r.url, html: !r.ok ? '' : /pdf/i.test(r.headers.get('content-type') || '') ? `<h1></h1>${textePdf(Buffer.from(await r.arrayBuffer()))}` : await r.text() }; } catch (e) { return { code: String((e.cause && e.cause.code) || e.name), url: u, html: '' }; } };
const lignes = h => { const c = h.replace(/<(script|style|svg|noscript|nav|header|footer|form)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, ' ').replace(/<br\s*\/?>|<\/(?:p|div|li|h\d|td|tr|section)>/gi, '\n'); const i = c.search(/<h1\b/i); return c.slice(Math.max(i, 0)).split('\n').map(ent).filter(x => x.length > 1); };
const HEURE = /\b\d{1,2} ?(?:h|:) ?\d{0,2}\b/;
const file = [...urls]; let faits = 0; const sorties = new Map();
await Promise.all(Array.from({ length: 12 }, async () => { for (let u; (u = file.shift());) {
  let p = await lire(u), l = lignes(p.html), autres = [];
  const prog = [...p.html.matchAll(/href=["']([^"'#]+)["'][^>]*>([\s\S]{0,300}?)<\/a>/gi)].map(m => ({ h: m[1].replace(/&amp;/g, '&'), t: ent(m[2]) })).filter(x => /programme|noel|no%c3%abl|festivit/i.test(x.h + x.t));
  for (const x of prog) { try { autres.push(new URL(x.h, p.url).href); } catch { /* lien illisible */ } }
  autres = [...new Set(autres)].filter(h => h !== p.url).slice(0, 6);
  if (l.filter(x => HEURE.test(x)).length < 3) for (const h of autres.filter(h => !/\.(pdf|jpe?g|png)/i.test(h) && new URL(h).hostname === new URL(p.url).hostname).slice(0, 1)) { await sleep(1000); const q = await lire(h), m = lignes(q.html); if (m.filter(x => HEURE.test(x)).length > l.filter(x => HEURE.test(x)).length) { p = q; l = m; } }
  sorties.set(u, `===== ${u} | ${p.code} | ${p.url} | ${l.filter(x => HEURE.test(x)).length} lignes à horaires\nLIENS ${autres.join(' ')}\n${l.join('\n').slice(0, 40000)}`); faits++;
} }));
for (const u of urls) console.log(sorties.get(u));
console.log('Pages lues :', faits);
