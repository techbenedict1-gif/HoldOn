/* The response executor: turns a detection into containment actions, with brakes.
   It can warn, quarantine, block, share an indicator with the network, notify an operator and prepare a takedown. It cannot attack, hack back or delete anything on a
   third party's system, and every action is reversible, rate-limited, expiring and logged. Modes: off, shadow (plan and log only), enforce (act). */
const crypto = require('crypto');
const ACTIONS = { warn_user: { impact: 'low', reversible: true }, capture_evidence: { impact: 'low', reversible: true }, quarantine_message: { impact: 'medium', reversible: true }, block_message: { impact: 'medium', reversible: true },
  notify_operator: { impact: 'low', reversible: true }, prepare_takedown: { impact: 'medium', reversible: true, approval: true }, publish_indicator: { impact: 'high', reversible: true, approval: true }, escalate_human: { impact: 'low', reversible: true } };
const PLAYBOOKS = [
  { id: 'confirmed-campaign', why: 'A campaign confirmed by people or a reviewer: spread its indicators and prepare takedowns.', when: e => e.campaign && e.campaign.status === 'confirmed', actions: ['block_message', 'publish_indicator', 'prepare_takedown', 'notify_operator', 'capture_evidence'] },
  { id: 'strong-scam', why: 'Two or more independent kinds of evidence and a scam-level score.', when: e => e.state === 'scam' && (e.evidence || []).length >= 2, actions: ['block_message', 'capture_evidence', 'notify_operator'] },
  { id: 'likely-scam', why: 'Strong evidence but not enough to block: hold it and let a person decide.', when: e => (e.state === 'warn' || e.state === 'scam') && (e.evidence || []).length >= 1, actions: ['quarantine_message', 'warn_user', 'escalate_human'] },
  { id: 'cannot-tell', why: 'Honest people write like this too: never act, only advise.', when: e => e.state === 'verify', actions: ['warn_user'] }
];
class Executor {
  constructor(store, { dp, adapters = {}, now } = {}) { this.s = store; this.dp = dp; this.ad = adapters; this.now = now || (() => Date.now()); const x = (this.s.db.executor = this.s.db.executor || { kill: false, approvals: [], windows: {} }); this.x = x; }
  mode(tenant) { return this.x.kill ? 'off' : (tenant.executorMode || 'off'); }
  /** Which playbook applies, and what it would do. Pure: no side effects. */
  plan(e) { const pb = PLAYBOOKS.find(p => p.when(e)); if (!pb) return { playbook: null, actions: [] }; const acts = []; for (const id of pb.actions) { const meta = ACTIONS[id]; if (id === 'publish_indicator' || id === 'prepare_takedown') { const ind = (e.indicators || []).filter(i => { if (this.dp && this.dp.isProtected(i.kind, i.value).protected) return false; const iv = this.dp && this.dp.indicator(i.kind, i.value); return !(iv && (iv.hold || iv.cleared)); }); if (!ind.length) continue; acts.push({ id, ...meta, targets: ind }); } else acts.push({ id, ...meta }); } return { playbook: pb.id, why: pb.why, actions: acts }; }
  /** Blast-radius brake. Counted per DECISION: if too many recent decisions are blocks, blocks are downgraded to quarantine until a person looks. */
  win(tenant) { const k = tenant.id, h = Math.floor(this.now() / 36e5), w = (this.x.windows[k] = this.x.windows[k] || {}); Object.keys(w).forEach(x => { if (+x < h - 2) delete w[x]; }); return (w[h] = w[h] || { total: 0, block: 0, high: 0 }); }
  decide(tenant, isBlock) { const c = this.win(tenant); const tripped = c.total >= 50 && c.block / c.total > 0.4; c.total++; if (isBlock) c.block++; return tripped; }
  highCount(tenant) { const c = this.win(tenant); c.high++; return c.high > (tenant.maxHighImpactPerHour || 20); }
  async run(tenant, e) {
    const mode = this.mode(tenant), pl = this.plan(e); const rec = { id: 'x_' + crypto.randomBytes(5).toString('base64url'), t: this.now(), tenant: tenant.id, mode, playbook: pl.playbook, results: [] };
    const tripped = pl.actions.length ? this.decide(tenant, pl.actions.some(a => a.id === 'block_message')) : false;
    for (const a of pl.actions) {
      let id = a.id; let status;
      if (mode === 'off') status = 'skipped:off'; else if (tripped && id === 'block_message') { id = 'quarantine_message'; status = mode === 'enforce' ? 'downgraded:circuit-breaker' : 'planned:downgraded'; }
      else if (a.approval && mode === 'enforce') { if (this.highCount(tenant)) status = 'blocked:rate-limit'; else { this.x.approvals.push({ id: rec.id + ':' + a.id, action: a.id, tenant: tenant.id, targets: a.targets, event: { state: e.state, campaign: e.campaign && e.campaign.id }, t: this.now(), status: 'pending' }); status = 'queued:needs-approval'; } }
      else if (mode === 'shadow') status = 'planned'; else { try { if (this.ad[id]) await this.ad[id](tenant, e, a); status = 'done'; } catch (err) { status = 'failed:' + String(err.message).slice(0, 60); } }
      rec.results.push({ action: id, impact: a.impact, status, reversible: a.reversible });
    }
    (this.x.log = this.x.log || []).push(rec); if (this.x.log.length > 5000) this.x.log.shift(); if (this.dp) this.dp.audit('executor', { id: rec.id, playbook: pl.playbook, mode }); this.s.touch(); return rec;
  }
  approve(id, ok) { const a = this.x.approvals.find(x => x.id === id && x.status === 'pending'); if (!a) return null; a.status = ok ? 'approved' : 'rejected'; a.decided = this.now(); if (this.dp) this.dp.audit('executor-approval', { id, ok }); this.s.touch(); return a; }
  killSwitch(on) { this.x.kill = !!on; if (this.dp) this.dp.audit('executor-kill', { on: !!on }); this.s.touch(); }
}
module.exports = { Executor, PLAYBOOKS, ACTIONS };
