/* Ensemble. Rules are precise and explainable. The model generalises to new wording. The tactics layer checks the story-agnostic structure
   (a lever plus an irreversible ask). The model alone can only reach "suspicious" (<= 60). Corroboration by rules or by tactics lets it go higher. */
const E = require('./engine');
const { predict } = require('./ml');
const { tactics } = require('./tactics');
const { normalizeText } = require('./normalize');
const ST = require('./stack'), STACKER = require('./stacker.json');
let MODEL = null;
/** Rules that describe ordinary commerce (asking for payment, delivery, receipts) can never be strong evidence on their own. */
const WEAK = new Set(['rcpt', 'del', 'mon', 'cry', 'clk', 'chan', 'greet', 'auth', 'caps', 'urg']);
/** 'Bait' rules (prizes, jobs, scholarships) only count when the message also asks for something. */
const strongRule = (r, t) => r.hits.some(h => h.r.w >= 0.3 && !WEAK.has(h.r.id) && (h.r.k !== 'bait' || t.asks.length > 0));
function setModel(m) { MODEL = m; }
const CACHE = new Map(); const clearCache = () => CACHE.clear();
function assess(raw, model) {
  const key = raw; if (CACHE.has(key)) return CACHE.get(key); const res = assessUncached(raw, model); CACHE.set(key, res); if (CACHE.size > 1000) CACHE.delete(CACHE.keys().next().value); return res;
}
function assessUncached(raw, model) {
  const text = normalizeText(raw); const m = model || MODEL; const r = E.analyzeText(text); const t = tactics(text);
  let mlStrong = false; let ml = null, score = Math.max(r.score, t.score >= 50 ? Math.min(t.score, 80) : 0);
  if (m) {
    ml = predict(m, text); const mlScore = Math.round(ml.scam * 100);
    // Corroboration must be strong. A payment ask, or mild urgency, is normal in honest commerce; real pressure (fear, secrecy, fake authority),
    // a request for secrets or device access, or strong rule matches are not.
    const pressure = t.levers.some(l => ['fear', 'secrecy', 'authority'].includes(l.id));
    const lever = t.levers.some(l => l.id !== 'urgency'); // urgency alone is normal; greed, fear, secrecy, sympathy, authority, scarcity, fake proof are not
    mlStrong = ml.scam >= 0.9 && lever && (t.asks.length > 0 || r.hits.some(h => h.r.k === 'bait'));
    const corroborated = mlStrong || strongRule(r, t) || t.asks.some(a => a.id === 'cred' || a.id === 'access') || (t.asks.length > 0 && pressure) || (t.asks.some(a => a.id === 'fee') && t.levers.length > 0);
    score = Math.max(score, Math.min(mlScore, corroborated ? 95 : 60));
  }
  const strong = mlStrong || strongRule(r, t) || t.asks.some(a => a.id === 'cred' || a.id === 'access') || (t.asks.length > 0 && t.levers.some(l => ['fear', 'secrecy', 'authority'].includes(l.id))) || r.hits.some(h => h.r.id === 'blk');
  if (!strong && score > 64) score = 64;
  // States decide how loud the app is. Only strong evidence can raise an alarm. Everything else is a gentle "check who you are dealing with".
  const alarm = strong && score >= 40;
  const state = score < 15 ? 'clear' : score < 40 ? 'note' : !strong ? 'verify' : score >= 70 ? 'scam' : 'warn';
  const lvl = state === 'scam' ? 3 : state === 'warn' ? 2 : (state === 'verify' || state === 'note') ? 1 : 0;
  // The learned layer is used only to report how sure we are. It is NOT allowed to raise alarms: at its strictest setting it caught a few more scams
  // but raised 13x more alarms on honest groups, and protecting honest people comes first.
  let confidence = null; if (ml) { const p = ST.predictStack(STACKER, ST.vector(r, t, ml, text)); const sure = state === 'clear' || state === 'note' ? 1 - p : p; confidence = { p: +p.toFixed(3), level: sure >= 0.9 ? 'high' : sure >= 0.65 ? 'medium' : 'low' }; }
  const evidence = [r.score >= 40 && 'rules', (t.asks.length && t.levers.length) && 'structure', (ml && ml.scam >= 0.8) && 'model'].filter(Boolean);
  return { ...r, rulesScore: r.score, ml, tactics: t, score, lvl, strong, alarm, state, evidence, confidence, text };
}
module.exports = { assess, setModel, clearCache };
