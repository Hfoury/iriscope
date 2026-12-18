// 19 déc 2026 (faille trouvée le 18 au soir) : la phrase du responsable partait EN CLAIR sur le sujet ntfy public
// (lisible 12 h par n'importe qui). Désormais l'appli n'envoie qu'une signature HMAC-SHA256 de l'ordre, calculée avec la phrase ;
// le robot la vérifie avec la même phrase, rangée dans le secret GitHub ADMIN_PHRASE (jamais dans le dépôt, jamais affichée).
// Tant que le secret n'est pas posé, l'ancienne vérification (empreinte de la phrase en clair) reste en service ;
// dès qu'il est posé, une phrase envoyée en clair n'est plus jamais acceptée.
import crypto from 'node:crypto';
const KEY = String(process.env.ADMIN_PHRASE || '').trim();
const sha32 = s => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 32);
export const signatureOn = !!KEY;
// r : l'ordre reçu ; legacyHash : empreinte de l'ancienne phrase (outils/admin-photos.txt)
export function adminOk(r, legacyHash) {
  if (!r || typeof r !== 'object') return false;
  if (KEY) {
    if (typeof r.sig !== 'string' || !Number.isFinite(Number(r.t))) return false;
    if (Math.abs(Date.now() - Number(r.t)) > 3 * 24 * 3600 * 1000) return false; // un vieil ordre ne resservira pas
    const { sig, ...rest } = r;
    const want = crypto.createHmac('sha256', KEY).update(`iriscope-admin|${JSON.stringify(rest)}`).digest('hex');
    const a = Buffer.from(want), b = Buffer.from(String(sig));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return !!(legacyHash && r.a && sha32(r.a) === legacyHash);
}
