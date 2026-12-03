// Diagnostic : enregistrements DNS du domaine (MX, SPF, DMARC). Ne publie rien.
import { promises as dns } from 'node:dns';
const D = 'iriscope-app.fr';
for (const [n, f] of [['MX', () => dns.resolveMx(D)], ['TXT', () => dns.resolveTxt(D)], ['DMARC', () => dns.resolveTxt('_dmarc.' + D)], ['A', () => dns.resolve4(D)]]) {
  try { console.log(n, JSON.stringify(await f())); } catch (e) { console.log(n, 'erreur', e.code); }
}
