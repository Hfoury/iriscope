// Pour une page d'agenda que le relevé n'a pas su lire : ses familles de liens (avec leurs intitulés), et les traces d'un agenda chargé
// après coup (adresses de données dans le code). PAGES = adresses séparées par un espace. Ne publie rien.
import { ent } from './mairies.mjs';
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
await Promise.all((process.env.PAGES || '').split(/\s+/).filter(Boolean).map(async u => {
  const out = [`\n===== ${u}`];
  try {
    const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }), h = await r.text();
    out.push(`${r.status} ${r.url} ${h.length} signes`);
    const fam = {};
    for (const [, lien, t] of h.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      let x; try { x = new URL(lien.replace(/&amp;/g, '&'), r.url); } catch { continue; }
      if (!/^http/.test(x.protocol)) continue;
      const k = (x.host === new URL(r.url).host ? '' : x.host) + x.pathname.replace(/[^/]*\/?$/, '') + (x.search ? '?' + [...x.searchParams.keys()].join('&') : '');
      (fam[k] ||= []).push(`${x.pathname.split('/').filter(Boolean).pop() || ''} « ${ent(t).slice(0, 60)} »`);
    }
    for (const [k, l] of Object.entries(fam).filter(([k]) => !/facebook|twitter|linkedin|instagram|youtube/.test(k)).sort((a, b) => b[1].length - a[1].length).slice(0, 14)) out.push(`${l.length} × ${k} : ${[...new Set(l)].slice(0, 3).join(' ; ')}`);
    const api = [...new Set([...h.matchAll(/["'(]((?:https?:)?\/[^"'()\s<>]*(?:api|ajax|json|openagenda|algolia|graphql|search|agenda)[^"'()\s<>]*)["')]/gi)].map(m => m[1]))].filter(x => !/\.(?:css|png|jpe?g|svg|woff2?)/.test(x)).slice(0, 14);
    out.push('DONNÉES ' + api.join(' | ').slice(0, 1500));
    out.push('JSON-LD ' + (h.match(/"@type"\s*:\s*"[A-Za-z]*Event"/g) || []).length + ' · iframe ' + [...h.matchAll(/<iframe[^>]+src=["']([^"']+)/gi)].map(m => m[1].slice(0, 90)).slice(0, 4).join(' '));
  } catch (e) { out.push('ERREUR ' + ((e.cause && e.cause.code) || e.name)); }
  console.log(out.join('\n'));
}));
