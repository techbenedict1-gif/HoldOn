'use strict';
/* HoldOn Threat Network = a governed front door to the EXISTING Emerging/DueProcess intelligence (reporter credibility weights, independent-reporter and bucket requirements, protected/official
   domains, TTL + revalidation, appeals/delisting). It adds: file-hash indicators, provenance records, strict input rules (indicator values only - never message text, names or files), and
   conservative wording. A single report never publishes anything; several independent, established reporters are required. Published = "indicator associated with reported scams", never an accusation. */
const crypto = require('crypto'), brand = require('../deeplink/brand');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const KINDS = ['domain', 'file_sha256', 'phone'];
const officialHosts = new Set(Object.values(brand.BRANDS).flat());
function normalise(kind, value) {
  const v = String(value || '').trim(); if (kind === 'domain') { try { const h = new URL(/^[a-z]+:\/\//i.test(v) ? v : 'https://' + v).hostname.toLowerCase().replace(/^www\./, ''); return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(h) && !/^\d+(\.\d+){3}$/.test(h) ? h : null; } catch (e) { return null; } }
  if (kind === 'file_sha256') return /^[a-f0-9]{64}$/i.test(v) ? v.toLowerCase() : null; if (kind === 'phone') { const d = v.replace(/\D/g, ''); return d.length >= 8 && d.length <= 15 ? d : null; } return null;
}
const isOfficial = h => [...officialHosts].some(o => h === o || h.endsWith('.' + o));
class ThreatNet {
  constructor(svc, { now = Date.now, perTenantDaily = 40 } = {}) { this.svc = svc; this.now = now; this.cap = perTenantDaily; this.counts = new Map(); }
  _prov() { const D = this.svc.s.db; return (D.provenance = D.provenance || []); }
  submit(tenant, { kind, value, source = 'user_report', evidence_kind = 'user_observation' }) {
    if (!KINDS.includes(kind)) return { ok: false, error: 'kind_must_be_domain_file_sha256_or_phone' }; const v = normalise(kind, value); if (!v) return { ok: false, error: 'invalid_value' };
    if (kind === 'domain' && isOfficial(v)) return { ok: false, error: 'official_or_protected_domain_cannot_be_reported' };
    const day = Math.floor(this.now() / 864e5) + ':' + tenant, n = (this.counts.get(day) || 0) + 1; if (n > this.cap) return { ok: false, error: 'daily_report_limit_reached' }; this.counts.set(day, n);
    const reporter = 'tn_' + sha('reporter|' + tenant).slice(0, 16), em = this.svc.em, w = em.weight(reporter);
    if (kind === 'file_sha256') em.indicator('file_sha256', v, 'scam', reporter, w, null, [['file_sha256', v]]); else em.ingest({ text: '', urls: kind === 'domain' ? [v] : [], numbers: kind === 'phone' ? [v] : [], label: 'scam', reporter });
    const P = this._prov(); P.push({ t: this.now(), h: sha(kind + ':' + v).slice(0, 16), kind, source, evidence_kind, reporter_hash: reporter.slice(3, 11) }); if (P.length > 5000) P.splice(0, P.length - 5000); this.svc.s.touch();
    return { ok: true, accepted: true, note: 'Recorded as one report. Nothing is published to other users until several independent, established reporters agree and it passes safety checks.' };
  }
  lookup(kind, value) {
    const v = normalise(kind, value); if (!v || !KINDS.includes(kind)) return { ok: false, error: 'invalid_query' }; const r = this.svc.em.lookup(kind, v); const feed = this.svc.s.db.feed.items[v]; const pub = !!(feed && feed.exp > this.now());
    if (!r) return { ok: true, known: false, note: 'Not in HoldOn threat intelligence. That does not mean it is safe.' };
    return { ok: true, known: true, published: pub, confidence: pub && r.s >= 85 && r.n >= 5 ? 'high' : pub ? 'medium' : 'low', independent_reporters: r.n, last_reported: new Date(r.t).toISOString().slice(0, 10), expires: pub ? new Date(feed.exp).toISOString().slice(0, 10) : null, wording: pub ? 'This ' + kind.replace('_', ' ') + ' is an indicator associated with reported scams. It is a warning sign, not proof about any person.' : 'Reported by a small number of users; not enough independent reports to publish.', appeal: pub ? 'The owner of a listed domain can dispute it via /v1/appeal.' : undefined };
  }
  provenance(limit = 50) { return this._prov().slice(-limit); }
}
module.exports = { ThreatNet, normalise };
