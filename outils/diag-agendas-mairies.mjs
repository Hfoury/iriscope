// Diagnostic manuel (22 déc 2026) : quelles mairies publient leur agenda sous une forme lisible par un robot ?
// Règle d'Hervé du 22 déc 2026 : agendas des mairies et offices publics repris, faits seuls (voir outils/mairies.mjs).
// Ne publie rien : écrit la liste dans le journal du workflow. Communes d'au moins POP_MIN habitants (geo.api.gouv.fr),
// adresse du site prise dans l'annuaire officiel (service-public, Licence Ouverte).
// Trois formes cherchées : 1) flux WordPress « /feed/?post_type=agenda » (prestataire Créasit, comme Saint-Gilles) ;
// 2) extension « The Events Calendar » (/wp-json/tribe/events/v1/events) ; 3) autre WordPress avec un type « agenda/événement ».
import fs from 'node:fs';
import { execSync } from 'node:child_process';
const POP_MIN = +(process.env.POP_MIN || 2000), PAR = 24, UA = 'iriscope-sources/1.0 (+https://github.com/Hfoury/iriscope)';
const from = new Date().toISOString().slice(0, 10), to = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

const communes = await (await fetch('https://geo.api.gouv.fr/communes?fields=code,nom,population&format=json')).json();
const pop = new Map(communes.filter(c => (c.population || 0) >= POP_MIN).map(c => [c.code, c]));
execSync('curl -sfL -o /tmp/annuaire.tar.bz2 https://lecomarquage.service-public.gouv.fr/donnees_locales_v4/all_latest.tar.bz2 && mkdir -p /tmp/annuaire && tar xjf /tmp/annuaire.tar.bz2 -C /tmp/annuaire --wildcards "*local.json"', { stdio: 'inherit' });
const f = fs.readdirSync('/tmp/annuaire', { recursive: true }).find(x => String(x).endsWith('local.json'));
const raw = JSON.parse(fs.readFileSync(`/tmp/annuaire/${f}`, 'utf8'));
const sites = new Map();
for (const r of raw.service || []) {
  const insee = r.code_insee_commune || '';
  if (!pop.has(insee) || sites.has(insee)) continue;
  if (!(r.pivot || []).some(p => p.type_service_local === 'mairie')) continue;
  let site = ((r.site_internet || [])[0] || {}).valeur || '';
  if (!/^https?:\/\//i.test(site)) continue;
  try { site = new URL(site).origin.replace(/^http:/, 'https:'); } catch { continue; }
  sites.set(insee, site);
}
console.log(`Communes ≥ ${POP_MIN} hab. : ${pop.size} ; avec un site dans l'annuaire : ${sites.size}`);

async function get(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(12000) });
    return r.ok ? await r.text() : '';
  } catch { return ''; }
}
async function sonde(insee, site) {
  const c = pop.get(insee), out = [];
  const feed = await get(`${site}/feed/?post_type=agenda`);
  if (/<date_de_debut_agenda>/.test(feed)) {
    const dates = [...feed.matchAll(/<date_de_debut_agenda>(?:<!\[CDATA\[)?(\d{8})/g)].map(m => m[1]);
    out.push(['CREASIT', dates.length, dates.sort().pop() || '']);
  } else {
    const tribe = await get(`${site}/wp-json/tribe/events/v1/events?per_page=50&start_date=${from}&end_date=${to}`);
    let j = null; try { j = JSON.parse(tribe); } catch {}
    if (j && Array.isArray(j.events)) out.push(['TRIBE', j.total ?? j.events.length, '']);
    else {
      const types = await get(`${site}/wp-json/wp/v2/types`);
      let t = null; try { t = JSON.parse(types); } catch {}
      if (t && typeof t === 'object') {
        const k = Object.keys(t).filter(x => /agenda|event|evenement|manifestation|sortie/i.test(x));
        out.push([k.length ? 'WP-TYPE' : 'WP-SANS', k.join(','), '']);
      }
    }
  }
  for (const o of out) console.log(['AGENDA', o[0], insee, c.nom, c.population, site, o[1], o[2]].join(' | '));
  return out[0]?.[0] || 'AUTRE';
}
const file = [...sites.entries()], bilan = {};
for (let i = 0; i < file.length; i += PAR) {
  const r = await Promise.all(file.slice(i, i + PAR).map(([insee, site]) => sonde(insee, site)));
  for (const x of r) bilan[x] = (bilan[x] || 0) + 1;
  if (i % (PAR * 20) === 0) console.log(`… ${i + PAR}/${file.length}`, JSON.stringify(bilan));
}
console.log('BILAN', JSON.stringify(bilan));
