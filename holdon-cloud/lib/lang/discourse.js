/* Discourse layer: cross-sentence relations over the semantic frames.
   - contradiction / conflicting-instruction detection (e.g. "never share your OTP" followed by "send us your OTP")
   - promise-vs-demand ("no fee" / "free" versus a payment demand)
   - causal and conditional chains ("because", "so", "otherwise", "if ... will")
   - escalation across a conversation (messages in order), counting how many pressure/request acts appear and when
   Rule-based; it reports what the text says, it does not decide that anyone is lying. */
const Sm = require('./semantic');
const FREE = /\b(?:free of charge|no fee|no charge|no cost|zero fee|free|without (?:any )?(?:fee|charge|payment)|nothing to pay|completely free)\b/i;
const CAUSAL = /\b(because|since|so that|so|therefore|hence|as a result|in order to|otherwise|or else|that is why|which is why|due to|owing to)\b/gi;
/** Analyses one message. Returns {contradictions, causal, conditionals, chain, escalation}. */
function analyzeMessage(text, u) {
  u = u || Sm.understand(text); const fr = u.frames, out = { contradictions: [], causal: [], conditionals: [], chain: [] };
  const warn = fr.filter(f => f.act === 'WARN_SECURITY' && f.polarity === 'protective'), req = fr.filter(f => f.act === 'REQUEST_SECRET');
  if (warn.length && req.length) out.contradictions.push({ kind: 'warns-then-asks', detail: 'the message warns against sharing a secret and also asks for one', evidence: [warn[0].clause, req[0].clause], strength: 0.85 });
  const pay = fr.filter(f => f.act === 'REQUEST_PAYMENT' || f.act === 'REQUEST_FEE_FIRST');
  if (FREE.test(text) && pay.length && /\b(?:pay|send|transfer|deposit)\b/i.test(pay[0].clause) && !/\b(?:free (?:delivery|shipping|trial)|free to|feel free)\b/i.test(text)) out.contradictions.push({ kind: 'free-but-pay', detail: 'the message says something is free and also asks for a payment', evidence: [text.match(FREE)[0], pay[0].clause], strength: 0.7 });
  const given = fr.filter(f => f.act === 'CLAIM_PRIZE_WIN' || f.act === 'OFFER_RETURN'), fee = fr.filter(f => f.act === 'REQUEST_FEE_FIRST');
  if (given.length && fee.length) out.contradictions.push({ kind: 'reward-before-fee', detail: 'a prize/return is promised but a payment is demanded first', evidence: [given[0].clause, fee[0].clause], strength: 0.8 });
  let m; CAUSAL.lastIndex = 0; while ((m = CAUSAL.exec(text))) out.causal.push({ marker: m[1].toLowerCase(), at: m.index });
  for (const s of u.analysis.sentences) for (const c of s.clauses) if (c.conditional) out.conditionals.push({ marker: c.marker, clause: c.text });
  // threat-consequence chain: a demand + a conditional/causal marker + a threat/loss
  const demand = fr.find(f => f.act.startsWith('REQUEST_')), threat = fr.find(f => f.act === 'THREAT');
  if (demand && threat) out.chain.push({ kind: 'demand-with-consequence', demand: demand.act, consequence: threat.evidence.join(', '), conditional: out.conditionals.length > 0 || out.causal.some(c => /otherwise|or else|so/.test(c.marker)) });
  const dl = u.analysis.temporal.soonestHours; if (demand && dl !== null && dl <= 48) out.chain.push({ kind: 'demand-with-deadline', demand: demand.act, hours: dl });
  return out;
}
/** Analyses an ordered conversation [{from:'them'|'me', text}]. Counts the order in which requests and pressure acts appear (escalation). */
function analyzeConversation(msgs) {
  const timeline = []; let reqs = 0, press = 0, switched = false;
  msgs.forEach((m, i) => { if (m.from === 'me') return; const u = Sm.understand(m.text), acts = Object.keys(u.acts); const r = acts.filter(a => a.startsWith('REQUEST_')), p = acts.filter(a => ['THREAT', 'URGENCY', 'SECRECY', 'SYMPATHY'].includes(a)); reqs += r.length; press += p.length; if (acts.includes('REQUEST_CHANNEL_SWITCH')) switched = true; timeline.push({ index: i, requests: r, pressure: p, ...analyzeMessage(m.text, u) }); });
  const firstReq = timeline.findIndex(t => t.requests.length), firstPress = timeline.findIndex(t => t.pressure.length);
  return { timeline, escalating: firstReq >= 0 && firstPress >= firstReq && press >= 2, requestsTotal: reqs, pressureTotal: press, channelSwitchRequested: switched, pressureAfterRequest: firstReq >= 0 && firstPress > firstReq };
}
module.exports = { analyzeMessage, analyzeConversation };
