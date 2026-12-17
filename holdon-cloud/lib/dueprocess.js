/* Due process. A scam-reputation system can hurt innocent people: numbers get recycled or spoofed, domains get compromised, rivals can lie.
   So every listing expires, can be appealed, never rests on one signal, never covers protected services, and every decision leaves an audit trail. */
const crypto = require('crypto');
const sha = s => crypto.createHash('sha256').update(s).digest('hex'), rid = n => crypto.randomBytes(n).toString('base64url');
const EMERGENCY = new Set(['112', '911', '999', '199', '122', '000', '100', '101', '102', '108', '110', '119', '1930', '159', '7726', '2442', '622', '333', '8888', '911']);
const BIG = new Set(['google.com', 'youtube.com', 'facebook.com', 'whatsapp.com', 'instagram.com', 'apple.com', 'microsoft.com', 'amazon.com', 'paypal.com', 'wikipedia.org', 'github.com', 'x.com', 'twitter.com', 'linkedin.com', 'bit.ly', 'wa.me', 't.me', 'telegram.org', 'zoom.us', 'cloudflare.com', 'who.int', 'un.org', 'redcross.org', 'unicef.org']);
const TTL = { domain: 60 * 864e5, phone: 14 * 864e5 };
class DueProcess {
  constructor(store, { now, fetchImpl } = {}) { this.s = store; this.now = now || (() => Date.now()); this.f = fetchImpl || globalThis.fetch; }
  isProtected(kind, value) {
    value = String(value).toLowerCase();
    if (kind === 'phone') { const d = value.replace(/\D/g, ''); if (EMERGENCY.has(d) || d.length <= 4) return { protected: true, why: 'emergency or short service number' }; return { protected: false }; }
    if (/(^|\.)(gov|mil|edu)(\.[a-z]{2})?$/.test(value) || /(^|\.)gov\.[a-z]{2}$/.test(value)) return { protected: true, why: 'government or education domain' };
    const reg = value.split('.').slice(-2).join('.'); if (BIG.has(value) || BIG.has(reg)) return { protected: true, why: 'major public service' };
    return { protected: false };
  }
  audit(type, data = {}) { const A = (this.s.db.audit = this.s.db.audit || []); A.push({ t: this.now(), type, ...data }); if (A.length > 20000) A.splice(0, A.length - 20000); this.s.touch(); }
  ttl(kind) { return TTL[kind] || TTL.domain; }
  /** Removes expired listings. A listing survives only while fresh reports keep arriving. */
  expire() { const F = this.s.db.feed; let n = 0; for (const [v, x] of Object.entries(F.items)) if (x.exp && x.exp < this.now()) { delete F.items[v]; F.version++; F.removed.push({ v, ver: F.version }); n++; } if (n) { this.audit('expire', { n }); this.s.touch(); } return n; }
  indicator(kind, value) { return this.s.db.indicators[sha(kind + ':' + String(value).toLowerCase())]; }
  // ---- appeals ----
  createAppeal({ kind, value, contact, reason, tenantId }) {
    if (!/^(domain|phone)$/.test(kind) || !value) return null; const id = 'a_' + rid(6), v = kind === 'phone' ? String(value).replace(/\D/g, '') : String(value).toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
    const a = { id, kind, value: v, contact: String(contact || '').slice(0, 200), reason: String(reason || '').slice(0, 1000), tenantId, status: 'open', token: 'holdon-verify=' + rid(10), created: this.now(), updated: this.now() };
    (this.s.db.appeals = this.s.db.appeals || {})[id] = a; this.audit('appeal-open', { id, kind }); this.s.touch(); return a;
  }
  async txt(name) { try { const r = await this.f('https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(name) + '&type=TXT', { headers: { accept: 'application/dns-json' } }); const j = await r.json(); return (j.Answer || []).map(x => String(x.data || '')); } catch (e) { return []; } }
  /** Proves control of a domain with a DNS TXT record. Control proves identity, not innocence, so it only HOLDS the listing if independent checks also look benign. */
  async verifyDomain(id, riskCheck) {
    const a = (this.s.db.appeals || {})[id]; if (!a || a.kind !== 'domain') return null; const reg = a.value.split('.').slice(-2).join('.'); const names = [a.value, '_holdon.' + a.value, reg, '_holdon.' + reg];
    let ok = false; for (const n of names) { if ((await this.txt(n)).some(t => t.includes(a.token))) { ok = true; break; } } if (!ok) return { ...a, verified: false };
    a.verified = true; a.updated = this.now(); const risk = riskCheck ? await riskCheck(a.value) : { score: 100 };
    if (risk.score < 40) { const i = this.indicator('domain', a.value); if (i) i.hold = true; const F = this.s.db.feed; if (F.items[a.value]) { delete F.items[a.value]; F.version++; F.removed.push({ v: a.value, ver: F.version }); } a.status = 'held'; this.audit('appeal-hold', { id, value: a.value }); }
    else { a.status = 'needs-review'; this.audit('appeal-needs-review', { id, value: a.value, risk: risk.score }); } this.s.touch(); return a;
  }
  resolve(id, outcome, note = '') {
    const a = (this.s.db.appeals || {})[id]; if (!a) return null; const i = this.indicator(a.kind, a.value);
    if (outcome === 'remove') { if (i) { i.safe += 10; i.hold = true; i.cleared = this.now(); } const F = this.s.db.feed; if (F.items[a.value]) { delete F.items[a.value]; F.version++; F.removed.push({ v: a.value, ver: F.version }); } a.status = 'resolved-removed'; }
    else { if (i) i.hold = false; a.status = 'resolved-kept'; }
    a.note = String(note).slice(0, 500); a.resolved = this.now(); a.updated = this.now(); this.audit('appeal-resolve', { id, outcome }); this.s.touch(); return a;
  }
  // ---- decisions (telecom) ----
  recordDecision(d) { const D = (this.s.db.decisions = this.s.db.decisions || {}); const id = 'd_' + rid(8); D[id] = { id, t: this.now(), ...d }; const ks = Object.keys(D); if (ks.length > 100000) delete D[ks[0]]; this.s.touch(); return id; }
  /** A reversed decision is evidence AGAINST the signals that caused it. The system learns from its own mistakes. */
  reverse(id, tenantId, reason = '') {
    const d = (this.s.db.decisions || {})[id]; if (!d || d.tenantId !== tenantId) return null; if (d.reversed) return d; d.reversed = { t: this.now(), reason: String(reason).slice(0, 300) };
    for (const k of d.indicatorKeys || []) { const i = this.s.db.indicators[k]; if (i) { i.safe += 3; this.s.db.feedHook && this.s.db.feedHook(i); } }
    if (d.campaign && this.s.db.clusters[d.campaign]) this.s.db.clusters[d.campaign].safe += 2; this.audit('decision-reversed', { id }); this.s.touch(); return d;
  }
  transparency() {
    const A = Object.values(this.s.db.appeals || {}), F = this.s.db.feed, D = Object.values(this.s.db.decisions || {}), res = A.filter(a => a.resolved);
    const hrs = res.map(a => (a.resolved - a.created) / 36e5).sort((x, y) => x - y);
    return { updated: this.now(), listings: { domains: Object.values(F.items).filter(x => x.kind === 'domain').length, numbers: Object.values(F.items).filter(x => x.kind === 'phone').length, expireAfterDays: { domain: TTL.domain / 864e5, phone: TTL.phone / 864e5 } },
      appeals: { total: A.length, open: A.filter(a => !a.resolved).length, listingsRemoved: A.filter(a => a.status === 'resolved-removed').length, listingsKept: A.filter(a => a.status === 'resolved-kept').length, medianHoursToResolve: hrs.length ? +hrs[Math.floor(hrs.length / 2)].toFixed(1) : null },
      decisions: { total: D.length, reversed: D.filter(d => d.reversed).length },
      safeguards: ['Listings expire unless refreshed by new reports', 'A number or link alone never triggers a block', 'Blocking needs two independent kinds of evidence', 'Government, emergency and major public services are never listed', 'Anyone can appeal; every decision has an audit record', 'Reversed decisions reduce the weight of the evidence that caused them'] };
  }
}
module.exports = { DueProcess, EMERGENCY, TTL };
