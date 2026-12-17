const Crypto = require('expo-crypto');

/** Optional community protection. Off by default. When on, the phone sends only a 5-character hash prefix to look up a link or number
    (so the server cannot tell which one), and only sends message text when the user taps a report button. */
const sha = s => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, s);
const base = c => String(c.base || '').replace(/\/$/, '');
const ready = c => !!(c && c.on && c.base && c.key);
async function api(c, path, opts = {}) {
  const r = await fetch(base(c) + path, { ...opts, headers: { 'content-type': 'application/json', 'x-api-key': c.key || '', ...(opts.headers || {}) } });
  if (!r.ok) throw new Error('http ' + r.status); return r.json();
}
async function register(c) { const r = await fetch(base(c) + '/v1/register', { method: 'POST' }); if (!r.ok) throw new Error('http ' + r.status); return (await r.json()).key; }
async function lookup(c, kind, value) {
  const h = await sha(kind + ':' + String(value).toLowerCase()); const j = await api(c, '/v1/rep/prefix/' + kind + '/' + h.slice(0, 5));
  return (j.entries || []).find(x => x.h === h) || null;
}
const reportScam = (c, b) => api(c, '/v1/report', { method: 'POST', body: JSON.stringify(b) });
const fetchFeed = (c, since) => api(c, '/v1/feed?since=' + (since || 0));
const strategies = c => api(c, '/v1/strategies');
const plans = c => api(c, '/v1/billing/plans');
/** Adds community evidence to a local result. A failure never breaks the local answer. */
async function enrich(c, r) {
  if (!ready(c)) return r; const out = [];
  for (const l of r.links.slice(0, 3)) { try { const e = await lookup(c, 'domain', l.host); if (e) out.push({ v: l.host, s: e.s, n: e.n }); } catch (e) {} }
  for (const p of r.phones.slice(0, 2)) { try { const e = await lookup(c, 'phone', p.digits); if (e) out.push({ v: '+' + p.digits, s: e.s, n: e.n }); } catch (e) {} }
  if (!out.length) return r; let score = r.score;
  out.forEach(o => { if (o.s >= 70 && o.n >= 3) score = Math.max(score, 90); else if (o.s >= 58 && o.n >= 2) score = Math.max(score, 70); });
  return { ...r, cloud: out, score, lvl: score >= 70 ? 3 : score >= 40 ? 2 : score >= 15 ? 1 : 0 };
}
/** Merges a feed update into the stored list. */
function mergeFeed(cur, upd) {
  const items = new Map((cur.items || []).map(i => [i.v, i])); (upd.items || []).forEach(i => items.set(i.v, i)); (upd.removed || []).forEach(v => items.delete(v));
  return { version: upd.version || cur.version || 0, items: [...items.values()].slice(-20000) };
}
const takedown = (c, domain, evidence) => api(c, '/v1/takedown', { method: 'POST', body: JSON.stringify({ domain, evidence }) });

module.exports.api = api;
module.exports.register = register;
module.exports.lookup = lookup;
module.exports.enrich = enrich;
module.exports.mergeFeed = mergeFeed;
module.exports.ready = ready;
module.exports.reportScam = reportScam;
module.exports.fetchFeed = fetchFeed;
module.exports.strategies = strategies;
module.exports.plans = plans;
module.exports.takedown = takedown;
module.exports.__esModule = true;
