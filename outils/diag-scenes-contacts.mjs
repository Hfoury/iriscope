// 8 déc 2026 : adresses de contact des scènes nationales (lecture seule, ne publie rien).
// Pour chaque site de outils/liens-manuels.json : page d'accueil + pages contact / mentions légales / infos pratiques,
// et on relève les adresses écrites en clair ou en « mailto: ». Rien n'est deviné.
import fs from 'fs';
const brut = JSON.parse(fs.readFileSync(new URL('./liens-manuels.json', import.meta.url), 'utf8'));
const liens = Array.isArray(brut) ? brut : (brut.liens || Object.values(brut).find(Array.isArray) || []);
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; IriScope/1.0; +https://iriscope-app.fr)', 'Accept-Language': 'fr' };
const get = async u => { try { const c = new AbortController(); const t = setTimeout(() => c.abort(), 12000); const r = await fetch(u, { headers: UA, redirect: 'follow', signal: c.signal }); clearTimeout(t); if (!r.ok) return ''; return (await r.text()).slice(0, 900000); } catch (e) { return ''; } };
const mails = h => { const s = new Set(); const t = h.replace(/&#64;|&commat;|\s?\[at\]\s?|\s?\(at\)\s?/gi, '@').replace(/&#46;|\s?\[dot\]\s?/gi, '.');
  for (const m of t.matchAll(/[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi)) { const a = m[0].toLowerCase(); if (!/\.(png|jpg|jpeg|gif|webp|svg|css|js)$/.test(a) && !/sentry|wixpress|example\.|domain\.|email\.com$|votre|prenom|nom@/.test(a)) s.add(a); }
  return [...s]; };
const want = /contact|mention|legal|pratique|equipe|nous-ecrire|infos|a-propos|presse/i;
const out = [];
const un = async l => {
  const base = new URL(l.u).origin;
  const home = await get(base + '/') || await get(l.u);
  const found = new Map(); const add = (list, src) => { for (const a of list) if (!found.has(a)) found.set(a, src); };
  add(mails(home), 'accueil');
  const links = new Set();
  for (const p of ['/contact', '/contacts', '/mentions-legales', '/infos-pratiques', '/nous-contacter']) links.add(base + p);
  for (const m of home.matchAll(/href=["']([^"'#]+)["']/gi)) { let u; try { u = new URL(m[1], base + '/'); } catch (e) { continue; } if (u.origin === base && want.test(u.pathname) && !/\.(pdf|jpg|png)$/i.test(u.pathname)) links.add(u.href); }
  const pages = await Promise.all([...links].slice(0, 9).map(async u => [new URL(u).pathname, mails(await get(u))]));
  for (const [pth, l2] of pages) add(l2, pth);
  out.push({ n: l.n, site: base, ok: !!home, mails: [...found] });
  console.log(`${l.n} | ${base} | ${home ? 'lu' : 'ILLISIBLE'} | ${[...found].map(([a, s]) => `${a} [${s}]`).join(' ; ') || 'AUCUNE'}`);
};
for (let i = 0; i < liens.length; i += 8) await Promise.all(liens.slice(i, i + 8).map(un));
console.log('\nSalles lues :', out.filter(x => x.ok).length, '/', out.length, '· avec adresse :', out.filter(x => x.mails.length).length);
