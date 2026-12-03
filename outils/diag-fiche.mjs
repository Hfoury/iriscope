// Diagnostic : affiche le lieu (isLocatedAt) d'un événement DATAtourisme ; ne publie rien.
const KEY = process.env.DATATOURISME_KEY, ID = '3dd20cc7-f51e-3c51-8d0c-4ad686a5ff01';
const API = 'https://api.datatourisme.fr/v1/entertainmentAndEvent';
for (const u of [`${API}/${ID}`, `${API}?filters=uuid[eq]=${ID}`, `${API}?uuid=${ID}`]) {
  try { const r = await fetch(u, { headers: { 'X-API-Key': KEY, Accept: 'application/json' } });
    const t = await r.text(); console.log('URL', u.slice(45), r.status, t.length);
    if (r.ok) { const j = JSON.parse(t); const o = j.uuid ? j : (j.objects || j.data || j.results || j['hydra:member'] || [])[0];
      if (o) { console.log('LIEU', JSON.stringify(o.isLocatedAt).slice(0, 3000)); console.log('CONTACT', JSON.stringify(o.hasContact || o.hasBookingContact || '').slice(0, 800)); break; }
      else console.log('CLES', Object.keys(j).join(',')); } }
  catch (e) { console.log('erreur', e.message); }
}
