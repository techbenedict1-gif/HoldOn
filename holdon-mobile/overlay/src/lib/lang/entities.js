/* Named-entity recognition, entity resolution and evidence-based entity verification.
   Recognises people, organisations (banks, fintechs, telcos, agencies, brands, couriers, exchanges ...), places, phone numbers, e-mail addresses,
   websites and domains, bank account numbers, card numbers (Luhn-checked), BVN/NIN-shaped numbers, crypto wallets and money amounts.
   Mentioning a real organisation is NOT evidence that a message is genuine: checkDomain() and verifyClaims() look for look-alike domains and
   for claims that the channel does not support. The gazetteer is authored (data/entities_seed.txt) and small; unknown organisations are reported as unknown.
   Sensitive identifiers are detected so they can be masked (redact()); they are never needed in storage. */
const L = require('./lexicon'), T = require('./tokenize'), Lo = require('./local');
const PLACES = require('./data/places_names.json');
const fold = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const key = s => fold(s).replace(/[^a-z0-9]/g, '');
let ENT = null, BYKEY = null, BYTOKS = null, DOMAINS = null, PROT = null;
function load() {
  if (ENT) return;
  ENT = []; BYKEY = new Map(); DOMAINS = new Map(); PROT = new Set(); BYTOKS = new Map();
  const txt = require('./data/entities_seed.txt.js');
  for (const line of txt.split('\n')) {
    if (!line.trim() || line[0] === '#') continue; const [id, name, type, country, domain, aliases, doms, amb] = line.split('|');
    const e = { id, name, type, country, domain, aliases: [name, ...(aliases || '').split(';').filter(Boolean)], domains: (doms || '').split(';').filter(Boolean), ambiguous: amb === '1' };
    ENT.push(e);
    for (const a of e.aliases) { const k = key(a); if (!k) continue; if (!BYKEY.has(k)) BYKEY.set(k, []); BYKEY.get(k).push({ e, alias: a }); for (const p of fold(a).split(/[^a-z0-9]+/)) if (p.length >= 3) PROT.add(p); PROT.add(k); const n = fold(a).split(/[^a-z0-9]+/).filter(Boolean).length; if (!BYTOKS.has(n)) BYTOKS.set(n, new Set()); BYTOKS.get(n).add(k); }
    for (const d of e.domains) DOMAINS.set(d, e);
  }
}
const isKnownName = w => { load(); return PROT.has(fold(w)); };
// ---------- patterns ----------
const RE = {
  email: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  phone: /(?<![\d])(?:\+234|234|0)[789][01]\d[\s-]?\d{3}[\s-]?\d{4}(?!\d)|\+\d{1,3}[\s-]?\d{2,4}[\s-]?\d{3,4}[\s-]?\d{3,4}(?!\d)/g,
  wallet: /\b0x[a-fA-F0-9]{40}\b|\b(?:bc1|[13])[a-zA-HJ-NP-Z0-9]{25,60}\b|\bT[A-HJ-NP-Za-km-z1-9]{33}\b/g,
  card: /(?<![\d])(?:\d[ -]?){13,19}(?!\d)/g,
  digits10: /(?<![\d+])\d{10}(?!\d)/g, digits11: /(?<![\d+])\d{11}(?!\d)/g
};
function luhn(s) { const d = s.replace(/\D/g, ''); if (d.length < 13 || d.length > 19) return false; let sum = 0, alt = false; for (let i = d.length - 1; i >= 0; i--) { let n = +d[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } sum += n; alt = !alt; } return sum % 10 === 0; }
const TITLES = /^(?:mr|mrs|ms|miss|dr|prof|professor|chief|engr|engineer|barr|barrister|alhaji|alh|hajia|hajiya|pastor|rev|reverend|sir|madam|mallam|malam|oga|mama|papa|aunty|uncle|hon|sen|senator|gen|col|capt|dcp|acp|cp|ag|igp)$/i;
function amount(t) {
  const m = String(t).replace(/\s+/g, '').match(/^(?:([\u20A6$\u00A3\u20AC])|(NGN|USD|N))?([\d,]+(?:\.\d+)?)([kKmM])?(?:(naira|dollars?|usd|ngn))?$/i); if (!m) return null;
  let v = parseFloat(m[3].replace(/,/g, '')); if (isNaN(v)) return null; const suf = (m[4] || '').toLowerCase(); if (suf === 'k') v *= 1e3; if (suf === 'm') v *= 1e6;
  const cur = m[1] === '$' || /^usd$/i.test(m[2] || m[5] || '') || /dollar/i.test(m[5] || '') ? 'USD' : m[1] === '\u00A3' ? 'GBP' : m[1] === '\u20AC' ? 'EUR' : 'NGN'; return { value: v, currency: cur };
}
const SUFFIX2 = new Set(['com.ng', 'gov.ng', 'org.ng', 'edu.ng', 'net.ng', 'sch.ng', 'co.uk', 'org.uk', 'gov.uk', 'ac.uk', 'com.au', 'co.za', 'com.gh', 'co.ke', 'co.in', 'com.br', 'com.cn', 'gov.za', 'ac.za', 'com.eg', 'co.tz', 'co.ug', 'com.tr']);
const SHORTENERS = new Set(['bit.ly', 'tinyurl.com', 't.ly', 'cutt.ly', 'rb.gy', 'is.gd', 'goo.gl', 'ow.ly', 'shorturl.at', 'tiny.cc', 'rebrand.ly', 'bl.ink', 'buff.ly', 'lnkd.in', 'wa.me.link', 'shorte.st', 'adf.ly', 'linktr.ee', 'qr.net', 'qrco.de', 'v.gd', 'x.co']);
const TLD_RISK = { top: .8, xyz: .7, click: .8, link: .6, icu: .9, vip: .8, buzz: .8, cfd: .9, sbs: .9, site: .6, online: .5, support: .7, work: .6, info: .5, live: .4, shop: .4, tk: .9, ml: .9, ga: .9, cf: .9, gq: .9, cc: .5, ws: .6, rest: .8, fun: .7, monster: .8, bond: .8, lol: .6, pw: .8, zip: .7, mov: .6, cam: .7, loan: .9, win: .8, men: .7, date: .7, download: .8, stream: .6, racing: .7, review: .6, party: .6 };
const KW = /^(?:verify|verification|secure|security|login|signin|log-?in|update|claim|bonus|support|alert|official|portal|kyc|refund|reward|wallet|account|online|customer|care|help|helpdesk|service|confirm|validate|reactivate|unlock|restore|auth|access|pay|payment|promo|giveaway|free|gift|apply|grant|loan|invest|ng|nigeria|app|web|my|mobile)$/;
function parseHost(raw) {
  let h = String(raw).toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^[^@/]*@/, '').split(/[/?#:]/)[0].replace(/\.$/, ''); const labels = h.split('.').filter(Boolean);
  if (labels.length < 2) return { host: h, labels, registered: h, tld: labels[0] || '', sub: [] };
  const two = labels.slice(-2).join('.'), take = SUFFIX2.has(two) ? 3 : 2, reg = labels.slice(-take).join('.');
  return { host: h, labels, registered: reg, tld: labels[labels.length - 1], suffix: take === 3 ? two : labels[labels.length - 1], sub: labels.slice(0, -take) };
}
function brandKeys() {
  load(); if (brandKeys.cache) return brandKeys.cache; const out = [];
  for (const e of ENT) for (const a of e.aliases) { const k = key(a); if (k.length < 3) continue; if (e.ambiguous && !(k.length >= 7 || /bank|plc|nigeria|ng$|pay|money|app/.test(k))) continue; if (L.has(k) && L.freq(k) >= 4 && !/bank/.test(k)) continue; out.push({ k, e }); }
  return (brandKeys.cache = out);
}
const HOMO = { 0: 'o', 1: 'l', 3: 'e', 4: 'a', 5: 's', 7: 't', '\u0430': 'a', '\u043E': 'o', '\u0435': 'e', '\u0441': 'c', '\u0440': 'p', '\u0456': 'i' };
function skeleton(label) { return label.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/[0134578\u0430\u043E\u0435\u0441\u0440\u0456]/g, c => HOMO[c] || c).replace(/[^a-z]/g, ''); }
function editWithin1(a, b) { if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)); return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i); }
/** Examines one host name. risk is 0..1 and every flag says why. */
function checkDomain(raw) {
  load(); const p = parseHost(raw), flags = [], out = { host: p.host, registered: p.registered, tld: p.tld, flags, risk: 0, official: false, brand: null, lookalike: null };
  if (!p.labels.length) return out;
  const off = [...DOMAINS.keys()].find(d => p.registered === d || p.host === d || p.host.endsWith('.' + d));
  if (off) { out.official = true; out.brand = DOMAINS.get(off).id; return out; }
  let risk = 0; const rl = p.labels[p.labels.length - (p.suffix && p.suffix.includes('.') ? 3 : 2)] || p.labels[0]; const tr = TLD_RISK[p.tld]; if (tr) { flags.push('risky-tld:' + p.tld); risk += 0.25 * tr; }
  if (SHORTENERS.has(p.registered) || SHORTENERS.has(p.host)) { flags.push('link-shortener'); risk += 0.3; }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(p.host)) { flags.push('ip-address-host'); risk += 0.5; }
  if (p.labels.some(l => l.startsWith('xn--'))) { flags.push('punycode'); risk += 0.45; }
  if (/@/.test(String(raw).replace(/^[a-z]+:\/\//i, '').split('/')[0])) { flags.push('userinfo-trick'); risk += 0.5; }
  if (p.sub.length >= 3) { flags.push('deep-subdomain'); risk += 0.15; }
  if ((rl.match(/-/g) || []).length >= 2) { flags.push('many-hyphens'); risk += 0.15; }
  const regLabel = rl || '', toks = regLabel.split(/[-_]+/).filter(Boolean), subStr = p.sub.join('.'), subKey = key(subStr);
  for (const { k, e } of brandKeys()) {
    let how = null;
    if (k.length >= 3 && (toks.some(t => t === k) || (k.length >= 4 && (regLabel.includes(k) && regLabel !== k)))) how = regLabel === k ? 'brand-on-foreign-tld' : toks.length > 1 && toks.some(t => KW.test(t)) ? 'brand+keyword' : 'brand-in-name';
    else if (k.length >= 6 && skeleton(regLabel).includes(k) && !regLabel.includes(k)) how = 'homoglyph';
    else if (k.length >= 6 && toks.some(t => t.length >= 5 && editWithin1(skeleton(t), k))) how = 'typosquat';
    else if (k.length >= 3 && p.sub.length && subKey.includes(k)) how = 'brand-in-subdomain';
    if (how) { out.brand = e.id; out.lookalike = how; flags.push('lookalike:' + how + ':' + e.id); risk += how === 'brand-in-name' ? (flags.some(f => f.startsWith('risky-tld') || f === 'many-hyphens') ? 0.35 : 0.2) : 0.55; if (how === 'brand-on-foreign-tld') risk += 0.1; break; }
  }
  out.risk = +Math.min(1, risk).toFixed(2); return out;
}
// ---------- extraction ----------
function extract(text, toks) {
  load(); const s = String(text == null ? '' : text); toks = toks || T.tokenize(s); const out = [], taken = [];
  const free = (a, b) => !taken.some(t => a < t.e && b > t.s), add = (e) => { if (e.start === undefined) return; taken.push({ s: e.start, e: e.end }); out.push(e); };
  for (const t of toks) {
    if (t.type === 'url') { const m = t.t.replace(/[).,;!?]+$/, ''); const d = checkDomain(m); add({ type: 'url', text: m, start: t.s, end: t.s + m.length, domain: d, conf: 0.99 }); }
    else if (t.type === 'email') { const dom = t.t.split('@')[1]; add({ type: 'email', text: t.t, start: t.s, end: t.e, domain: checkDomain(dom), conf: 0.99 }); }
    else if (t.type === 'money') { const a = amount(t.t); add({ type: 'money', text: t.t, start: t.s, end: t.e, value: a && a.value, currency: a && a.currency, conf: 0.9 }); }
    else if (t.type === 'phone') { const digits = t.t.replace(/\D/g, ''), d0 = digits.replace(/^234/, '0'); const ng = /^0[789][01]\d{8}$/.test(d0);
      if (ng) add({ type: 'phone', text: t.t, start: t.s, end: t.e, country: 'NG', conf: 0.95 }); else if (/^\d{10}$/.test(digits)) add({ type: 'account_number', text: t.t, start: t.s, end: t.e, subtype: 'nuban_shaped', conf: 0.5, sensitive: true }); else if (/^\d{11}$/.test(digits)) add({ type: 'id_number', text: t.t, start: t.s, end: t.e, subtype: 'bvn_or_nin_shaped', conf: 0.5, sensitive: true }); else if (/^\+/.test(t.t.trim()) && digits.length >= 10 && digits.length <= 15) add({ type: 'phone', text: t.t, start: t.s, end: t.e, country: null, conf: 0.7 }); }
    else if (t.type === 'time') add({ type: 'time', text: t.t, start: t.s, end: t.e, conf: 0.9 });
  }
  const sweep = (re, f) => { re.lastIndex = 0; let m; while ((m = re.exec(s))) { const a = m.index, b = a + m[0].length; if (free(a, b)) f(m[0], a, b); } };
  sweep(RE.wallet, (v, a, b) => add({ type: 'crypto_wallet', text: v, start: a, end: b, conf: 0.85 }));
  sweep(RE.card, (v, a, b) => { if (luhn(v)) add({ type: 'card_number', text: v, start: a, end: b, conf: 0.95, sensitive: true }); });
  sweep(RE.digits11, (v, a, b) => { if (!/^0[789]/.test(v)) add({ type: 'id_number', text: v, start: a, end: b, subtype: 'bvn_or_nin_shaped', conf: 0.5, sensitive: true }); });
  sweep(RE.digits10, (v, a, b) => { if (!/^0[789]/.test(v)) add({ type: 'account_number', text: v, start: a, end: b, subtype: 'nuban_shaped', conf: 0.5, sensitive: true }); });
  // gazetteer: fuse 1-5 consecutive word tokens and compare with spaceless alias keys
  const words = toks.filter(t => t.type === 'word' || t.type === 'mention');
  for (let i = 0; i < words.length; i++) {
    for (let n = Math.min(5, words.length - i); n >= 1; n--) {
      const sl = words.slice(i, i + n); if (n > 1 && sl.some((w, k) => k && /[.!?;]/.test(s.slice(sl[k - 1].e, w.s)))) continue; const fused = key(sl.map(w => w.t).join('')); if (fused.length < 2 || !BYTOKS.has(n) && n > 1) continue;
      const hits = BYKEY.get(fused); if (!hits || !free(sl[0].s, sl[n - 1].e)) continue;
      const hit = hits[0], raw = s.slice(sl[0].s, sl[n - 1].e), cap = /^[A-Z]/.test(raw) || /^[A-Z0-9.]{2,}$/.test(raw), common = L.has(fused) && L.freq(fused) >= 4;
      const ctx = /\b(?:bank|plc|nigeria|ng|app|account|card|transfer|customer|support|sim|data|airtime|pay|official|team|payment|network|delivery|courier|scholarship|exam|portal|service|agency)\b/i.test(s.slice(Math.max(0, sl[0].s - 30), sl[n - 1].e + 30));
      if ((hit.e.ambiguous || common || fused.length <= 3 && !/^[A-Z0-9]{2,}$/.test(raw.replace(/[ .]/g, ''))) && !(cap && ctx) && !(hit.e.ambiguous === false && !common && cap)) continue;
      add({ type: 'org', subtype: hit.e.type, text: raw, start: sl[0].s, end: sl[n - 1].e, id: hit.e.id, canonical: hit.e.name, domain: hit.e.domain, country: hit.e.country, conf: cap ? 0.92 : 0.75 }); i += n - 1; break;
    }
  }
  // fuzzy brand names (one letter off) for words of 6+ letters that no list knows
  for (let i = 0; i + 1 < words.length; i++) { const a = words[i], b = words[i + 1]; if (!free(a.s, b.e) || s.slice(a.e, b.s).trim()) continue; const k = key(a.t + b.t); if (k.length < 8) continue; for (const [bk, hs] of BYKEY) if (bk.length >= 8 && k !== bk && editWithin1(k, bk)) { add({ type: 'org', subtype: hs[0].e.type, text: s.slice(a.s, b.e), start: a.s, end: b.e, id: hs[0].e.id, canonical: hs[0].e.name, domain: hs[0].e.domain, country: hs[0].e.country, conf: 0.6, fuzzy: true }); break; } }
  for (const w of words) { if (w.t.length < 5 || !free(w.s, w.e) || L.has(w.lc)) continue; const k = key(w.t); for (const [bk, hs] of BYKEY) if (bk.length >= 6 && editWithin1(k, bk) && k !== bk) { add({ type: 'org', subtype: hs[0].e.type, text: w.t, start: w.s, end: w.e, id: hs[0].e.id, canonical: hs[0].e.name, domain: hs[0].e.domain, country: hs[0].e.country, conf: 0.6, fuzzy: true }); break; } }
  // places
  const placeSet = new Map(); for (const p of PLACES.states.map(x => [x, 'state']).concat(PLACES.cities.map(x => [x, 'city']), PLACES.countries.map(x => [x, 'country']))) placeSet.set(fold(p[0]), p[1]);
  for (let i = 0; i < words.length; i++) for (let n = Math.min(3, words.length - i); n >= 1; n--) { const sl = words.slice(i, i + n), raw = s.slice(sl[0].s, sl[n - 1].e), k = fold(raw); if (placeSet.has(k) && /^[A-Z]/.test(raw) && free(sl[0].s, sl[n - 1].e) && !(n === 1 && (L.has(k) && L.freq(k) >= 5))) { add({ type: 'location', subtype: placeSet.get(k), text: raw, start: sl[0].s, end: sl[n - 1].e, conf: 0.85 }); i += n - 1; break; } }
  // people: title + capitalised words, "my name is X", or capitalised pair containing a known given name
  const given = new Set(PLACES.given.map(fold));
  for (let i = 0; i < words.length; i++) {
    const w = words[i]; if (!free(w.s, w.e)) continue; let j = i, start = w.s; const titled = TITLES.test(w.t.replace(/\.$/, '')) && /^[A-Z]/.test(w.t);
    if (titled) { j = i + 1; start = words[j] ? words[j].s : w.s; } let k = j; const nm = [];
    while (k < words.length && nm.length < 3 && /^[A-Z][a-zA-Z'-]+$/.test(words[k].t) && free(words[k].s, words[k].e) && (k === j && titled || !/[.!?]/.test(s.slice(words[k - 1] ? words[k - 1].e : 0, words[k].s))) && !(L.has(words[k].lc) && L.freq(words[k].lc) >= 5 && !given.has(fold(words[k].t)))) { nm.push(words[k]); k++; }
    const knownGiven = nm.some(x => given.has(fold(x.t))), sentStart = i === 0 || /[.!?]\s*$/.test(s.slice(0, w.s));
    if (nm.length && (titled || (nm.length >= 2 && knownGiven) || (nm.length === 1 && knownGiven && !sentStart && !L.has(nm[0].lc)))) { add({ type: 'person', text: s.slice(nm[0].s, nm[nm.length - 1].e), start: nm[0].s, end: nm[nm.length - 1].e, title: titled ? w.t : null, conf: titled ? 0.85 : 0.7 }); i = k - 1; }
  }
  const intro = /\b(?:my name is|i am|i'm|this is|na me|my name na)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/g; let m; while ((m = intro.exec(s))) { const a = m.index + m[0].length - m[1].length, b = a + m[1].length; if (free(a, b) && !(L.has(m[1].toLowerCase()) && L.freq(m[1].toLowerCase()) >= 5)) add({ type: 'person', text: m[1], start: a, end: b, conf: 0.6, selfIntroduced: true }); }
  return out.sort((a, b) => a.start - b.start);
}
/** Evidence-based review of who a message claims to be against how it reaches the reader. claims come from extract(); ctx may carry the sender
    address/domain and a reputation function (e.g. community reports). Returns findings, each with the evidence behind it. */
function verifyClaims(ents, ctx = {}) {
  load(); const claimed = ents.filter(e => e.type === 'org' && /bank|fintech|telco|government|regulator|courier|ecommerce|payment_network|crypto_exchange|scholarship|utility|insurer/.test(e.subtype)); const urls = ents.filter(e => e.type === 'url' || e.type === 'email'), findings = [];
  for (const c of claimed) {
    const f = { entity: c.id, name: c.canonical, evidence: [], verdict: 'unverifiable' };
    const official = urls.filter(u => u.domain && u.domain.official && u.domain.brand === c.id), foreign = urls.filter(u => u.domain && !u.domain.official), lookalike = urls.filter(u => u.domain && u.domain.lookalike && u.domain.brand === c.id);
    if (lookalike.length) { f.verdict = 'impersonation-indicators'; lookalike.forEach(u => f.evidence.push('domain ' + u.domain.registered + ' imitates ' + c.canonical + ' (' + u.domain.lookalike + ') but is not on its list of official domains')); }
    else if (official.length && !foreign.length) { f.verdict = 'consistent'; f.evidence.push('links point only to ' + c.canonical + "'s listed official domain"); }
    else if (foreign.length) { f.verdict = 'mismatch'; foreign.forEach(u => f.evidence.push('message names ' + c.canonical + ' but links to ' + u.domain.registered + (u.domain.risk >= 0.4 ? ' (risk signals: ' + u.domain.flags.join(', ') + ')' : ''))); }
    else f.evidence.push('no link or sender domain to check; naming an organisation proves nothing');
    if (ctx.senderDomain) { const sd = checkDomain(ctx.senderDomain); if (sd.official && sd.brand === c.id) { f.evidence.push('sender domain is official'); if (f.verdict === 'unverifiable') f.verdict = 'consistent'; } else if (sd.brand === c.id && sd.lookalike) { f.verdict = 'impersonation-indicators'; f.evidence.push('sender domain imitates ' + c.canonical); } else if (!sd.official) { f.evidence.push('sender domain ' + sd.registered + ' is not an official domain of ' + c.canonical); if (f.verdict === 'unverifiable') f.verdict = 'mismatch'; } }
    if (typeof ctx.reputation === 'function') for (const u of urls) { const r = ctx.reputation(u.domain ? u.domain.registered : u.text); if (r) f.evidence.push('community reports: ' + JSON.stringify(r)); }
    findings.push(f);
  }
  return findings;
}
/** Replaces card numbers, account/ID numbers and phone numbers with masked tokens so text can be kept for evidence or learning without them. */
function redact(text, ents) {
  let s = String(text); const spans = (ents || extract(text)).filter(e => ['card_number', 'account_number', 'id_number', 'phone', 'email', 'crypto_wallet'].includes(e.type)).sort((a, b) => b.start - a.start);
  for (const e of spans) s = s.slice(0, e.start) + '[' + e.type.toUpperCase() + (e.type === 'phone' || e.type === 'account_number' ? '…' + e.text.replace(/\D/g, '').slice(-2) : '') + ']' + s.slice(e.end); return s;
}
const byId = id => { load(); return ENT.find(e => e.id === id) || null; };
const size = () => { load(); return { entities: ENT.length, aliases: [...BYKEY.values()].reduce((n, a) => n + a.length, 0), officialDomains: DOMAINS.size, places: PLACES.states.length + PLACES.cities.length + PLACES.countries.length, givenNames: PLACES.given.length }; };
module.exports = { extract, checkDomain, parseHost, verifyClaims, redact, isKnownName, byId, size, amount, luhn };
