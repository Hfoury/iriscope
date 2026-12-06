// Diagnostic IRVE (6 déc 2026, Hervé : puissance, nombre de bornes, marque, type de prise, gabarit). Ne publie rien.
const URL_ = 'https://static.data.gouv.fr/resources/base-nationale-des-irve-data-gouv-infrastructures-de-recharge-pour-vehicules-electriques-donnees-statiques/eb76d20a-8501-400e-b336-d85724de5435/20261205-051621/consolidation-etalab-schema-irve-statique-v-2.3.1-20261205.csv';
const COM = [['Châteauneuf-du-Faou', '29'], ['Quimper', '29'], ['Albiès', '09'], ['Baden', '56'], ['Briançon', '05'], ['Châteaulin', '29'], ['La Ciotat', '13'], ['Rennes', '35'], ['Troyes', '10'], ['Cestas', '33'], ['Saint-Denis', '974'], ['Saint-Pierre', '974'], ['Saint-Paul', '974'], ['Paimpol', '22']];
const insee = {};
for (const [n, d] of COM) { try { const j = await (await fetch(`https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(n)}&codeDepartement=${d}&fields=code&boost=population&limit=1`)).json(); if (j[0]) insee[j[0].code] = n; } catch (e) { } }
console.log('INSEE', JSON.stringify(insee));
const txt = await (await fetch(URL_, { signal: AbortSignal.timeout(240000) })).text();
function* rows(s) { let f = [], c = '', q = false; for (let i = 0; i < s.length; i++) { const ch = s[i]; if (q) { if (ch === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"') q = true; else if (ch === ',') { f.push(c); c = ''; } else if (ch === '\n') { f.push(c); c = ''; yield f; f = []; } else if (ch !== '\r') c += ch; } if (c || f.length) { f.push(c); yield f; } }
let head = null; const all = []; const impl = {}, restr = {}; let n = 0, tesla = 0;
for (const r of rows(txt)) { if (!head) { head = r; continue; } if (r.length < 20) continue; const o = {}; head.forEach((h, i) => o[h] = r[i]); n++; impl[o.implantation_station] = (impl[o.implantation_station] || 0) + 1; restr[o.restriction_gabarit] = (restr[o.restriction_gabarit] || 0) + 1; if (insee[o.code_insee_commune]) all.push(o); }
console.log('Points de charge total :', n); console.log('implantation_station :', JSON.stringify(impl)); console.log('restriction_gabarit (valeurs, 12 premières) :', JSON.stringify(Object.entries(restr).sort((a, b) => b[1] - a[1]).slice(0, 12)));
for (const code in insee) {
  const L = all.filter(o => o.code_insee_commune === code); const st = new Set(L.map(o => o.id_station_itinerance));
  console.log(`\n## ${insee[code]} (${code}) : ${st.size} stations, ${L.length} points de charge`);
  const by = {}; for (const o of L) (by[o.id_station_itinerance] ||= []).push(o);
  Object.values(by).slice(0, 8).forEach(g => { const o = g[0]; const prises = ['prise_type_ef', 'prise_type_2', 'prise_type_combo_ccs', 'prise_type_chademo', 'prise_type_autre'].filter(k => g.some(x => x[k] === 'true')).map(k => k.replace('prise_type_', '')).join('+');
    console.log(`  ${o.nom_station} | ${o.implantation_station} | ${o.nom_enseigne || o.nom_operateur} | ${g.length} pdc (nbre_pdc=${o.nbre_pdc}) | max ${Math.max(...g.map(x => +x.puissance_nominale || 0))} kW | prises ${prises} | gabarit ${o.restriction_gabarit} | gratuit ${o.gratuit} | ${o.adresse_station}`); });
}
