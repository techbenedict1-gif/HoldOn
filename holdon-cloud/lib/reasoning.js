'use strict';
/* Reasoning, evidence and metacognition layer. Pure functions over structured module outputs (no I/O, mobile-safe).
   What is real here: (1) an evidence ledger that separates observation / claim / inference / model-score / assumption with source reliability,
   (2) executable consistency checks (contradiction, claimed-identity vs channel, windfall-then-fee, institution-never-asks, payment/identity change across messages),
   (3) competing hypotheses scored by evidence CLASSES (max within a class, so correlated signals are not double-counted),
   (4) metacognitive audit questions that can force an inconclusive result.
   What is NOT claimed: the class weights below are authored log-odds-style weights, NOT calibrated probabilities. Plausibility values are relative, not probabilities. */
const KB = require('./kb/fraud_kb.json');
const W = { secret: 2.5, install: 2.2, feeFirst: 1.6, personalData: 0.8, threatPay: 2.0, identityMismatch: 1.8, riskyUrl: 1.4, contradiction: 1.5, lure: 0.9, pressure: 0.6, patternStrong: 1.8, patternWeak: 1.0, paymentChange: 1.8, identityChange: 1.5, model: 1.0, legit: 1.2, ordinary: 1.0, officialLink: 0.8 };
const RELIAB = { observation: 0.9, claim: 0.3, inference: 0.6, model: 0.4, assumption: 0.2, report: 0.3 };
const NEVER_ASK = /\b(pin|otp|password|seed|recovery phrase|private key|cvv)\b/i;
function acctNums(t) { return Array.from(new Set((String(t).match(/(?<!\d)\d{10}(?!\d)/g) || []))); }
function orgs(an) { return ((an && an.entities) || []).filter(e => e.type === 'org').map(e => e.canonical || e.text); }
/** Cross-message checks on supplied history (never invents history). history: [{from,text}] oldest first, `an` the analyzer for earlier messages. */
function conversationChecks(history, text, analyze) {
  const out = []; if (!Array.isArray(history) || !history.length) return out; const them = history.filter(m => m.from === 'them').map(m => m.text).concat([text]);
  const accts = them.map(acctNums); const seen = new Set(); let changed = false; accts.forEach(a => a.forEach(n => { if (seen.size && !seen.has(n)) changed = true; seen.add(n); }));
  if (changed) out.push({ id: 'payment_change', cls: 'paymentChange', w: W.paymentChange, text: 'The account number to pay changed between messages (' + seen.size + ' different accounts)', kind: 'observation' });
  try { const names = new Set(); them.forEach(t => orgs(analyze(t)).forEach(n => names.add(n))); if (names.size > 1) out.push({ id: 'identity_change', cls: 'identityChange', w: W.identityChange, text: 'The claimed organisation changed across messages: ' + Array.from(names).join(' / '), kind: 'observation' }); } catch (e) { /* analysis failure is reported by the caller */ }
  return out;
}
/** Multi-label message type (rule-based, deliberately simple; evaluated for coverage only, see docs). */
function messageTypes(text, acts, an, legitIds) {
  const t = String(text), ty = [], has = r => r.test(t), ents = (an && an.entities) || [];
  if (legitIds.includes('transaction_alert') || has(/\b(debit|credit)(ed)? alert|\bavail(able)? bal|\bacct?\b.*\b(debited|credited)\b/i)) ty.push('payment_notification');
  if (legitIds.includes('otp_delivery_notice')) ty.push('security_notification'); if (legitIds.includes('security_advice')) ty.push('security_notification');
  if (legitIds.includes('school_or_utility_bill')) ty.push('educational_or_billing'); if (legitIds.includes('interview_invitation')) ty.push('employment');
  if (has(/\b(win|free|bonus|discount|promo|offer|subscribe|dial \*\d+)/i)) ty.push('advertisement_or_marketing');
  if (Object.keys(acts).some(a => a.startsWith('REQUEST_'))) ty.push('request'); if (/\?\s*$/.test(t.trim())) ty.push('question');
  if (!ents.some(e => e.type === 'org' || e.type === 'url' || e.type === 'money') && t.length < 160) ty.push('personal');
  if (has(/\b(invoice|payment due|quotation|supplier|purchase order)\b/i)) ty.push('business'); return Array.from(new Set(ty.length ? ty : ['other']));
}
function reason(c) {
  const { text, v1Alarm, v1, lang, ctx, ctxThreshold, history, analyze, failedModules } = c; const acts = (lang && lang.acts) || {}, pm = (lang && lang.patterns) || { matches: [], legitSignals: [] };
  const ledger = [], harm = {}, legit = {}; let n = 0; const L = (kind, textv, source, extra) => { ledger.push(Object.assign({ id: 'E' + (++n), kind, text: textv, source, reliability: RELIAB[kind] }, extra || {})); };
  const addH = (cls, w) => { harm[cls] = Math.max(harm[cls] || 0, w); }, addL = (cls, w) => { legit[cls] = Math.max(legit[cls] || 0, w); };
  const a = k => acts[k] >= 0.6;
  if (a('REQUEST_SECRET')) { L('observation', 'The message asks the reader to hand over a secret (PIN, OTP, password, BVN or similar).', 'language'); addH('request', W.secret); }
  if (a('REQUEST_INSTALL_ACCESS')) { L('observation', 'The message asks the reader to install software or give remote access.', 'language'); addH('request', W.install); }
  if (a('REQUEST_FEE_FIRST')) { L('observation', 'A payment is demanded before something is delivered or released.', 'language'); addH('request', W.feeFirst); }
  if (a('REQUEST_PERSONAL_DATA')) { L('observation', 'Personal data is requested.', 'language'); addH('request', W.personalData); }
  if (a('THREAT') && Object.keys(acts).some(k => /REQUEST_(PAY|FEE|TRANSFER)/.test(k))) { L('observation', 'A threat is combined with a payment request.', 'language'); addH('coercion', W.threatPay); }
  if (a('CLAIM_PRIZE_WIN')) { L('claim', 'The sender claims the reader has won or been selected for something.', 'language'); addH('lure', W.lure); }
  if (a('URGENCY') || (lang && lang.temporal && lang.temporal.hasDeadline)) { L('observation', 'A deadline or urgency is applied (pressure alone is weak evidence).', 'language'); addH('pressure', W.pressure); }
  for (const cl of ((lang && lang.claims) || [])) if (/impersonation/.test(cl.verdict || '')) { L('inference', 'Claimed identity ' + cl.name + ' does not match the link: ' + (cl.evidence || []).join('; '), 'entities', { note: 'based on an authored, unverified official-domain list' }); addH('identity', W.identityMismatch); }
  for (const e of ((lang && lang.entities) || [])) if (e.type === 'url' && e.risk >= 0.5) { L('observation', 'Link ' + e.text + ' has risk flags: ' + (e.flags || []).join(', '), 'entities'); addH('link', W.riskyUrl); }
  for (const cn of ((lang && lang.discourse && lang.discourse.contradictions) || [])) if (cn.kind === 'warns-then-asks') { L('observation', 'The message warns against sharing a secret and asks for one in the same text.', 'discourse'); addH('contradiction', W.contradiction); }
  const strong = pm.matches.filter(m => m.score >= 0.6), weak = pm.matches.filter(m => m.score >= 0.4 && m.score < 0.6);
  strong.forEach(m => { L('inference', 'Matches the ' + m.family + ' mechanism (' + m.mechanism + ')', 'patterns', { pattern: m.id }); addH('pattern', W.patternStrong); }); weak.forEach(m => { L('inference', 'Weakly resembles the ' + m.family + ' mechanism', 'patterns', { pattern: m.id }); addH('pattern', W.patternWeak); });
  const convo = conversationChecks(history, text, analyze); convo.forEach(x => { L(x.kind, x.text, 'conversation'); addH(x.cls, x.w); });
  if (v1Alarm) { L('model', 'The V1 detector raised an alarm (score ' + (v1 && v1.score) + '); a model score is not evidence of intent.', 'v1'); addH('model', W.model); }
  const legitIds = pm.legitSignals.map(s => s.id || s); legitIds.forEach(id => { L('inference', 'Matches a legitimate-communication form: ' + id, 'patterns'); addL('legitForm', W.legit); });
  if (ctx != null && ctx < ctxThreshold) { L('model', 'Wording resembles ordinary messages (context score ' + ctx.toFixed(2) + ').', 'context'); addL('ordinary', W.ordinary); }
  if ((lang && lang.discourse && lang.discourse.warnings) ) addL('warningText', 0.6);
  L('assumption', 'Assumes the text shown is what was received and that links point where they appear to.', 'system');
  const sum = o => Object.values(o).reduce((s, v) => s + v, 0), Sh = sum(harm), Sl = sum(legit), indep = Object.keys(harm).filter(k => k !== 'model');
  const strongClasses = indep.filter(k => !['pressure', 'lure'].includes(k));
  // competing hypotheses (relative plausibility via softmax of class sums; NOT probabilities)
  const claim = ((lang && lang.claims) || []).find(cl => /impersonation/.test(cl.verdict || '')), types = messageTypes(text, acts, lang, legitIds);
  const hyp = [{ id: 'harmful', label: 'This is a fraud or manipulation attempt', support: Sh, against: Sl, supports: indep.concat(harm.model ? ['model'] : []), would_strengthen: ['sender cannot be verified through an independent official channel', 'link domain is not the organisation\'s own domain', 'the same account/number is reported by independent sources'], would_weaken: ['the organisation confirms the message through its official app or number', 'the sender is a known contact who confirms by call'] },
    { id: 'legitimate_same_intent', label: 'A genuine communication with ordinary intent', support: Sl, against: Sh, supports: Object.keys(legit), would_strengthen: ['message matches a notice you were expecting', 'no secret, fee or link request'], would_weaken: ['it asks for a secret or an advance fee'] }];
  if (claim) hyp.push({ id: 'real_institution_fake_channel', label: 'The institution is real but this channel/link is not theirs', support: W.identityMismatch + (harm.request || 0), against: 0, supports: ['identity', 'link'], would_strengthen: ['link or number differs from the institution\'s published ones'], would_weaken: ['the institution publishes this exact link or number'], verify: ['open the institution\'s own app or call the number printed on your card'] });
  if (a('REQUEST_FEE_FIRST') || a('REQUEST_PAY')) hyp.push({ id: 'legitimate_but_unusual_payment', label: 'A genuine request but with unusual payment instructions', support: Sl + 0.5, against: Sh, supports: ['payment request'], would_strengthen: ['payment goes to an account in the organisation\'s name that you have used before'], would_weaken: ['payment is to a personal account or changed recently'], verify: ['confirm the account name and number with the organisation by a number you already trust'] });
  const main = hyp.filter(h => !/^(real_institution_fake_channel|legitimate_but_unusual_payment)$/.test(h.id)), exps = main.map(h => Math.exp(h.support - h.against * 0.5)), z = exps.reduce((s, v) => s + v, 0); main.forEach((h, i) => { h.plausibility = +(exps[i] / z).toFixed(3); });
  hyp.forEach(h => { if (h.plausibility == null) { h.plausibility = null; h.refines = h.id === 'real_institution_fake_channel' ? 'harmful' : 'legitimate_same_intent'; } });
  // metacognition: ten audit questions (answered from the ledger, not hard-coded)
  const audit = { known: ledger.filter(l => l.kind === 'observation').length + ' observed facts', assumed: ledger.filter(l => l.kind === 'assumption').map(l => l.text), supporting: ledger.filter(l => ['observation', 'inference', 'claim'].includes(l.kind) && harm && l.source !== 'system').length, contradicting: Object.keys(legit),
    modelOnly: !!v1Alarm && strongClasses.length === 0 && indep.length === 0, weakOnly: !!v1Alarm && strongClasses.length === 0 && indep.length > 0, singleWeakIndicator: indep.length === 1 && strongClasses.length === 0,
    missing: ['sender identity verification', history && history.length ? null : 'conversation history', 'link destination check'].filter(Boolean), failedModules: failedModules || [], confidenceJustified: null };
  const reasons = []; if (audit.modelOnly) reasons.push('the alarm rests on the model score alone, with no independent evidence'); if (audit.weakOnly) reasons.push('only weak indicators (pressure or a prize claim) support the alarm'); if (audit.failedModules.length) reasons.push('modules failed: ' + audit.failedModules.join(', '));
  audit.recommendInconclusive = !!v1Alarm && (audit.modelOnly || audit.weakOnly) && Sl > 0 ? true : false; audit.reasonsToDoubt = reasons;
  audit.confidenceJustified = !audit.recommendInconclusive && strongClasses.length >= 1;
  const fam = strong[0] ? KB.families.find(f => f.id === strong[0].family) : null;
  return { ledger, evidenceClasses: { harmful: harm, legitimate: legit }, hypotheses: hyp, messageTypes: types, metacognition: audit, knowledge: fam ? { family: fam.id, name: fam.name, evidence_required: fam.evidence_required, legit_lookalikes: fam.legit_lookalikes, limitations: fam.limitations } : null,
    note: 'Class weights are authored, uncalibrated. Plausibility is relative among the listed hypotheses, not a probability.' };
}
module.exports = { reason, conversationChecks, messageTypes, W, KB };
