const crypto = require('crypto');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const rid = (n = 12) => crypto.randomBytes(n).toString('base64url');
class Auth {
  constructor(store, env = {}) { this.s = store; this.env = env; this.buckets = new Map(); this.regs = new Map(); }
  tenant(id) { return this.s.db.tenants[id]; }
  createTenant({ name, type = 'consumer', plan = 'free', seats = 1, contact }) { const id = 't_' + rid(6); this.s.db.tenants[id] = { id, name, type, plan, seats, contact, created: Date.now() }; this.s.touch(); return this.s.db.tenants[id]; }
  createKey(tenantId, scope = 'api') { const raw = 'hk_' + (this.s.db.tenants[tenantId].type === 'consumer' ? 'dev_' : 'live_') + rid(24); this.s.db.keys[sha(raw)] = { tenant: tenantId, scope, created: Date.now() }; this.s.touch(); return raw; }
  revoke(raw) { const k = this.s.db.keys[sha(raw)]; if (k) { k.revoked = true; this.s.touch(); } }
  isAdmin(req) { const a = this.env.ADMIN_KEY; if (!a) return false; const k = (req.headers['x-admin-key'] || '').toString(); try { return k.length === a.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(a)); } catch (e) { return false; } }
  /** Returns { tenant, key } or null. */
  authenticate(req) {
    const h = req.headers; const raw = (h['x-api-key'] || (h.authorization || '').replace(/^Bearer\s+/i, '') || '').toString(); if (!raw) return null;
    const k = this.s.db.keys[sha(raw)]; if (!k || k.revoked) return null; const tenant = this.s.db.tenants[k.tenant]; if (!tenant) return null; return { tenant, key: sha(raw), scope: k.scope };
  }
  /** Token bucket per key. */
  rateOk(keyId, rps) { if (this.env.RATE_DISABLE) return true; const now = Date.now(); let b = this.buckets.get(keyId); if (!b) { b = { t: rps, last: now }; this.buckets.set(keyId, b); } b.t = Math.min(rps, b.t + (now - b.last) / 1000 * rps); b.last = now; if (b.t < 1) return false; b.t -= 1; return true; }
  /** Anonymous device sign-up for the free tier, with a per-IP daily cap so keys cannot be farmed. */
  register(ip) {
    const day = new Date().toISOString().slice(0, 10), k = ip + day; const n = (this.regs.get(k) || 0) + 1; this.regs.set(k, n); if (n > 30) return null;
    const t = this.createTenant({ name: 'device', type: 'consumer', plan: 'free' }); t.ipHash = sha(String(ip).split('.').slice(0, 3).join('.')).slice(0, 12); return { tenant: t, key: this.createKey(t.id) };
  }
}
module.exports = { Auth, sha, rid };
