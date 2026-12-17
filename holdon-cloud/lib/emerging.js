/* Self-discovery of NEW scams. Reports are normalised into templates, clustered by similarity, and tracked for growth and independent reporters.
   Indicators (domains, numbers) that appear in credible clusters are published to every app and telecom customer, often hours before any public blocklist.
   A suspicion graph spreads risk from known-bad indicators to new ones that appear next to them. */
const crypto = require('crypto');
const E = require('./engine/engine.js'), { tactics } = require('./engine/tactics.js');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const fnv = (s, seed) => { let h = (2166136261 ^ seed) >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const URLRE = /https?:\/\/\S+|www\.\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|ng|top|xyz|click|link|info|site|online|icu|vip|buzz|co|io|me|ly|cc|cfd|sbs|live|shop|app|support|work)\b\S*/gi;
const template = t => String(t).toLowerCase().replace(URLRE, ' <url> ').replace(/\+?\d[\d\s().-]{7,}\d/g, ' <num> ').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, ' <email> ').replace(/\d+/g, '#').replace(/[^a-z#<>\u00C0-\u024F\s]/g, ' ').replace(/\s+/g, ' ').trim();
const pop = x => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24; };
function simhash(tok) { const v = new Array(64).fill(0); for (let i = 0; i < tok.length - 1; i++) { const g = tok[i] + ' ' + tok[i + 1], a = fnv(g, 1), b = fnv(g, 2); for (let k = 0; k < 32; k++) { v[k] += (a >>> k & 1) ? 1 : -1; v[32 + k] += (b >>> k & 1) ? 1 : -1; } } let h1 = 0, h2 = 0; for (let k = 0; k < 32; k++) { if (v[k] > 0) h1 |= 1 << k; if (v[32 + k] > 0) h2 |= 1 << k; } return [h1 >>> 0, h2 >>> 0]; }
const ham = (a, b) => pop((a[0] ^ b[0]) >>> 0) + pop((a[1] ^ b[1]) >>> 0);
const jac = (a, b) => { const A = new Set(a), B = new Set(b); let i = 0; A.forEach(x => { if (B.has(x)) i++; }); return i / (A.size + B.size - i || 1); };
const hostOf = u => { try { return new URL(/^[a-z]+:\/\//i.test(u) ? u : 'https://' + u).hostname.toLowerCase(); } catch (e) { return null; } };
const ALLOW = new Set(['google.com', 'youtube.com', 'facebook.com', 'whatsapp.com', 'instagram.com', 'apple.com', 'microsoft.com', 'amazon.com', 'paypal.com', 'wikipedia.org', 'github.com', 'x.com', 'twitter.com', 'linkedin.com', 'bit.ly', 'wa.me', 't.me', 'gov.ng', 'cbn.gov.ng']);
const HOUR = 36e5;
class Emerging {
  constructor(store, opts = {}) { this.s = store; this.o = Object.assign({ hamming: 14, jaccard: 0.5, minWeightEmerging: 3, minWeightConfirmed: 12, maxClusters: 20000 }, opts); }
  now() { return this.o.now ? this.o.now() : Date.now(); }
  reporter(id) { const R = this.s.db.reporters; const r = R[id] || (R[id] = { first: this.now(), n: 0, agree: 0, dis: 0 }); return r; }
  /** Credibility 0.2..1: new devices count little, long-lived reporters who agree with consensus count fully. */
  weight(id) { const r = this.reporter(id); if (r.fixed) return r.fixed; const age = Math.min(1, (this.now() - r.first) / (3 * 864e5)); const tot = r.agree + r.dis; const acc = tot < 3 ? 0.5 : r.agree / tot; return +(0.2 + 0.4 * age + 0.4 * acc).toFixed(3); }
  /** Finds the cluster a text belongs to without changing anything. */
  match(text) { const tpl = template(text), tok = tpl.split(' ').filter(Boolean); if (tok.length < 4) return null; const sig = simhash(tok); let best = null, bs = 0; for (const c of Object.values(this.s.db.clusters)) { if (c.status === 'rejected') continue; if (ham(sig, c.sig) <= this.o.hamming) { const j = jac(tok, c.tokens); if (j >= this.o.jaccard && j > bs) { bs = j; best = c; } } } return best; }
  ingest({ text, urls = [], numbers = [], label = 'scam', reporter, ml, fam, bucket }) {
    const w = this.weight(reporter), r = this.reporter(reporter); r.n++; if (bucket) r.bucket = bucket;
    const tpl = template(text || ''), tok = tpl.split(' ').filter(Boolean); let c = tok.length >= 4 ? this.match(text) : null;
    if (!c && tok.length >= 4) { c = { id: 'c_' + sha(tpl + this.now()).slice(0, 10), sig: simhash(tok), tokens: tok.slice(0, 60), example: tpl.slice(0, 300), first: this.now(), last: 0, reporters: {}, hourly: {}, scam: 0, safe: 0, status: 'watch', fam: fam || null, asks: {}, levers: {}, domains: {}, numbers: {}, novel: 0, n: 0 }; this.s.db.clusters[c.id] = c; this.trim(); }
    const hosts = [...new Set(urls.map(hostOf).filter(Boolean))], nums = [...new Set(numbers.map(n => String(n).replace(/\D/g, '')).filter(n => n.length >= 8))];
    if (c) {
      c.last = this.now(); c.n++; c.reporters[reporter] = Math.max(c.reporters[reporter] || 0, w); const hk = Math.floor(this.now() / HOUR); c.hourly[hk] = (c.hourly[hk] || 0) + 1;
      if (label === 'scam') c.scam += w; else c.safe += w; if (!c.fam && fam) c.fam = fam; if (ml && ml.topP < 0.55) c.novel++;
      const t = tactics(text || ''); t.asks.forEach(a => { c.asks[a.id] = (c.asks[a.id] || 0) + 1; }); t.levers.forEach(l => { c.levers[l.id] = (c.levers[l.id] || 0) + 1; });
      hosts.forEach(h => { c.domains[h] = (c.domains[h] || 0) + 1; }); nums.forEach(n => { c.numbers[n] = (c.numbers[n] || 0) + 1; });
    }
    const keys = [...hosts.map(h => ['domain', h]), ...nums.map(n => ['phone', n])];
    for (const [kind, v] of keys) this.indicator(kind, v, label, reporter, w, c && c.id, keys);
    if (c) this.evaluate(c); this.s.touch(); return { cluster: c ? c.id : null, weight: w };
  }
  indicator(kind, value, label, reporter, w, cid, siblings) {
    const key = sha(kind + ':' + value), D = this.s.db; const i = D.indicators[key] || (D.indicators[key] = { kind, value, h: key, scam: 0, safe: 0, reporters: {}, first: this.now(), last: 0, clusters: [], nb: {}, fam: null });
    i.last = this.now(); i.reporters[reporter] = Math.max(i.reporters[reporter] || 0, w); const bk = (D.reporters[reporter] || {}).bucket; if (bk) (i.buckets = i.buckets || {})[bk] = 1; if (label === 'scam') i.scam += w; else i.safe += w; if (cid && !i.clusters.includes(cid)) i.clusters.push(cid);
    for (const [k2, v2] of siblings) { const k = sha(k2 + ':' + v2); if (k !== key) i.nb[k] = (i.nb[k] || 0) + 1; }
    const pre = key.slice(0, 5); (D.repIndex = D.repIndex || {})[pre] = D.repIndex[pre] || []; if (!D.repIndex[pre].includes(key)) D.repIndex[pre].push(key); this.publishCheck(i);
  }
  /** Reputation 0-100 with Bayesian smoothing, recency decay, and spread from bad neighbours. */
  score(i) { if (i.hold) return 0; const age = (this.now() - i.last) / 864e5, d = Math.exp(-age / (i.kind === 'phone' ? 14 : 45)); const s = i.scam * d, f = i.safe * d; let sc = 100 * (s + 0.5) / (s + f + 2); let spread = 0; for (const [k, n] of Object.entries(i.nb)) { const o = this.s.db.indicators[k]; if (o && n >= 2 && o.scam * d >= 3 && o.safe < o.scam * 0.3) spread = Math.max(spread, 60); } return Math.round(Math.max(sc, spread)); }
  distinct(i) { return +Object.values(i.reporters).reduce((a, b) => a + b, 0).toFixed(2); }
  publishCheck(i) {
    const F = this.s.db.feed, dom = i.kind === 'domain' ? E.analyzeURL(i.value) : null; const dp = this.dp;
    const reg = dom && dom.reg; const protectedDomain = i.kind === 'domain' && (ALLOW.has(i.value) || ALLOW.has(reg) || (dom && dom.official)); const prot = dp ? dp.isProtected(i.kind, i.value).protected : false;
    const trusted = Object.keys(i.reporters).some(id => (this.s.db.reporters[id] || {}).fixed); const buckets = Object.keys(i.buckets || {}).length;
    const ok = !protectedDomain && !prot && !i.hold && i.scam >= 3 && i.safe < i.scam * 0.3 && Object.keys(i.reporters).length >= 3 && (buckets >= 2 || trusted);
    const ttl = dp ? dp.ttl(i.kind) : 60 * 864e5;
    if (ok && !F.items[i.value]) { F.version++; F.items[i.value] = { kind: i.kind, added: F.version, t: this.now(), exp: this.now() + ttl, note: i.kind === 'phone' ? 'numbers can be spoofed; treat as a warning only' : undefined }; if (dp) dp.audit('list', { kind: i.kind, key: i.h.slice(0, 8), reporters: Object.keys(i.reporters).length }); this.s.touch(); }
    else if (ok && F.items[i.value]) F.items[i.value].exp = this.now() + ttl;
    if (!ok && F.items[i.value] && (i.safe >= i.scam * 0.5 || i.hold || prot)) { delete F.items[i.value]; F.version++; F.removed.push({ v: i.value, ver: F.version }); if (dp) dp.audit('delist', { kind: i.kind, key: i.h.slice(0, 8) }); this.s.touch(); }
  }
  evaluate(c) {
    if (c.status === 'rejected') return; const w = Object.values(c.reporters).reduce((a, b) => a + b, 0), n = Object.keys(c.reporters).length, lastDay = this.velocity(c);
    c.score = Math.round(Math.min(100, w * 8 + lastDay * 4 + (c.novel ? 10 : 0)) * (c.scam / (c.scam + c.safe + 1e-9)));
    if (c.status !== 'confirmed') { if (w >= this.o.minWeightConfirmed && n >= 8 && c.safe < c.scam * 0.2) c.status = 'confirmed'; else if (w >= this.o.minWeightEmerging && n >= 3) c.status = 'emerging'; }
  }
  velocity(c) { const now = Math.floor(this.now() / HOUR); let v = 0; for (let h = now - 24; h <= now; h++) v += c.hourly[h] || 0; return v; }
  trim() { const ks = Object.keys(this.s.db.clusters); if (ks.length > this.o.maxClusters) ks.sort((a, b) => this.s.db.clusters[a].last - this.s.db.clusters[b].last).slice(0, 2000).forEach(k => delete this.s.db.clusters[k]); }
  setStatus(id, st) { const c = this.s.db.clusters[id]; if (!c) return false; if (this.dp) this.dp.audit('cluster-' + st, { id }); c.status = st; if (st === 'confirmed') { for (const d of Object.keys(c.domains)) { const i = this.s.db.indicators[sha('domain:' + d)]; if (i) { i.scam += 5; this.publishCheck(i); } } for (const n of Object.keys(c.numbers)) { const i = this.s.db.indicators[sha('phone:' + n)]; if (i) { i.scam += 5; this.publishCheck(i); } } } this.s.touch(); return true; }
  /** Plain-language summary of a campaign for apps and telecom dashboards. */
  describe(c) {
    const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
    const AN = { pay: 'money by an irreversible route', cred: 'a secret code or password', access: 'control of your device', docs: 'your ID documents', fee: 'a fee up front', channel: 'a move to a private chat', click: 'a link tap' }, LN = { urgency: 'urgency', authority: 'fake authority', fear: 'fear', greed: 'the promise of easy money', sympathy: 'sympathy', scarcity: 'scarcity', secrecy: 'secrecy', proof: 'fake proof' };
    const asks = top(c.asks).map(a => AN[a] || a), lev = top(c.levers).map(l => LN[l] || l);
    return { id: c.id, status: c.status, family: c.fam, firstSeen: c.first, lastSeen: c.last, reports: c.n, reporters: Object.keys(c.reporters).length, last24h: this.velocity(c), score: c.score || 0, pattern: (lev.length ? 'Uses ' + lev.join(' and ') : 'Pressure tactics') + (asks.length ? ' to get ' + asks.join(' and ') : ''), example: c.example, domains: Object.keys(c.domains).slice(0, 5), numbers: Object.keys(c.numbers).slice(0, 5) };
  }
  list(status) { return Object.values(this.s.db.clusters).filter(c => !status || (Array.isArray(status) ? status.includes(c.status) : c.status === status)).sort((a, b) => (b.score || 0) - (a.score || 0)).map(c => this.describe(c)); }
  lookupPrefix(kind, pre) { return (((this.s.db.repIndex || {})[pre]) || []).map(k => this.s.db.indicators[k]).filter(i => i && i.kind === kind && !i.hold).map(i => ({ h: i.h, s: this.score(i), n: Object.keys(i.reporters).length, w: this.distinct(i), t: i.last })); }
  lookup(kind, value) { const i = this.s.db.indicators[sha(kind + ':' + value)]; if (this.dp && this.dp.isProtected(kind, value).protected) return null; return i && !i.hold ? { s: this.score(i), n: Object.keys(i.reporters).length, w: this.distinct(i), t: i.last, clusters: i.clusters.length } : null; }
  feedSince(v) { if (this.dp) this.dp.expire(); const F = this.s.db.feed; return { version: F.version, items: Object.entries(F.items).filter(([, x]) => x.added > v).map(([value, x]) => ({ v: value, k: x.kind, exp: x.exp, note: x.note })), removed: F.removed.filter(x => x.ver > v).map(x => x.v) }; }
  /** Learns who to trust: reporters whose labels match the eventual consensus gain weight, others lose it. */
  settle() { for (const c of Object.values(this.s.db.clusters)) { if (c.status !== 'confirmed' && c.status !== 'rejected') continue; const truth = c.status === 'confirmed' ? 'scam' : 'safe'; if (c.settled) continue; c.settled = true; for (const id of Object.keys(c.reporters)) { const r = this.reporter(id); if (truth === 'scam') r.agree++; else r.dis++; } } this.s.touch(); }
}
module.exports = { Emerging, template, sha, hostOf };
