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
    const src = [...h.matchAll(/<script[^>]+src=["']([^"']+)/gi)].map(x => x[1]).filter(x => !/jquery|google|bootstrap/i.test(x));
    out.push('SCRIPTS ' + src.join(' | ') + '\nDANS LA PAGE ' + [...h.matchAll(/<script(?![^>]+src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(x => x[1].replace(/\s+/g, ' ').slice(0, 700)).join(' ## ').slice(0, 2500));
    // Les adresses de données citées dans les scripts du site lui-même
    for (const x of src.slice(0, 6)) try { const u = new URL(x, r.url); if (u.hostname.split('.').slice(-2).join() !== new URL(r.url).hostname.split('.').slice(-2).join()) continue; const js = await (await fetch(u, { headers: { 'User-Agent': UA } })).text(); out.push('  ' + u.href + ' ' + js.length + ' ' + [...new Set([...js.matchAll(/["'`]((?:https?:\/\/|\/)[\w./?=&{}$:-]{4,120})["'`]/g)].map(m => m[1]).filter(k => /api|agenda|event|index|search|ajax|graphql|json|recherche/i.test(k)))].slice(0, 40).join(' | ')); } catch (e) { out.push('  ' + x + ' ' + e.message); }
  } catch (e) { out.push('ERREUR ' + ((e.cause && e.cause.code) || e.name)); }
  console.log(out.join('\n'));
}));
