'use strict';
/* Central intelligence orchestrator + evidence fusion. ONE place makes the final decision; modules only return structured evidence.
   Modules: v1 (rules+tactics+hashed model+net+AETHER, the unchanged production detector), language (acts/entities/claims/grammar), patterns (35 families, indicators only),
   context (learned benign-context model), conversation (when history is supplied).
   Fusion rules (all measured, see docs/CHECKPOINT.md):
   - V1 owns the alarm. The context model may only DOWNGRADE a V1 alarm, and only when it is confident the wording is ordinary AND no strong independent evidence exists
     (secret/install-access request act, a strong pattern indicator, an escalating conversation, a risky URL/impersonation entity).
   - Correlated signals are not summed: the verdict uses the strongest independent evidence class, not a vote count.
   - Every module run is observable (ran/ok/ms/error). A module failure never changes the V1 verdict.
   - Enforcement of the downgrade is OFF by default (shadow mode) because the context model was trained on data without a stated licence; set opts.enforce or config.enforceContext. */
const D = require('./engine/detect'), H = require('./lang'), IN = require('./lang/intent'), B = require('./context/benign'), R = require('./reasoning');
const ACTION = { likely_harmful: 'Do not reply, click or pay. Contact the organisation through its official app or the number on your card.', suspicious: 'Be careful. Verify through an official channel before doing anything it asks.', inconclusive: 'We cannot tell. If it asks for money or a code, verify through an official channel first.', likely_legitimate: 'No fraud indicators found. Stay careful with links and requests for codes.' };
const config = { enforceContext: false, enforceMetacognition: false, ctxThreshold: B.threshold, strongPattern: 0.6, enforceFormalText: false, formalThreshold: 0.1, formalMinChars: 0, enforceIntent: false, intentRaise: 0.6, intentHarmful: 0.85 };
// Formal-text second opinion (SHADOW by default): V1's net reads long formal English as scam (real Enron ham: 78% alarms at 600 chars). net_formal.json (v2) was trained with extra
// UD-EWT (CC BY-SA 4.0, non-email genres) formal text + NaijaSenti (CC BY 4.0) ordinary tweets as legitimate, and real NCSU smishing (MIT) as scam examples. It can only veto V1 alarms whose ONLY evidence is the net, on texts longer than formalMinChars; it never raises an alarm.
let FORMAL = null; const formalP = t => { try { if (!FORMAL) FORMAL = { net: require('./net_formal.json'), p: require('./engine/net').probability }; return FORMAL.p(FORMAL.net, t); } catch (e) { return null; } };
const OUTCOMES = { likely_harmful: 'Likely harmful - do not act on it; verify through an official channel', suspicious: 'Suspicious - further verification needed', inconclusive: 'Inconclusive - not enough evidence either way', likely_legitimate: 'Likely legitimate - no fraud indicators found' };
function run(id, fn, mods) { const t = Date.now(); try { const v = fn(); mods.push({ id, ran: true, ok: true, ms: Date.now() - t }); return v; } catch (e) { mods.push({ id, ran: true, ok: false, ms: Date.now() - t, error: String(e && e.message || e).slice(0, 120) }); return null; } }
function assessUnified(text, opts = {}) {
  text = String(text || ''); const mods = [], enforce = opts.enforce != null ? !!opts.enforce : config.enforceContext;
  const v1 = D.assess(text); const v1Alarm = !!(v1.alarm || v1.state === 'scam' || v1.state === 'warn');
  mods.push({ id: 'v1', ran: true, ok: true, ms: 0 });
  const lang = run('language', () => H.analyzeMessage(text), mods); const acts = (lang && lang.acts) || {}, pm = (lang && lang.patterns) || { matches: [], legitSignals: [] };
  const ctx = run('context', () => B.score(text), mods);
  const conv = Array.isArray(opts.history) && opts.history.length ? run('conversation', () => H.discourse.analyzeConversation(opts.history.concat([{ from: 'them', text }])), mods) : null;
  const strong = pm.matches.filter(m => m.score >= config.strongPattern), any = pm.matches.filter(m => m.score >= 0.4);
  const ents = (lang && lang.entities) || [], risky = JSON.stringify(ents).match(/risky_url|impersonation/) ? true : false;
  const hardEvidence = [];
  if (acts.REQUEST_SECRET >= 0.6) hardEvidence.push('request for a secret (PIN/OTP/password/BVN)'); if (acts.REQUEST_INSTALL_ACCESS >= 0.6) hardEvidence.push('request to install software or grant remote access');
  if (strong.length) hardEvidence.push('strong fraud-pattern indicator: ' + strong.map(m => m.id).join(', ')); if (conv && conv.escalating) hardEvidence.push('conversation escalates from request to pressure'); if (risky) hardEvidence.push('risky link or impersonated organisation');
  const ordinary = ctx != null && ctx < config.ctxThreshold; const wouldDowngrade = v1Alarm && ordinary && !hardEvidence.length;
  const modelOnly = v1Alarm && (v1.evidence || []).length === 1 && v1.evidence[0] === 'model'; const pf = modelOnly && !hardEvidence.length && text.length > config.formalMinChars ? run('formal_text', () => formalP(text), mods) : null; const wouldDowngradeFormal = pf != null && pf < config.formalThreshold;
  // Intent engine (UTFI system 2), SHADOW by default. Raise: V1 silent but a directive act asks for a secret/fee/payment change/secrecy. Veto: V1 alarmed but every give-like sentence is protective/reported
  // (security notices, scam warnings) and no directive act exists. Neither changes the verdict unless enforceIntent is set. Measured in tools/utfi/eval_intent.js.
  const it = run('intent', () => IN.analyse(text), mods);
  const intentRaise = !!(it && !v1Alarm && it.score >= config.intentRaise);
  const intentDown = !!(it && v1Alarm && !it.strongActs.length && !it.directiveGive && it.protectiveFrame && !risky && !(conv && conv.escalating));
  const supporting = [], contradicting = [], unknowns = [];
  if (v1Alarm) supporting.push('V1 detector alarm (' + v1.state + ')'); hardEvidence.forEach(e => supporting.push(e)); any.filter(m => m.score < config.strongPattern).forEach(m => supporting.push('weak pattern indicator: ' + m.id));
  if (ordinary) contradicting.push('wording resembles ordinary messages (context score ' + ctx.toFixed(2) + ')'); (pm.legitSignals || []).forEach(l => contradicting.push('legitimate-context signal: ' + (l.id || l)));
  if (!lang) unknowns.push('language analysis unavailable'); if (!opts.history) unknowns.push('no conversation history; sender and earlier messages unknown'); unknowns.push('sender identity and link destination are not verified here');
  const failed = mods.filter(m => !m.ok).map(m => m.id);
  const rs = run('reasoning', () => R.reason({ text, v1Alarm, v1, lang, ctx, ctxThreshold: config.ctxThreshold, history: opts.history, analyze: x => H.analyzeMessage(x), failedModules: failed }), mods);
  const metaDown = !!(rs && v1Alarm && rs.metacognition.recommendInconclusive && !hardEvidence.length);
  const enforceMeta = opts.enforceMeta != null ? !!opts.enforceMeta : config.enforceMetacognition;
  let alarm = v1Alarm; if (wouldDowngrade && enforce) alarm = false; if (metaDown && enforceMeta) alarm = false; const enforceFormal = opts.enforceFormal != null ? !!opts.enforceFormal : config.enforceFormalText; if (wouldDowngradeFormal && enforceFormal) alarm = false;
  const enforceIntent = opts.enforceIntent != null ? !!opts.enforceIntent : config.enforceIntent; if (enforceIntent) { if (intentRaise) alarm = true; if (intentDown) alarm = false; }
  let outcome; if (alarm) outcome = (v1.state === 'scam' || hardEvidence.length || (enforceIntent && intentRaise && it.score >= config.intentHarmful)) ? 'likely_harmful' : 'suspicious'; else if (v1Alarm) outcome = 'inconclusive'; else if (any.length || (ctx != null && ctx >= 0.5)) outcome = 'inconclusive'; else outcome = 'likely_legitimate';
  return { alarm, outcome, outcomeText: OUTCOMES[outcome], confidence: { value: v1.prob != null ? +v1.prob.toFixed(3) : null, meaning: 'model score, not factual certainty' },
    evidence: { supporting, contradicting, unknowns, note: 'Indicators only; none of this is proof. Names, language and location are never evidence.' },
    recommendedAction: ACTION[outcome], modules: mods, shadow: { contextEnforced: enforce, wouldDowngradeV1: wouldDowngrade, contextScore: ctx, metacognitionEnforced: enforceMeta, metacognitionWouldDowngrade: metaDown, formalTextEnforced: enforceFormal, formalTextWouldDowngrade: wouldDowngradeFormal, formalTextScore: pf, intentEnforced: enforceIntent, intentWouldRaise: intentRaise, intentWouldDowngrade: intentDown }, intent: it ? { score: it.score, disguised: !!it.disguised, deobfuscated: it.deobfuscated || null, acts: it.acts.map(a => ({ id: a.id, weight: a.weight, frame: a.frame, counted: a.counted, span: a.span, reason: a.label })), note: 'indicators of what the text asks the reader to do; not proof of fraud' } : null, reasoning: rs, understanding: lang ? { stance: lang.stance || null, coref: lang.coref || null, emoji: lang.emoji || null, note: 'explanatory only; does not change the verdict' } : null, v1 };
}
/** Select the context model ('legacy' = trained on unlicensed local data, 'open' = trained on redistributable data only) and optionally its threshold. */
function setContextModel(name, threshold) { B.use(name); config.contextModel = name; config.ctxThreshold = threshold != null ? threshold : B.threshold; return { name, threshold: config.ctxThreshold }; }
module.exports = { assessUnified, setContextModel, OUTCOMES, ACTION, config };
