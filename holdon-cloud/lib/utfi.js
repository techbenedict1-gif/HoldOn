'use strict';
/* HoldOn UTFI report layer (Universal Text Fraud Intelligence), version utfi-0.1.0.
   Does NOT replace the detector: it calls the unified orchestrator (V1 + language + patterns + context + intent + conversation) and returns ONE structured, explainable result:
   classification, risk_score, confidence, categories, evidence[{text,reason}], contradictory_evidence, uncertainties, alternative_explanations, recommendations, conversation progression.
   Honesty rules baked in:
   - risk_score is an ORDINAL index (0-100) derived from the verdict and evidence strength. It is NOT a probability of fraud.
   - confidence.value is the V1 model score; it is not calibrated factual certainty. (Calibration status is reported in docs/UTFI_STATUS.md.)
   - The intent engine is enforced here (new API only; /v1/scan and the app keep their previous behaviour) because it was measured not to add false alarms on the tested sets;
     pass { enforceIntent:false } to see the V1-compatible verdict.
   - Nothing here accuses a person; names, language and location are never evidence. */
const O = require('./orchestrator'), H = require('./lang'), IN = require('./lang/intent');
const VERSION = 'utfi-0.1.0';
const CATEGORY = { request_secret: 'credential_harvesting', redirect_payment: 'payment_redirection', fee_for_benefit: 'advance_fee_request', fee_for_benefit_amount: 'advance_fee_request', secrecy: 'secrecy_or_isolation', bypass_verification: 'verification_bypass', click_or_install: 'unverified_link_or_remote_access', disclose_personal: 'identity_data_request', transfer_request: 'payment_request' };
const REC = {
  credential_harvesting: 'Do not share the code, PIN or password. Real banks and apps never ask for it.',
  payment_redirection: 'Do not pay into a new or "alternative" account. Confirm the change by calling the organisation on a number you already trust.',
  advance_fee_request: 'Do not pay a fee to receive a job, loan, prize or parcel. Check with the organisation through its official website or office.',
  secrecy_or_isolation: 'Be wary of anyone who asks you to keep things secret. Talk to someone you trust.',
  verification_bypass: 'Contact your bank or the organisation yourself through an official channel before doing anything.',
  unverified_link_or_remote_access: 'Do not open the link or install the app until you have verified the sender through an official channel.',
  identity_data_request: 'Only share personal documents with organisations you contacted yourself.',
  payment_request: 'Confirm who is asking and why before sending money.'
};
const STAGE = {
  authority_claim: /\b(?:i am|this is|we are|contacting you from|calling from|writing from|from the)\b[^.!?\n]{0,40}\b(?:department|bank|office|hr|recruit\w*|customs|police|support|agent|manager|officer|ministry|company|team)\b/i,
  reward: /\b(?:congratulations?|congrats|shortlisted|selected|approved|you(?:'ve| have) won|winner|eligible|qualified|chosen|pre-?approved|dem don pick|you (?:have been|don) (?:picked|chosen))\b/i,
  artifact_ready: /\b(?:letter|certificate|parcel|package|funds?|loan|prize|payment|cheque|card|consignment|offer)\b[^.!?\n]{0,25}\b(?:is |are )?(?:ready|approved|available|waiting|arrived|released|on hold|held)\b/i,
};
/** Message-sequence view: stages seen, whether early trust/reward/readiness precedes a strong ask, repeated asks. */
function progression(texts) {
  const stages = [], asks = []; texts.forEach((t, i) => {
    for (const [k, re] of Object.entries(STAGE)) if (re.test(t)) stages.push({ index: i, stage: k });
    const a = IN.analyse(t); for (const id of a.strongActs) asks.push({ index: i, act: id });
  });
  const firstAsk = asks.length ? Math.min(...asks.map(a => a.index)) : -1;
  const before = firstAsk > 0 ? [...new Set(stages.filter(s => s.index < firstAsk).map(s => s.stage))] : [];
  const byAct = {}; asks.forEach(a => { (byAct[a.act] ||= new Set()).add(a.index); });
  const repeated = Object.entries(byAct).filter(([, s]) => s.size >= 2).map(([k]) => CATEGORY[k] || k);
  return { messages: texts.length, stages, strongAskAt: firstAsk, trustThenAsk: before.length >= 1 && firstAsk > 0, stagesBeforeAsk: before, repeatedAsks: repeated };
}
const BASE = { likely_harmful: 85, suspicious: 60, inconclusive: 35, likely_legitimate: 10 };
function analyse(text, opts = {}) {
  text = String(text == null ? '' : text); const history = Array.isArray(opts.history) ? opts.history.filter(m => m && m.text) : [];
  const enforceIntent = opts.enforceIntent !== false;
  if (!text.trim()) return { version: VERSION, classification: 'inconclusive', classification_text: O.OUTCOMES.inconclusive, risk_score: 0, risk_score_meaning: 'no text supplied', confidence: { value: null, level: 'low', meaning: 'nothing to assess' }, categories: [], evidence: [], contradictory_evidence: [], uncertainties: ['no text was supplied'], alternative_explanations: [], recommendations: ['Paste the message you want checked.'], entities: [], conversation: null, intent: null, enforced: { intent: enforceIntent }, shadow: null, modules: [], note: 'no analysis performed' };
  const r = O.assessUnified(text, { history, enforceIntent, ...(opts.orchestrator || {}) });
  const it = r.intent || { score: 0, acts: [] }, lang = (() => { try { return H.analyzeMessage(text); } catch (e) { return null; } })();
  const prog = history.length ? progression(history.map(m => m.text).concat(text)) : null;
  let outcome = r.outcome;
  // A conversation that builds trust/reward and THEN makes a strong ask is stronger evidence than the final message alone (never lowers a verdict).
  if (prog && prog.trustThenAsk && prog.strongAskAt === history.length && outcome !== 'likely_harmful') outcome = outcome === 'suspicious' ? 'likely_harmful' : 'suspicious';
  const counted = it.acts.filter(a => a.counted), categories = [...new Set(counted.map(a => CATEGORY[a.id]).filter(Boolean))];
  const pats = (lang && lang.patterns && lang.patterns.matches || []).filter(m => m.score >= 0.4).map(m => m.id); pats.forEach(p => { if (!categories.includes(p)) categories.push(p); });
  const evidence = counted.filter(a => a.weight >= 0.4).map(a => ({ text: a.span, reason: a.reason }));
  (r.evidence.supporting || []).forEach(s => { if (!evidence.some(e => e.reason === s)) evidence.push({ text: null, reason: s }); });
  if (it.disguised) evidence.push({ text: text.slice(0, 140), reason: 'the wording is disguised (spaced-out, look-alike or substituted characters); read plainly it says: "' + String(it.deobfuscated || '').slice(0, 120) + '"' });
  if (prog && prog.trustThenAsk) evidence.push({ text: null, reason: 'the conversation builds trust or a reward (' + prog.stagesBeforeAsk.join(', ').replace(/_/g, ' ') + ') and only then asks for something sensitive' });
  const contradictory = (r.evidence.contradicting || []).slice(); [...new Set(it.acts.filter(a => !a.counted).map(a => a.id))].forEach(id => contradictory.push('the text mentions "' + id.replace(/_/g, ' ') + '" but as a warning or a quotation, not as an instruction to you'));
  const uncertainties = (r.evidence.unknowns || []).slice(); if (!lang) uncertainties.push('language analysis unavailable');
  const alt = []; if (outcome === 'suspicious' || outcome === 'inconclusive') alt.push('Genuine employers, schools, shops and banks also send messages like this; the wording alone cannot prove intent.');
  if (it.acts.some(a => !a.counted)) alt.push('This may be a security warning rather than a scam.');
  const risk = Math.max(0, Math.min(100, Math.round(BASE[outcome] + Math.min(10, it.score * 10) - (contradictory.length ? Math.min(8, contradictory.length * 3) : 0))));
  // Evidence agreement (NOT a probability): how many independent signal classes back the verdict.
  const classes = new Set(); if (r.v1 && (r.v1.alarm || r.v1.state === 'scam' || r.v1.state === 'warn')) classes.add('detector'); if (counted.some(a => a.weight >= 0.5)) classes.add('intent'); if (pats.length) classes.add('pattern'); if (prog && prog.trustThenAsk) classes.add('conversation');
  const level = outcome === 'inconclusive' ? 'low' : outcome === 'likely_legitimate' ? (contradictory.length || classes.size ? 'medium' : 'medium') : classes.size >= 2 ? 'high' : 'medium';
  const recs = [...new Set(categories.map(c => REC[c]).filter(Boolean))]; if (!recs.length) recs.push(r.recommendedAction);
  if (outcome !== 'likely_legitimate') recs.push('Verify the sender through an independently obtained official channel.');
  return { version: VERSION, classification: outcome, classification_text: r.outcomeText, risk_score: risk, risk_score_meaning: 'ordinal index 0-100 from evidence strength; not a probability of fraud', confidence: { value: r.confidence.value, level, independent_signal_classes: [...classes], meaning: 'value = V1 model score (not calibrated certainty); level = agreement between independent evidence classes' },
    categories, evidence, contradictory_evidence: contradictory, uncertainties, alternative_explanations: alt, recommendations: recs,
    entities: ((lang && lang.entities) || []).filter(e => /phone|url|email|domain|payment|account|brand|org/i.test(e.type)).map(e => ({ type: e.type, text: e.text, flags: e.flags || [] })),
    conversation: prog, intent: r.intent, enforced: { intent: enforceIntent }, shadow: r.shadow, modules: r.modules.map(m => ({ id: m.id, ok: m.ok })),
    note: 'Indicators for the reader to verify; not proof about any person or organisation. Names, language and location are never evidence.' };
}
/** Incremental conversation analysis: one report per arriving message plus the final conversation-level classification. Pass ONE conversation only. */
function analyseConversation(messages, opts = {}) {
  const hist = [], reports = []; for (const m of messages) { const text = typeof m === 'string' ? m : m.text; reports.push(analyse(text, { ...opts, history: hist.slice() })); hist.push({ from: (m && m.from) || 'them', text }); }
  const rank = ['likely_legitimate', 'inconclusive', 'suspicious', 'likely_harmful']; const worst = reports.reduce((a, r) => rank.indexOf(r.classification) > rank.indexOf(a.classification) ? r : a, reports[0] || null);
  return { version: VERSION, per_message: reports.map(r => ({ classification: r.classification, risk_score: r.risk_score, categories: r.categories })), final: reports[reports.length - 1] || null, highest: worst && worst.classification };
}
module.exports = { analyse, analyseConversation, progression, VERSION, CATEGORY };
