/* Contextual fusion: runs the whole language engine over a message and returns (1) a fixed feature vector, (2) an explainable evidence list,
   (3) optionally a probability from a logistic model trained by tools/lang/train_fusion.py on data/train/*.jsonl ONLY (see models/fusion_report.json).
   Nothing here logs or stores message text. */
const D = require('./data');
const T = require('./tokenize'), Sp = require('./spell'), Lo = require('./local'), En = require('./entities'), Sm = require('./semantic');
const ACTS = ['REQUEST_SECRET', 'REQUEST_PAYMENT', 'REQUEST_FEE_FIRST', 'REQUEST_CLICK', 'REQUEST_INSTALL_ACCESS', 'REQUEST_PERSONAL_DATA', 'REQUEST_CHANNEL_SWITCH', 'REQUEST_CONFIRMATION', 'CLAIM_ACCOUNT_PROBLEM', 'CLAIM_PRIZE_WIN', 'CLAIM_AUTHORITY', 'CLAIM_DELIVERY_PROBLEM', 'OFFER_JOB', 'OFFER_RETURN', 'THREAT', 'URGENCY', 'SECRECY', 'SYMPATHY', 'INFORM_TRANSACTION', 'WARN_SECURITY', 'INVITE_MEETING'];
const CONCEPTS = ['PAY', 'MONEY', 'SECRET_CREDENTIAL', 'IDENTITY_DATA', 'ACCOUNT', 'BLOCKED', 'PROBLEM_CLAIM', 'VERIFY', 'CLICK_OPEN', 'INSTALL_ACCESS', 'URGENCY', 'THREAT', 'SECRECY', 'PRIZE_WIN', 'OFFER_RETURN', 'OFFER_JOB', 'SYMPATHY', 'AUTHORITY', 'DELIVERY', 'INFORM_TXN', 'WARN_SECURITY', 'SCHEDULE_MEET', 'CONTACT_MOVE'];
const NAMES = [...ACTS.map(a => 'act:' + a), ...CONCEPTS.map(c => 'con:' + c), 'n_imperative', 'n_conditional', 'n_negated_clauses', 'passive', 'deadline_le1h', 'deadline_le24h', 'has_deadline', 'grammar_rate', 'typo_rate', 'obfuscated', 'caps_ratio',
  'lang_en', 'lang_pcm', 'lang_ha', 'lang_yo', 'lang_ig', 'lang_mixed', 'url_risk_max', 'impersonation', 'n_urls', 'n_money', 'n_phone', 'warn_minus_request', 'request_and_pressure', 'claim_and_request', 'log_len'];
