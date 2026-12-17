/* Plans, quotas, metering, unit economics and payment webhooks. Prices are DEFAULTS to be validated with real customers. */
const crypto = require('crypto');
const PLANS = {
  free:     { type: 'consumer', priceMonthly: 0,    rps: 5,   quota: { deep: 100,    lookup: 20000,   report: 300,   scan: 100000 }, label: 'Free' },
  plus:     { type: 'consumer', priceMonthly: 1.99, rps: 15,  quota: { deep: 5000,   lookup: 200000,  report: 3000,  scan: 1e7 },    label: 'Plus' },
  business: { type: 'business', priceMonthly: 3.00, rps: 30,  quota: { deep: 10000,  lookup: 500000,  report: 5000,  scan: 1e7 },    label: 'Business (per seat)', perSeat: true },
  telco:    { type: 'telco',    priceMonthly: 0,    rps: 500, quota: { sms: 1e12, deep: 1e9, lookup: 1e9, report: 1e9, scan: 1e12 }, label: 'Telecom', usage: { sms: 0.0005 /* USD per scored message */ } },
  dev:      { type: 'developer', priceMonthly: 0,   rps: 20,  quota: { deep: 1000,   lookup: 50000,   report: 1000,  scan: 50000 },  label: 'Developer', usage: { deep: 0.004, scan: 0.0002 } }
};
const month = (t = Date.now()) => new Date(t).toISOString().slice(0, 7);
class Billing {
  constructor(store, env = {}) { this.s = store; this.env = env; }
  plan(t) { return PLANS[t.plan] || PLANS.free; }
  used(tid, unit, m = month()) { return ((this.s.db.usage[m] || {})[tid] || {})[unit] || 0; }
  /** Returns true if the tenant may use `qty` more of `unit` this month. */
  allowed(tenant, unit, qty = 1) { const q = this.plan(tenant).quota[unit]; if (q === undefined) return true; return this.used(tenant.id, unit) + qty <= q; }
  /** Records usage and what it cost us (COGS). Revenue for usage-priced plans is computed from plan prices. */
  meter(tenant, unit, qty = 1, cogs = 0) {
    const m = month(); const u = ((this.s.db.usage[m] = this.s.db.usage[m] || {})[tenant.id] = this.s.db.usage[m][tenant.id] || { cogs: 0 });
    u[unit] = (u[unit] || 0) + qty; u.cogs = (u.cogs || 0) + cogs; this.s.touch();
    this.s.log({ t: Date.now(), tenant: tenant.id, unit, qty, cogs });
  }
  /** Invoice for a tenant for a month: subscription plus metered usage. */
  invoice(tenant, m = month()) {
    const p = this.plan(tenant), u = (this.s.db.usage[m] || {})[tenant.id] || {}; const lines = [];
    const seats = tenant.seats || 1; if (p.priceMonthly) lines.push({ item: p.label + (p.perSeat ? ' x ' + seats + ' seats' : ''), amount: +(p.priceMonthly * (p.perSeat ? seats : 1)).toFixed(4) });
    for (const [unit, price] of Object.entries(p.usage || {})) if (u[unit]) lines.push({ item: unit + ' x ' + u[unit], amount: +(u[unit] * price).toFixed(4) });
    const revenue = +lines.reduce((a, l) => a + l.amount, 0).toFixed(4), cogs = +(u.cogs || 0).toFixed(4);
    return { tenant: tenant.id, month: m, lines, revenue, cogs, margin: +(revenue - cogs).toFixed(4), marginPct: revenue ? Math.round((revenue - cogs) / revenue * 100) : null };
  }
  overview(m = month()) {
    const rows = Object.values(this.s.db.tenants).map(t => this.invoice(t, m));
    const sum = k => +rows.reduce((a, r) => a + r[k], 0).toFixed(4);
    return { month: m, tenants: rows.length, revenue: sum('revenue'), cogs: sum('cogs'), margin: sum('margin'), top: rows.sort((a, b) => b.cogs - a.cogs).slice(0, 10) };
  }
  verifyPaystack(raw, sig) {
    const secret = this.env.PAYSTACK_SECRET; if (!secret || !sig) return false;
    const h = crypto.createHmac('sha512', secret).update(raw).digest('hex');
    try { return crypto.timingSafeEqual(Buffer.from(h), Buffer.from(String(sig))); } catch (e) { return false; }
  }
}
module.exports = { Billing, PLANS, month };
