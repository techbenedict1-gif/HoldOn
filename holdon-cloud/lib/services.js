/* Orchestrates everything behind the API. All checks are free: the local engine first, then HoldOn's own checks (DNS, registration age,
   page structure). No paid third-party services are used. */
const E = require('./engine/engine.js'), D = require('./engine/detect.js'), MODEL = require('./engine/model.json');
const { Executor } = require('./executor'), { buildTakedown } = require('./takedown'), crypto = require('crypto'), { DueProcess } = require('./dueprocess'), { Store } = require('./store'), { Auth } = require('./auth'), { Emerging, sha, hostOf } = require('./emerging'), intel = require('./intel');
const redact = t => String(t || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<email>').replace(/\d{6,}/g, m => '#'.repeat(m.length)).slice(0, 800);
const POLICY = { strict: { block: 55, quarantine: 35 }, balanced: { block: 70, quarantine: 45 }, permissive: { block: 85, quarantine: 65 } };
class Services {
  constructor({ store, env = {}, fetchImpl, now, lookup } = {}) {
    this.env = env; this.s = store || new Store(null); this.f = fetchImpl || globalThis.fetch; this.lookup = lookup;
    this.auth = new Auth(this.s, env); this.em = new Emerging(this.s, { now }); this.dp = new DueProcess(this.s, { now, fetchImpl: this.f }); this.em.dp = this.dp; this.exec = new Executor(this.s, { dp: this.dp, now, adapters: this.adapters() });
  }
  repBoost(r, reasons) {
    let score = r.score;
    for (const l of r.links) { const rep = this.em.lookup('domain', l.host); if (rep && rep.s >= 70 && rep.n >= 3) { score = Math.max(score, 90); reasons.push('Reported as a scam by ' + rep.n + ' independent people: ' + l.host); } else if (rep && rep.s >= 58 && rep.n >= 2) { score = Math.max(score, 70); reasons.push('Reported by ' + rep.n + ' people: ' + l.host); } }
    for (const p of r.phones) { const rep = this.em.lookup('phone', p.digits); if (rep && rep.s >= 70 && rep.n >= 3) { score = Math.max(score, 90); reasons.push('This number has been reported by ' + rep.n + ' people'); } }
    return score;
  }
  async deepUrl(url, local) {
    const notes = []; let score = local; const host = hostOf(url); if (!host) return { score, notes };
    const di = await intel.domainIntel(host, { fetchImpl: this.f }); di.reasons.forEach(x => notes.push(x)); score = Math.max(score, Math.round(local + di.score * (1 - local / 100) * 0.6));
    if (di.live !== false && score >= 8 && score < 85) { try { const pg = await intel.fetchPage(url, { fetchImpl: this.f, lookup: this.lookup }); const a = intel.analyzeHtml(pg.html, pg.url); a.reasons.forEach(x => notes.push(x)); score = Math.max(score, Math.round(local + a.score * (1 - local / 100))); } catch (e) { /* page unreachable or blocked by the safety guard */ } }
    return { score: Math.min(99, score), notes, verdict: score >= 70 ? 'suspicious' : 'checked' };
  }
  /** Main consumer endpoint. */
  async scan(tenant, body, reporterId) {
    const out = { reasons: [], deep: null }; let r = null, score = 0;
    if (body.text) {
      r = D.assess(String(body.text).slice(0, 4000), MODEL); score = r.score; out.family = r.alarm ? (r.family && r.family.n) : null; out.verify = r.alarm && r.family ? r.family.verify : null; out.stage = r.stage; out.state = r.state; out.alarm = r.alarm;
      r.hits.slice(0, 5).forEach(h => out.reasons.push(h.r.why)); score = this.repBoost(r, out.reasons);
      try { const U = require('./orchestrator'); const u = U.assessUnified(String(body.text).slice(0, 4000), { history: Array.isArray(body.history) ? body.history.slice(-20) : undefined }); out.unified = { outcome: u.outcome, outcomeText: u.outcomeText, recommendedAction: u.recommendedAction, evidence: u.evidence, messageTypes: u.reasoning && u.reasoning.messageTypes, hypotheses: u.reasoning && u.reasoning.hypotheses.map(h => ({ id: h.id, label: h.label, plausibility: h.plausibility, verify: h.verify })), uncertainty: u.reasoning && u.reasoning.metacognition.reasonsToDoubt, modules: u.modules, shadow: u.shadow }; if (body.debug === true) out.unified.debug = { ledger: u.reasoning && u.reasoning.ledger, metacognition: u.reasoning && u.reasoning.metacognition }; if (U.config.enforceContext) out.alarm = u.alarm; } catch (e) { out.unified = { error: 'unified analysis unavailable', detail: String(e && e.message).slice(0, 80) }; }
      const camp = this.em.match(body.text); if (camp && camp.status !== 'watch') { score = Math.max(score, camp.status === 'confirmed' ? 92 : 80); out.reasons.unshift('Matches an active scam campaign seen by other people'); out.campaign = camp.id; }
      out.tactics = { asks: r.tactics.asks.map(a => a.t), levers: r.tactics.levers.map(l => l.t) };
      out.novel = !!(r.ml && r.ml.scam > 0.5 && r.ml.topP < 0.5) || (!r.family && r.tactics.asks.length > 0 && r.tactics.levers.length > 0);
      if (out.novel && body.share) { this.s.db.review.push({ t: Date.now(), x: redact(body.text), score, from: reporterId }); if (this.s.db.review.length > 5000) this.s.db.review.shift(); this.s.touch(); }
    }
    let target = body.url || (r && r.links.map(l => l.raw).find((u, i) => r.links[i].score >= 5 && r.links[i].score < 85));
    if (body.url) { const l = E.analyzeURL(body.url); score = Math.max(score, l.score); const rep = l.host && this.em.lookup('domain', l.host); if (rep && rep.s >= 70 && rep.n >= 3) { score = Math.max(score, 90); out.reasons.push('Reported as a scam by ' + rep.n + ' independent people'); } l.flags.slice(0, 4).forEach(f => out.reasons.push(f.text)); }
    if (body.phone) { const p = E.analyzePhone(body.phone, body.home || null, body.claim || ''); score = Math.max(score, p.score); p.flags.slice(0, 3).forEach(f => out.reasons.push(f.text)); const rep = this.em.lookup('phone', p.digits); if (rep && rep.s >= 70 && rep.n >= 3) { score = Math.max(score, 90); out.reasons.push('This number has been reported by ' + rep.n + ' people'); } }
    if (body.deep && target && score < 85) {
      const d = await this.deepUrl(target, score); score = Math.max(score, d.score); out.deep = { checked: target, verdict: d.verdict || 'checked', notes: d.notes }; out.reasons.push(...d.notes.slice(0, 3));
    }
    out.score = Math.min(99, Math.round(score)); const comm = out.reasons.some(x => /independent people|active scam campaign/.test(x)); if (comm) { out.alarm = true; out.state = out.score >= 70 ? 'scam' : 'warn'; } if (r && !r.strong && !comm && out.score > 64) out.score = 64; out.lvl = out.state === 'scam' ? 3 : out.state === 'warn' ? 2 : out.score >= 15 ? 1 : 0; if (!out.state) out.state = out.score >= 70 ? 'scam' : out.score >= 40 ? 'warn' : out.score >= 15 ? 'note' : 'clear'; return out;
  }
  /** Telecom: score a batch of SMS and decide an action. Message text is not stored. Blocking needs two independent kinds of evidence. */
  async smsBatch(tenant, messages, policyName = 'balanced', opts = {}) {
    const pol = POLICY[policyName] || POLICY.balanced, res = []; const verified = new Set(Object.keys((this.s.db.senders || {})[tenant.id] || {}));
    for (const m of messages) {
      const r = D.assess(String(m.text || '').slice(0, 2000), MODEL); const reasons = r.hits.slice(0, 3).map(h => h.r.t); const ev = new Set(r.evidence); let score = r.score; const keys = [];
      const comm = this.repBoost({ ...r, score: 0 }, reasons); if (comm >= 70) { ev.add('community'); score = Math.max(score, comm); }
      for (const l of r.links) keys.push(sha('domain:' + l.host)); for (const p of r.phones) keys.push(sha('phone:' + p.digits));
      const camp = this.em.match(m.text || ''); let cid = null; if (camp && camp.status !== 'watch') { ev.add('campaign'); cid = camp.id; score = Math.max(score, camp.status === 'confirmed' ? 95 : 85); reasons.unshift('Matches active campaign ' + camp.id); }
      const sender = String(m.sender || ''); const numeric = /^\+?\d{6,}$/.test(sender);
      if (r.family && r.family.n === 'Bank impersonation' && numeric && r.alarm) { score = Math.min(99, score + 12); reasons.push('Bank-style message from an ordinary phone number'); }
      const srep = numeric ? this.em.lookup('phone', sender.replace(/\D/g, '')) : null;
      if (srep && srep.s >= 70 && srep.n >= 3) { keys.push(sha('phone:' + sender.replace(/\D/g, ''))); reasons.push('Sender number appeared in scam reports (numbers can be spoofed, so this alone never blocks)'); if (r.score >= 40 || ev.size) { ev.add('sender'); score = Math.max(score, 92); } else score = Math.max(score, 60); }
      if (verified.has(sender.toLowerCase())) { score = Math.min(score, pol.quarantine - 1); reasons.unshift('Sender is registered and verified by the operator'); ev.delete('sender'); }
      if (!r.strong && !ev.has('community') && !ev.has('campaign') && score > 64) score = 64;
      score = Math.round(score); let action = score >= pol.block ? 'block' : score >= pol.quarantine ? 'quarantine' : 'allow';
      if (action === 'block' && ev.size < 2) { action = 'quarantine'; reasons.push('Held for review: blocking needs two independent kinds of evidence'); }
      const out = { id: m.id, score, action, family: r.alarm && r.family ? r.family.n : null, reasons, evidence: [...ev], novel: !!(r.ml && r.ml.scam > 0.5 && r.ml.topP < 0.5) };
      if (action !== 'allow') { out.decisionId = this.dp.recordDecision({ tenantId: tenant.id, action, score, evidence: [...ev], reasons, indicatorKeys: keys, campaign: cid, policy: policyName, modelVersion: MODEL.v, policyVersion: 'p2' }); }
      if (tenant.executorMode && tenant.executorMode !== 'off') { const sf = action === 'block' ? 'scam' : action === 'quarantine' ? 'warn' : r.state === 'verify' ? 'verify' : 'clear'; const doms = [...new Set(r.links.map(l => l.host))].filter(Boolean).map(v => ({ kind: 'domain', value: v })); const rec = await this.exec.run(tenant, { state: sf, evidence: [...ev], indicators: doms, campaign: camp ? { id: camp.id, status: camp.status } : null, score }); out.executor = rec.results.map(x => x.action + ':' + x.status); }
      res.push(out);
      if (opts.ingest && score >= pol.quarantine && ev.size >= 1) this.em.ingest({ text: m.text, urls: r.links.map(l => l.raw), numbers: sender && numeric ? [sender] : [], label: 'scam', reporter: this.telcoReporter(tenant, sender || String(m.id)), ml: r.ml, fam: r.family && r.family.n, bucket: 'telco:' + tenant.id + ':' + (sender || m.id) });
    }
    return res;
  }
  adapters() {
    const self = this; const noop = async () => {};
    return {
      notify_operator: async (t, e) => { if (!t.webhookUrl) return; const body = JSON.stringify({ type: 'holdon.detection', tenant: t.id, state: e.state, evidence: e.evidence, t: Date.now() }); await self.f(t.webhookUrl, { method: 'POST', headers: { 'content-type': 'application/json', 'x-holdon-signature': crypto.createHmac('sha256', t.webhookSecret || '').update(body).digest('hex') }, body }); },
      capture_evidence: async (t, e) => { const L = (self.s.db.evidence = self.s.db.evidence || []); L.push({ t: Date.now(), tenant: t.id, state: e.state, evidence: e.evidence, indicators: (e.indicators || []).map(i => sha(i.kind + ':' + i.value)), campaign: e.campaign && e.campaign.id }); if (L.length > 20000) L.shift(); },
      block_message: noop, quarantine_message: noop, warn_user: noop,
      escalate_human: async (t, e) => { self.s.db.review.push({ t: Date.now(), x: '[operator escalation]', score: e.score || 0, from: t.id }); }
    };
  }
  /** Runs an approved high-impact action. Publishing is direct, but still bound by protected-service rules and expiry. */
  async applyApproved(a) {
    const F = this.s.db.feed, now = this.dp.now();
    if (a.action === 'publish_indicator') for (const i of a.targets || []) { if (this.dp.isProtected(i.kind, i.value).protected) continue; const ind = this.dp.indicator(i.kind, i.value); if (ind && (ind.hold || ind.cleared)) continue; if (!F.items[i.value]) { F.version++; F.items[i.value] = { kind: i.kind, added: F.version, t: now, exp: now + this.dp.ttl(i.kind) }; this.dp.audit('publish-approved', { kind: i.kind }); } }
    if (a.action === 'prepare_takedown') for (const i of (a.targets || []).filter(x => x.kind === 'domain')) { const pack = await buildTakedown(i.value, { fetchImpl: this.f, evidence: { summary: 'Domain confirmed by HoldOn as part of an active scam campaign.', reports: a.event && a.event.reports } }); const id = 'td_' + crypto.randomBytes(5).toString('base64url'); (this.s.db.takedowns = this.s.db.takedowns || {})[id] = { id, domain: i.value, pack, status: 'draft', t: Date.now() }; this.dp.audit('takedown-draft', { id }); }
    this.s.touch();
  }
  telcoReporter(tenant, sender) { const id = 'telco:' + tenant.id + ':' + sender; this.em.reporter(id).fixed = 0.8; return id; }
  report(tenant, keyId, b) {
    const r = D.assess(String(b.text || ''), MODEL); const rep = this.em.reporter(keyId); if (tenant.type === 'telco' || tenant.type === 'business') rep.fixed = 0.8;
    const urls = [...(b.urls || []), ...r.links.map(l => l.raw)].slice(0, 6), numbers = [...(b.numbers || []), ...r.phones.map(p => p.digits)].slice(0, 6);
    return this.em.ingest({ text: redact(b.text), urls, numbers, label: b.label === 'safe' ? 'safe' : 'scam', reporter: keyId, ml: r.ml, fam: r.family && r.family.n || b.family || null, bucket: tenant.ipHash || 'unknown' });
  }
  calibration(tenantId, targetFpr = 0.001) {
    const fb = (this.s.db.feedback[tenantId] || []); const pos = fb.filter(x => x.label === 'scam'), neg = fb.filter(x => x.label === 'safe'); const rows = [];
    for (let t = 30; t <= 95; t += 5) { const tp = pos.filter(x => x.score >= t).length, fp = neg.filter(x => x.score >= t).length; rows.push({ threshold: t, recall: pos.length ? +(tp / pos.length).toFixed(3) : null, falsePositiveRate: neg.length ? +(fp / neg.length).toFixed(4) : null, precision: tp + fp ? +(tp / (tp + fp)).toFixed(3) : null }); }
    const rec = rows.filter(r => r.falsePositiveRate !== null && r.falsePositiveRate <= targetFpr)[0]; return { labelled: fb.length, scams: pos.length, legit: neg.length, table: rows, recommended: rec || null, note: 'A false-positive rate can only be estimated to within about 3 divided by the number of legitimate examples. Collect thousands before trusting 0.1%.' };
  }
}
Services.prototype.riskOfDomain = async function (domain) { try { const di = await intel.domainIntel(domain, { fetchImpl: this.f }); let sc = di.score; if (di.live !== false) { try { const pg = await intel.fetchPage('https://' + domain, { fetchImpl: this.f, lookup: this.lookup }); sc = Math.max(sc, intel.analyzeHtml(pg.html, pg.url).score); } catch (e) {} } return { score: sc }; } catch (e) { return { score: 100 }; } };
module.exports = { Services, POLICY, redact };
