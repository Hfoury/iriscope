// 8 déc 2026 : pages de contact (avec formulaire) de 4 scènes nationales sans adresse publique. Lecture seule.
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; IriScope/1.0; +https://iriscope-app.fr)', 'Accept-Language': 'fr' };
const get = async u => { try { const c = new AbortController(); const t = setTimeout(() => c.abort(), 12000); const r = await fetch(u, { headers: UA, redirect: 'follow', signal: c.signal }); clearTimeout(t); return { ok: r.ok, url: r.url, h: r.ok ? (await r.text()).slice(0, 900000) : '' }; } catch (e) { return { ok: false, url: u, h: '' }; } };
for (const base of ['https://www.theatre-hexagone.eu', 'https://www.letangram.com', 'https://epcc.letangram.com', 'https://www.tropiques-atrium.fr', 'https://tropiques-atrium.fr/scene-nationale', 'https://www.chateauvallon-liberte.fr']) {
  const home = await get(base + '/');
  const links = new Set();
  for (const m of home.h.matchAll(/href=["']([^"'#]+)["']/gi)) { let u; try { u = new URL(m[1], home.url); } catch (e) { continue; } if (/contact|ecrire|écrire|nous-joindre/i.test(u.pathname + m[0])) links.add(u.href); }
  for (const p of ['/contact', '/contact/', '/nous-contacter', '/contacts']) links.add(new URL(base).origin + p);
  console.log('\n== ' + base + (home.ok ? '' : ' (accueil illisible)'));
  for (const u of [...links].slice(0, 12)) { const r = await get(u); if (!r.ok) continue;
    const forms = [...r.h.matchAll(/<form[\s\S]*?<\/form>/gi)].map(f => f[0]).filter(f => /textarea/i.test(f));
    const max = (r.h.match(/<textarea[^>]*maxlength=["']?(\d+)/i) || [])[1];
    const title = ((r.h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    console.log(`${r.url} | ${title} | formulaire avec zone de texte : ${forms.length ? 'OUI' : 'non'}${max ? ' (max ' + max + ' car.)' : ''} | iframe : ${/<iframe/i.test(r.h) ? 'oui' : 'non'}`); }
}
