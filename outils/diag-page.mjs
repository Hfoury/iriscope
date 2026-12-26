// Montre dans le journal le squelette de quelques pages d'un site, pour écrire le lecteur d'un nouveau modèle d'agenda.
// L'atelier ne peut pas joindre les sites des mairies : ce petit outil les lit depuis GitHub (diag-agendas-mairies.yml,
// entrée « outil » = diag-page.mjs). Il ne publie rien et ne garde rien.
//   PAGES   = adresses de départ, séparées par un espace
//   SUIVRE  = motifs séparés par « ;; » : depuis chaque page de départ, on suit le premier lien qui répond au 1er motif,
//             puis depuis cette page le premier lien qui répond au 2e, etc. (exemple : « /fr/ev/\d+/ ;; /fr/ev/\d+/\d+/ »)
//   DEBUT   = motif où commencer l'extrait (sinon <main>, sinon <body>) ; MAX = taille de l'extrait (18 000 signes)
// Une page par seconde, le robot se nomme comme d'habitude.
const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PAGES = (process.env.PAGES || '').split(/\s+/).filter(Boolean);
const SUIVRE = (process.env.SUIVRE || '').split(';;').map(s => s.trim()).filter(Boolean);
const DEBUT = process.env.DEBUT || '', MAX = +(process.env.MAX || 18000);

async function lire(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'Accept-Language': 'fr-FR,fr;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(25000) });
  return { code: r.status, url: r.url, type: r.headers.get('content-type') || '', html: await r.text() };
}
// Le squelette : sans scripts, styles, dessins ni commentaires ; les données JSON-LD d'événements sont gardées (elles servent aux lecteurs),
// sans leur texte de présentation, qui prendrait toute la place.
function squelette(html, ancre) {
  const ld = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1].replace(/\s+/g, ' ').trim()).filter(x => /Event/.test(x))
    .map(x => `«JSON-LD ${x.replace(/"(description|articleBody)":\s*"(?:[^"\\]|\\.)*"/g, '"$1":"…"').slice(0, 1800)}»`).join(' ');
  let h = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>|<!--[\s\S]*?-->|<noscript[\s\S]*?<\/noscript>/gi, ' ').replace(/\s+/g, ' ');
  // Où commencer : le motif DEBUT ; sinon un peu avant le premier lien à suivre (la liste des événements est autour) ;
  // sinon un peu avant le grand titre ; sinon <main>, sinon <body>.
  const lien = ancre ? [...h.matchAll(/href="([^"#]+)"/g)].find(x => ancre.test(x[1].replace(/&amp;/g, '&'))) : null;
  // Le grand titre : celui qui reprend le début du titre de la page (le premier <h1> est souvent le logo du bandeau)
  const mot = ((html.match(/<title[^>]*>\s*([^<|]{6,40})/i) || [])[1] || '').trim().slice(0, 18).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const t = mot ? h.search(new RegExp(`<h[1-3][^>]*>(?:\\s|<[^>]+>)*${mot}`, 'i')) : -1, h1 = t >= 0 ? t : h.search(/<h1\b/i);
  const d = DEBUT ? h.search(new RegExp(DEBUT, 'i')) : -1;
  const m = d >= 0 ? d : lien ? Math.max(lien.index - 1500, 0) : h1 >= 0 ? Math.max(h1 - 300, 0) : Math.max(h.search(/<main\b/i), 0) || Math.max(h.search(/<body\b/i), 0);
  h = h.slice(m, m + MAX).replace(/ (?:style|srcset|sizes|data-srcset|onclick|aria-[a-z]+|role|tabindex|loading|decoding|width|height)="[^"]*"/gi, '');
  return { texte: h, ld };
}
function montre(nom, p, ancre) {
  const s = squelette(p.html, ancre), flux = [...new Set([...p.html.matchAll(/<link[^>]+(?:rss|atom|calendar|json)[^>]*>/gi)].map(m => m[0].replace(/\s+/g, ' ')))].slice(0, 6).join(' ');
  console.log(`\n===== ${nom} | ${p.code} | ${p.url} | ${p.type} | ${p.html.length} signes`);
  if (flux) console.log(`FLUX ${flux}`);
  if (s.ld) console.log(s.ld);
  for (let i = 0; i < s.texte.length; i += 1400) console.log(s.texte.slice(i, i + 1400));
}
for (const depart of PAGES) {
  try {
    const motifs = SUIVRE.map(m => new RegExp(m, 'i'));
    let p = await lire(depart); montre('départ', p, motifs[0]);
    for (const [n, re] of motifs.entries()) {
      const liens = [...p.html.matchAll(/href="([^"#]+)"/g)].map(m => m[1].replace(/&amp;/g, '&')), lien = liens.find(h => re.test(h));
      if (!lien) {
        // Aucun lien ne répond : on donne les formes des liens de la page (chiffres remplacés par 9), pour trouver le bon motif
        const f = {}; for (const h of liens) { const k = h.replace(/^https?:\/\/[^/]+/, '').replace(/\d+/g, '9').replace(/9-[a-z0-9-]+/g, '9-x').slice(0, 60); f[k] = (f[k] || 0) + 1; }
        console.log(`\n===== suite ${n + 1} : aucun lien ne répond à « ${SUIVRE[n]} ». Formes des liens : ${Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${v} ${k}`).join(' ; ')}`);
        break;
      }
      await sleep(1000);
      p = await lire(new URL(lien, p.url).href); montre(`suite ${n + 1} (${SUIVRE[n]})`, p, motifs[n + 1]);
    }
  } catch (e) { console.log(`\n===== ${depart} | ERREUR ${String((e.cause && e.cause.code) || e.message).slice(0, 80)}`); }
  await sleep(1000);
}
