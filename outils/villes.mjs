// Liste de toutes les villes traitées, pour l'écran « Administration » du site et de l'appli (villes.json, branche « agendas ») :
//   { maj, villes: [{ nom, dep, population, etat: 'lue' | 'en panne' | 'pas lue', raison, sorties, lu_le, lien }] }
// Lues ou en panne = mairies-liste.json (et programmes recopiés à la main) ; pas lues = toutes les autres communes de 5 000 habitants
// et plus, avec la raison trouvée par le relevé (villes-non-lues.json, écrit par ranger-grandes-villes.mjs).
import fs from 'node:fs';
const lire = f => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
export const SEUIL = 5000;

// liste = mairies-liste.json ; bilan = { clé: nombre de sorties ou « erreur … » } ; vues = { clé: jour de la dernière lecture réussie }
export function listeVilles({ liste, bilan, vues = {}, communes, nonLues = {}, programmes = [], maj }) {
  const infos = new Map(communes.map(c => [c.code, c])), agglo = new Map();
  for (const c of communes) if (c.codeEpci) agglo.set(c.codeEpci, (agglo.get(c.codeEpci) || 0) + (c.population || 0));
  const jour = maj.slice(0, 10), villes = [], prises = new Set();
  const ville = (insee, nom, reste) => { const c = infos.get(insee) || {}; villes.push({ nom, dep: c.codeDepartement || (/^9[78]/.test(insee) ? insee.slice(0, 3) : insee.slice(0, 2)), population: c.population || 0, ...reste }); };
  for (const l of liste) {
    const cle = l.cle || l.insee, b = bilan[cle], panne = typeof b !== 'number';
    if (!l.cle) prises.add(l.insee);
    // Une intercommunalité compte les habitants de toutes ses communes
    const pop = l.cle ? agglo.get(infos.get(l.insee)?.codeEpci) : 0;
    ville(l.insee, l.cle ? (l.source || l.nom) : l.nom, {
      ...(pop ? { population: pop } : {}),
      etat: panne ? 'en panne' : 'lue', ...(panne ? { raison: raisonPanne(b) } : {}),
      sorties: panne ? 0 : b, lu_le: panne ? vues[cle] || '' : jour, lien: l.agenda || l.site || '',
    });
  }
  // Programme de fête recopié à la main pour une commune dont l'agenda n'est pas lu
  const aLaMain = new Map();
  for (const g of programmes) if (!prises.has(g.insee)) aLaMain.set(g.insee, [...(aLaMain.get(g.insee) || []), g]);
  for (const [insee, gs] of aLaMain) {
    prises.add(insee);
    ville(insee, gs[0].nom || infos.get(insee)?.nom || insee, { etat: 'pas lue', raison: 'agenda pas lu, programme des fêtes ajouté à la main', sorties: gs.filter(g => g.seances.some(([j]) => j >= jour)).length, lu_le: '', lien: gs[0].u });
  }
  for (const c of communes) {
    if ((c.population || 0) < SEUIL || prises.has(c.code)) continue;
    const n = nonLues[c.code] || {};
    ville(c.code, c.nom, { etat: 'pas lue', raison: n.raison || 'site de la mairie pas encore examiné', sorties: 0, lu_le: '', lien: n.lien || '' });
  }
  return { maj, villes: villes.sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.dep.localeCompare(b.dep)) };
}

export function raisonPanne(b) {
  const e = String(b || '');
  if (/certificat|certificate|CERT/i.test(e)) return 'certificat du site expiré';
  if (/abort|timeout|délai/i.test(e)) return 'le site ne répond pas à temps';
  const code = (e.match(/\b([45]\d\d)\b/) || [])[1];
  if (code === '404' || code === '410') return "la page de l'agenda a changé d'adresse";
  if (code === '403' || code === '418' || code === '429') return 'le site refuse les robots';
  if (code) return 'le site est en panne';
  return b === undefined ? 'pas lue à ce passage' : 'le site ne répond pas';
}

// Appelé par le robot des mairies à la fin d'un passage complet. Une panne ici ne doit jamais empêcher la publication des sorties.
export async function ecrireVilles(sortie, { liste, bilan, vues, programmes, maj = new Date().toISOString() }) {
  const r = await fetch('https://geo.api.gouv.fr/communes?fields=nom,code,codeDepartement,codeEpci,population', { signal: AbortSignal.timeout(40000) });
  if (!r.ok) throw new Error(`annuaire des communes ${r.status}`);
  const f = listeVilles({ liste, bilan, vues, programmes, communes: await r.json(), nonLues: lire('./villes-non-lues.json'), maj });
  fs.mkdirSync(new URL('.', new URL(sortie, `file://${process.cwd()}/`)), { recursive: true });
  fs.writeFileSync(sortie, JSON.stringify(f) + '\n');
  return f;
}
