// Diagnostic : enregistrements DNS du domaine (MX, SPF, DMARC, Brevo, Zimbra). Ne publie rien.
import { promises as dns } from 'node:dns';
const D = 'iriscope-app.fr';
const tests = [['MX', () => dns.resolveMx(D)], ['TXT', () => dns.resolveTxt(D)], ['DMARC', () => dns.resolveTxt('_dmarc.' + D)], ['BIMI', () => dns.resolveTxt('default._bimi.' + D)], ['A', () => dns.resolve4(D)],
  ['BREVO1', () => dns.resolveCname('brevo1._domainkey.' + D)], ['BREVO2', () => dns.resolveCname('brevo2._domainkey.' + D)], ['AUTODISCOVER', () => dns.resolveCname('autodiscover.' + D)],
  ['DKIM-OVH', () => dns.resolveTxt('ovhzimbra._domainkey.' + D)], ['SRV', () => dns.resolveSrv('_autodiscover._tcp.' + D)]];
for (const [n, f] of tests) {
  try { console.log(n, JSON.stringify(await f())); } catch (e) { console.log(n, 'erreur', e.code); }
}
