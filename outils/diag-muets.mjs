// Pourquoi des sites de mairie restent-ils muets pour le robot ? Essai sur un échantillon (25 déc 2026). Ne publie rien :
// tout va dans le journal du workflow (diag-agendas-mairies.yml, entrée « outil » = diag-muets.mjs).
// Le relevé des modèles a trouvé plus d'un quart de sites muets : surtout des connexions sans réponse et des refus 503.
// Ici, on revient doucement (6 sites à la fois, le robot se nomme comme d'habitude) sur un échantillon de ces sites et on note,
// pour chacun : l'adresse de la machine qui l'héberge, la réponse, le serveur qui répond et le début du message de refus.
// On saura ainsi si le refus tient à l'hébergeur (une même machine pour des dizaines de communes) ou à la cadence du relevé.
// ECHANTILLON = autre liste JSON, pour un essai sur quelques sites.
import fs from 'node:fs';
import dns from 'node:dns/promises';

const UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const sites = JSON.parse(fs.readFileSync(process.env.ECHANTILLON || new URL('./diag-muets-echantillon.json', import.meta.url), 'utf8'));
const net = s => String(s || '').replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const compte = (o, k) => { o[k] = (o[k] || 0) + 1; };
const haut = (o, min, n) => Object.entries(o).filter(x => x[1] >= min).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v} ${k}`).join(' ; ');
const famille = c => (c === 200 ? 'répond' : typeof c === 'number' ? `refus ${c}` : /TIMEOUT|Timeout|ETIMEDOUT/.test(c) ? 'sans réponse' : /ENOTFOUND|EAI_AGAIN/.test(c) ? 'nom introuvable' : /CERT|SSL|TLS|SIGNATUR/.test(c) ? 'certificat' : `erreur ${c}`);

async function essai(site) {
  const t0 = Date.now();
  try {
    const r = await fetch(site, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'Accept-Language': 'fr-FR,fr;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
    const corps = (await r.text()).slice(0, 6000);
    const titre = net((corps.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]).slice(0, 70);
    const h = ['server', 'via', 'x-powered-by', 'x-cache', 'cf-ray', 'x-sucuri-id', 'retry-after', 'x-cdn', 'x-iplb-request-id', 'x-waf'].map(k => (r.headers.get(k) ? `${k}=${net(r.headers.get(k)).slice(0, 36)}` : '')).filter(Boolean).join(',');
    return { code: r.status, ms: Date.now() - t0, h, titre, extrait: r.ok ? '' : net(corps.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ')).slice(0, 170) };
  } catch (e) { return { code: String((e.cause && e.cause.code) || e.name || e.message).slice(0, 30), ms: Date.now() - t0, h: '', titre: '', extrait: '' }; }
}

const bilan = {}, parIp = {}, parServeur = {}, passages = {};
let rang = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (rang < sites.length) {
    const s = sites[rang++];
    let ip = '';
    try { ip = (await dns.lookup(new URL(s.site).hostname)).address; } catch (e) { ip = `nom ${e.code || 'introuvable'}`; }
    let r = await essai(s.site);
    // Un refus 503 ou 429 peut n'être que passager : second essai, douze secondes plus tard
    let second = '';
    if (r.code === 503 || r.code === 429) { await sleep(12000); const r2 = await essai(s.site); second = String(r2.code); if (r2.code === 200) r = { ...r2, code: 200 }; }
    const f = famille(r.code), bloc = ip.split('.').slice(0, 3).join('.');
    compte(bilan, f); compte(passages, `${famille(+s.avant || s.avant)} → ${f}`);
    if (f !== 'répond') { compte(parIp, `${bloc} (${f})`); const srv = (r.h.match(/server=([^,]*)/) || [])[1]; if (srv) compte(parServeur, `${srv} (${f})`); }
    console.log(['M', s.type, s.id, s.pop, net(s.nom), s.site, ip, `avant ${s.avant}`, r.code, second && `second essai ${second}`, `${r.ms} ms`, r.h, r.titre, r.extrait].join('|'));
  }
}));
console.log('BILAN échantillon', sites.length, JSON.stringify(bilan));
console.log('BILAN avant → maintenant', haut(passages, 1, 40));
console.log('BILAN machines qui refusent (trois premiers nombres de l’adresse)', haut(parIp, 2, 60));
console.log('BILAN serveurs qui refusent', haut(parServeur, 1, 30));
