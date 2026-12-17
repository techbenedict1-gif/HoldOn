/* Paid threat-intelligence adapters + a cost governor. The governor is what keeps your bill small:
   it never pays for an answer it already has, never pays when the local engine is already sure, stops at a monthly cap,
   and opens a circuit breaker when a vendor keeps failing. Only Web Risk endpoint and price were verified against vendor docs.
   Check every other adapter against its vendor's documentation and licence before production. */
const b64url = s => Buffer.from(s).toString('base64url');
const num = (v, d) => (v === undefined || v === '' || isNaN(+v) ? d : +v);

function adapters(env) {
  return [
    { id: 'webrisk', kinds: ['url'], cost: num(env.WEBRISK_COST, 0.0005), budget: num(env.WEBRISK_BUDGET, 100), enabled: !!env.WEBRISK_KEY,
      async call(url, f) { const q = ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE'].map(t => 'threatTypes=' + t).join('&'); const r = await f('https://webrisk.googleapis.com/v1/uris:search?' + q + '&uri=' + encodeURIComponent(url) + '&key=' + env.WEBRISK_KEY); if (!r.ok) throw new Error('webrisk ' + r.status); const j = await r.json(); return j.threat ? { verdict: 'malicious', detail: j.threat.threatTypes } : { verdict: 'clean' }; } },
    { id: 'virustotal', kinds: ['url'], cost: num(env.VIRUSTOTAL_COST, 0.002), budget: num(env.VIRUSTOTAL_BUDGET, 100), enabled: !!env.VIRUSTOTAL_KEY,
      async call(url, f) { const r = await f('https://www.virustotal.com/api/v3/urls/' + b64url(url), { headers: { 'x-apikey': env.VIRUSTOTAL_KEY } }); if (r.status === 404) return { verdict: 'unknown' }; if (!r.ok) throw new Error('vt ' + r.status); const s = ((await r.json()).data.attributes || {}).last_analysis_stats || {}; return (s.malicious || 0) >= 3 ? { verdict: 'malicious', detail: s } : (s.malicious || 0) + (s.suspicious || 0) > 0 ? { verdict: 'suspicious', detail: s } : { verdict: 'clean' }; } },
    { id: 'ipqs', kinds: ['url', 'phone'], cost: num(env.IPQS_COST, 0.003), budget: num(env.IPQS_BUDGET, 100), enabled: !!env.IPQS_KEY,
      async call(x, f, kind) { const r = await f('https://ipqualityscore.com/api/json/' + (kind === 'phone' ? 'phone' : 'url') + '/' + env.IPQS_KEY + '/' + encodeURIComponent(x)); if (!r.ok) throw new Error('ipqs ' + r.status); const j = await r.json(); const risk = j.risk_score !== undefined ? j.risk_score : j.fraud_score || 0; return j.phishing || j.malware || risk >= 85 ? { verdict: 'malicious', detail: { risk } } : risk >= 60 || j.suspicious ? { verdict: 'suspicious', detail: { risk } } : { verdict: 'clean' }; } },
    { id: 'twilio', kinds: ['phone'], cost: num(env.TWILIO_COST, 0.008), budget: num(env.TWILIO_BUDGET, 100), enabled: !!(env.TWILIO_SID && env.TWILIO_TOKEN),
      async call(n, f) { const r = await f('https://lookups.twilio.com/v2/PhoneNumbers/' + encodeURIComponent(n) + '?Fields=line_type_intelligence', { headers: { authorization: 'Basic ' + Buffer.from(env.TWILIO_SID + ':' + env.TWILIO_TOKEN).toString('base64') } }); if (!r.ok) throw new Error('twilio ' + r.status); const t = ((await r.json()).line_type_intelligence || {}).type; return t === 'nonFixedVoip' || t === 'voip' ? { verdict: 'suspicious', detail: { line: t } } : { verdict: 'clean', detail: { line: t } }; } }
  ];
}

class Governor {
  constructor(store, env, fetchImpl, now = () => Date.now()) { this.s = store; this.env = env; this.f = fetchImpl || globalThis.fetch; this.now = now; this.list = adapters(env); this.inflight = new Map(); this.fail = {}; }
  active(kind) { return this.list.filter(p => p.enabled && p.kinds.includes(kind)).sort((a, b) => a.cost - b.cost); }
  month() { return new Date(this.now()).toISOString().slice(0, 7); }
  spent(id) { return ((this.s.db.spend[this.month()] || {})[id]) || 0; }
  addSpend(id, c) { const m = (this.s.db.spend[this.month()] = this.s.db.spend[this.month()] || {}); m[id] = (m[id] || 0) + c; this.s.touch(); }
  circuitOpen(id) { const f = this.fail[id]; return !!f && f.n >= 5 && this.now() - f.t < 60000; }
  /** kind: 'url' | 'phone'. local = {score}. Returns {verdict, score, sources, cost, cached, reason}. */
  async assess(kind, value, local = { score: 0 }) {
    const key = kind + ':' + value.toLowerCase(); const hit = this.s.db.cache[key];
    if (hit && hit.exp > this.now()) return { ...hit.v, cached: true, cost: 0 };
    if (local.score >= 85) return { verdict: 'malicious', score: local.score, sources: ['local'], cost: 0, reason: 'local engine already certain' };
    const ps = this.active(kind); if (!ps.length) return { verdict: 'unknown', score: local.score, sources: ['local'], cost: 0, reason: 'no paid providers configured' };
    if (this.inflight.has(key)) return this.inflight.get(key);
    const p = this._run(kind, value, local, ps, key).finally(() => this.inflight.delete(key)); this.inflight.set(key, p); return p;
  }
  async _run(kind, value, local, ps, key) {
    let cost = 0, verdict = 'unknown', sources = ['local'], clean = 0, reason = '';
    for (const p of ps) {
      if (this.spent(p.id) + p.cost > p.budget) { reason = p.id + ' monthly budget reached'; continue; }
      if (this.circuitOpen(p.id)) { reason = p.id + ' temporarily disabled'; continue; }
      try {
        const r = await p.call(value, this.f, kind); cost += p.cost; this.addSpend(p.id, p.cost); sources.push(p.id); this.fail[p.id] = null;
        if (r.verdict === 'malicious') { verdict = 'malicious'; break; }
        if (r.verdict === 'suspicious') verdict = verdict === 'malicious' ? verdict : 'suspicious';
        if (r.verdict === 'clean') { clean++; if (verdict === 'unknown') verdict = 'clean'; if (local.score < 40) break; }
      } catch (e) { const f = this.fail[p.id] || { n: 0, t: 0 }; f.n++; f.t = this.now(); this.fail[p.id] = f; }
    }
    const score = verdict === 'malicious' ? Math.max(local.score, 95) : verdict === 'suspicious' ? Math.max(local.score, 65) : verdict === 'clean' ? Math.min(local.score, 20) : local.score;
    const v = { verdict, score, sources, reason }; const ttl = verdict === 'malicious' ? 864e5 : verdict === 'clean' ? 216e5 : 36e5;
    this.s.db.cache[key] = { v, exp: this.now() + ttl }; this.s.touch(); this.trimCache();
    return { ...v, cost, cached: false };
  }
  trimCache() { const ks = Object.keys(this.s.db.cache); if (ks.length > 50000) { const now = this.now(); ks.forEach(k => { if (this.s.db.cache[k].exp < now) delete this.s.db.cache[k]; }); } }
  status() { const m = this.month(); return this.list.map(p => ({ id: p.id, enabled: p.enabled, spent: +(this.spent(p.id)).toFixed(4), budget: p.budget, unitCost: p.cost, kinds: p.kinds, circuitOpen: this.circuitOpen(p.id) })); }
}
module.exports = { Governor, adapters };
