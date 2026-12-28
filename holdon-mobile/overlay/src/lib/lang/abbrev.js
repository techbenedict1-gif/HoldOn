/* Abbreviation, acronym and shorthand resolution. Every entry can have several readings (pm = afternoon / private message / prime minister).
   The reading is chosen from prior, nearby cue words, the message's overall domain and letter case, and the engine says so when it cannot tell. */
const L = require('./lexicon');
let DB = null;
function load() {
  if (DB) return DB; DB = new Map();
  let txt = ''; try { txt = require('./data/abbrev_seed.txt.js'); } catch (e) { txt = ''; }
  for (const line of txt.split('\n')) { if (!line.trim() || line[0] === '#') continue; const [a, full, domain, cues, prior] = line.split('|'); add(a, full, domain, (cues || '').split(',').filter(Boolean), +prior, 'seed'); }
  return DB;
}
function add(abbr, full, domain, cues, prior, source) {
  const k = String(abbr).toLowerCase(); if (!DB.has(k)) DB.set(k, []); const arr = DB.get(k);
  if (arr.some(e => e.full === full && e.domain === domain)) return false; arr.push({ abbr: k, full, domain, cues: new Set(cues), prior: prior == null ? 0.5 : prior, source: source || 'learned' }); return true;
}
/** Dynamic expansion: caller supplies evidence-checked entries (the continuous-learning pipeline does this). Returns true if new. */
function learn(abbr, full, domain, cues = [], prior = 0.4) { load(); return add(abbr, full, domain || 'learned', cues, prior, 'learned'); }
const exportLearned = () => { load(); const o = []; for (const arr of DB.values()) for (const e of arr) if (e.source === 'learned') o.push({ abbr: e.abbr, full: e.full, domain: e.domain, cues: [...e.cues], prior: e.prior }); return o; };
const DOMAIN_CUES = { bank: 'bank account transfer debit credit balance atm card pin otp bvn payment alert naira ngn deposit withdraw transaction'.split(' '), telco: 'data airtime sim network ussd dial plan bundle recharge subscription'.split(' '), med: 'hospital doctor patient clinic drug tablet medical test'.split(' '), edu: 'school exam result university class score admission fees'.split(' '), tech: 'app download install link website password login software'.split(' '), crypto: 'wallet bitcoin crypto trade token blockchain binance'.split(' '), work: 'office job interview staff meeting company manager'.split(' '), gov: 'government agency federal tax licence registration'.split(' '), fin: 'invest loan interest profit shares rate dollar'.split(' ') };
function msgDomains(words) { const s = new Set(words.map(w => w.toLowerCase())), d = {}; for (const k in DOMAIN_CUES) { let c = 0; for (const w of DOMAIN_CUES[k]) if (s.has(w)) c++; if (c) d[k] = c; } return d; }
/** Resolve one abbreviation at position i of a word list. Returns {abbr, full, domain, conf, ambiguous, alternatives} or null when the token is not an abbreviation. */
function resolveAt(words, i, raw) {
  load(); const w = String(words[i]).toLowerCase(), cands = DB.get(w); if (!cands) return null;
  const ctx = words.slice(Math.max(0, i - 6), i).concat(words.slice(i + 1, i + 7)).map(x => String(x).toLowerCase()), dom = msgDomains(words);
  const common = L.has(w) && L.freq(w) >= 5 && w.length <= 3; const upper = raw && raw.length > 1 && raw === raw.toUpperCase() && /[A-Z]/.test(raw);
  const next = String(words[i + 1] || ''), prev = String(words[i - 1] || '').toLowerCase();
  const rows = cands.map(e => { let hits = 0; for (const c of ctx) if (e.cues.has(c)) hits++; let s = Math.log(e.prior + 0.02) + 1.1 * Math.min(hits, 3) + (dom[e.domain] ? 0.5 + 0.2 * Math.min(dom[e.domain], 3) : 0);
    if (upper && e.domain !== 'txt' && e.domain !== 'pcm') s += 0.6; if (upper && (e.domain === 'txt' || e.domain === 'pcm') && raw.length <= 3) s -= 0.3;
    if (w === 'no' && /^\d/.test(next) && /^(?:account|acct|phone|tel|card|ref|order|invoice|serial|flat|house|plot|room|policy|tracking)$/.test(prev)) s += 3;
    if ((w === 'pm' || w === 'dm') && /^(?:me|us|him|her|them|back)$/.test(next.toLowerCase())) s += e.domain === 'txt' ? 2.5 : -1;
    if (w === 'k' && /^(?:\d+|[\u20A6$]\d+)$/.test(prev)) s += 3; if (w === 'n' && /^\d/.test(next)) s += 2.5;
    return { e, s, hits }; });
  if (common) rows.push({ e: { full: null, domain: 'literal', abbr: w }, s: Math.log(0.6), hits: 0 }); // the plain word reading
  const mx = Math.max(...rows.map(r => r.s)), z = rows.reduce((a, r) => a + Math.exp(r.s - mx), 0); rows.forEach(r => { r.p = Math.exp(r.s - mx) / z; }); rows.sort((a, b) => b.p - a.p);
  const top = rows[0]; if (!top.e.full) return { abbr: w, full: null, domain: 'literal', conf: +top.p.toFixed(2), ambiguous: false, alternatives: [] };
  return { abbr: w, full: top.e.full, domain: top.e.domain, conf: +top.p.toFixed(2), ambiguous: top.p < 0.6, alternatives: rows.slice(1, 4).filter(r => r.e.full).map(r => ({ full: r.e.full, domain: r.e.domain, p: +r.p.toFixed(2) })) };
}
const size = () => { load(); let n = 0; for (const a of DB.values()) n += a.length; return { abbreviations: DB.size, readings: n }; };
const has = w => { load(); return DB.has(String(w).toLowerCase()); };
module.exports = { resolveAt, learn, exportLearned, size, has, load };
