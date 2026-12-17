// Outil manuel : photos libres de Wikimedia Commons (usage commercial permis) pour la banque d'images des sorties
// et le lot 2 des espèces (milieu naturel d'abord). Rangées dans candidats/ avec auteur et licence. Tri à la main : rien n'est publié dans l'appli.
import fs from 'fs';
const UA = { headers: { 'User-Agent': 'iriscope-photos/1.0 (tri manuel)' } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = 'candidats'; fs.mkdirSync(out + '/img', { recursive: true });
const BAD = /market|march[eé]|fishmonger|poissonn|[ée]tal|plate|assiette|cuisin|cooked|dish|food|recipe|sale|vente|dead|mort|catch|p[eê]che du jour|museum specimen|specimen|preserved|drawing|illustration|plate \d/i;
const seen = new Set(JSON.parse(fs.readFileSync(new URL('./photos-deja-vus.json', import.meta.url))));
async function api(q, n) {
  const u = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap')}&gsrnamespace=6&gsrlimit=${n}&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=960&format=json`;
  for (let k = 0; k < 5; k++) { try { const r = await fetch(u, UA); if (r.status === 429) { await sleep(30000); continue; } return await r.json(); } catch (e) { await sleep(5000); } }
  return null;
}
async function run(file, want, prefix, natural) {
  const Q = JSON.parse(fs.readFileSync(new URL('./' + file, import.meta.url))); const res = {};
  for (const [th, queries] of Object.entries(Q)) {
    res[th] = [];
    for (const q of queries) {
      if (res[th].length >= want) break;
      const j = await api(q, natural ? 15 : 40);
      const pages = Object.values((j && j.query && j.query.pages) || {}).sort((a, b) => a.index - b.index);
      let per = 0;
      for (const p of pages) {
        if (res[th].length >= want || per >= (natural ? 3 : 2) || seen.has(p.title)) continue;
        if (natural && BAD.test(p.title)) continue;
        const ii = p.imageinfo && p.imageinfo[0];
        if (!ii || ii.width < ii.height * (natural ? 1.0 : 1.25) || ii.width < 900) continue;
        const m = ii.extmetadata || {};
        const yr = +((String((m.DateTimeOriginal || {}).value || (m.DateTime || {}).value || '').match(/(19|20)\d\d/) || [0])[0]); if (!natural && yr && yr < 2005) continue; // 17 déc : sport surtout vieux noir et blanc au 1er passage
        const lic = (m.LicenseShortName || {}).value || '';
        if (!/^(CC BY(-SA)? [0-9.]+|CC0|Public domain)/i.test(lic)) continue;
        const desc = String((m.ImageDescription || {}).value || '').replace(/<[^>]+>/g, ' ');
        if (natural && BAD.test(desc)) continue;
        const artist = String((m.Artist || {}).value || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 70);
        const f = `${prefix}${th}-${String(res[th].length).padStart(2, '0')}.jpg`;
        let ok = false;
        for (let k = 0; k < 3 && !ok; k++) { try { const r = await fetch(ii.thumburl, UA); if (r.status === 429) { await sleep(15000); continue; } if (!r.ok) break; fs.writeFileSync(`${out}/img/${f}`, Buffer.from(await r.arrayBuffer())); ok = true; } catch (e) { await sleep(3000); } }
        if (!ok) continue;
        seen.add(p.title); per++;
        res[th].push({ f, title: p.title, lic, artist, link: ii.descriptionurl, q });
        await sleep(700);
      }
      await sleep(1500);
    }
    console.log(th, res[th].length);
  }
  return res;
}
// 17 déc 2026 23 h (Hervé : « tu refais un passage cette nuit ») : 3e passage sport (40 sports, requêtes en anglais, photos déjà vues écartées)
// et lot 4 : les 9 espèces toujours sans photo
const sorties = await run('photos-sorties-3.json', 80, 'sortie3-', false);
fs.writeFileSync(`${out}/sorties-3.json`, JSON.stringify(sorties, null, 1));
const lot4 = await run('photos-especes-lot4.json', 3, '', true);
fs.writeFileSync(`${out}/especes-lot4.json`, JSON.stringify(lot4, null, 1));
console.log('FIN');