const PRESSURE = new Set(['THREAT', 'URGENCY', 'SECRECY', 'SYMPATHY']), REQ = a => a.startsWith('REQUEST_'), CLAIM = a => a.startsWith('CLAIM_') || a.startsWith('OFFER_');
/** Full analysis. Returns {features, names, acts, frames, explain, repaired, lang, entities, claims, obfuscation, ms}. */
function analyze(raw, opt = {}) {
  const t0 = Date.now(); raw = String(raw == null ? '' : raw).slice(0, opt.maxLen || 4000);
  const rep = Sp.repair(raw), text = rep.text; const words = T.tokenize(text).filter(t => t.type === 'word').map(t => t.t);
  const lang = Lo.identify(words), ents = En.extract(text), claims = En.verifyClaims(ents), u = Sm.understand(text);
  const acts = u.acts, A = u.analysis, f = new Array(NAMES.length).fill(0); const ix = n => NAMES.indexOf(n); const set = (n, v) => { f[ix(n)] = v; };
  for (const a of ACTS) set('act:' + a, acts[a] || 0);
  const cc = {}; for (const s of u.concepts) for (const h of s.concepts) cc[h.concept] = (cc[h.concept] || 0) + h.weight; for (const c of CONCEPTS) set('con:' + c, Math.min(3, cc[c] || 0) / 3);
  const cl = A.sentences.flatMap(s => s.clauses); set('n_imperative', Math.min(4, cl.filter(c => c.mood === 'imperative').length) / 4); set('n_conditional', Math.min(3, cl.filter(c => c.conditional).length) / 3);
  set('n_negated_clauses', Math.min(3, cl.filter(c => c.negation.length).length) / 3); set('passive', A.passive ? 1 : 0);
  const sh = A.temporal.soonestHours; set('deadline_le1h', sh !== null && sh <= 1 ? 1 : 0); set('deadline_le24h', sh !== null && sh <= 24 ? 1 : 0); set('has_deadline', A.temporal.hasDeadline ? 1 : 0);
  set('grammar_rate', Math.min(1, A.grammar.rate * 3)); set('typo_rate', Math.min(1, rep.typoRate || 0)); set('obfuscated', rep.deliberate > 0 ? 1 : 0);
  const letters = (raw.match(/[A-Za-z]/g) || []).length, caps = (raw.match(/[A-Z]/g) || []).length; set('caps_ratio', letters > 12 ? caps / letters : 0);
  for (const l of ['en', 'pcm', 'ha', 'yo', 'ig']) set('lang_' + l, lang.scores[l] || 0); set('lang_mixed', lang.mixed ? 1 : 0);
  const urls = ents.filter(e => e.type === 'url'); set('url_risk_max', urls.reduce((m, e) => Math.max(m, e.domain ? e.domain.risk : 0), 0)); set('impersonation', claims.some(c => c.verdict === 'impersonation-indicators') ? 1 : 0);
  set('n_urls', Math.min(3, urls.length) / 3); set('n_money', Math.min(3, ents.filter(e => e.type === 'money').length) / 3); set('n_phone', Math.min(2, ents.filter(e => e.type === 'phone').length) / 2);
  const reqMax = Math.max(0, ...ACTS.filter(REQ).map(a => acts[a] || 0)), claimMax = Math.max(0, ...ACTS.filter(CLAIM).map(a => acts[a] || 0)), presMax = Math.max(0, ...ACTS.filter(a => PRESSURE.has(a)).map(a => acts[a] || 0));
  set('warn_minus_request', (acts.WARN_SECURITY || 0) - reqMax); set('request_and_pressure', Math.min(reqMax, presMax)); set('claim_and_request', Math.min(reqMax, claimMax)); set('log_len', Math.min(1, Math.log(1 + raw.length) / 8));
  const explain = []; for (const fr of u.frames.slice().sort((a, b) => b.confidence - a.confidence).slice(0, 8)) explain.push({ act: fr.act, confidence: fr.confidence, evidence: fr.evidence, polarity: fr.polarity, clause: fr.clause, conditional: !!fr.conditional });
  for (const c of claims) if (c.verdict === 'impersonation-indicators') explain.push({ act: 'IMPERSONATION_INDICATORS', confidence: 0.8, evidence: c.evidence, polarity: 'identity', clause: c.name });
  if (rep.deliberate > 0) explain.push({ act: 'OBFUSCATION', confidence: 0.6, evidence: rep.edits.slice(0, 5).map(e => e.from + '→' + e.to), polarity: 'evasion', clause: '' });
  return { understood: u, features: f, names: NAMES, acts, frames: u.frames, explain, repaired: rep.text, changed: rep.changed, lang, entities: ents, claims, obfuscation: rep.deliberate, ms: Date.now() - t0 };
}
let MODEL; function model() { if (MODEL !== undefined) return MODEL; MODEL = D.get('fusion'); return MODEL; }
const sigmoid = z => 1 / (1 + Math.exp(-z));
/** Probability from the trained logistic model (null if no model has been trained/shipped). */
function probability(features) { const m = model(); if (!m) return null; let z = m.b; for (let i = 0; i < m.w.length; i++) z += m.w[i] * ((features[i] - m.mu[i]) / m.sd[i]); return sigmoid(z / (m.T || 1)); }
module.exports = { analyze, probability, NAMES, ACTS, CONCEPTS, model };
