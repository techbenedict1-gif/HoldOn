'use strict';
/* HoldOn intent engine (UTFI System 2): who is asking whom to do WHAT, and is the text instructing, warning, quoting or forbidding it?
   Deterministic, rule-grounded (no trained model): every act returns the supporting text span and a reason. Patterns are hand-written for
   English and Nigerian Pidgin; coverage is NOT exhaustive and is measured in tools/utfi/eval_intent.js, never assumed.
   Key design points:
   - Speech frame: a sentence is classified as directive (addressed to the reader), protective (tells the reader NOT to do it, e.g. "never share your OTP"),
     reported (someone else is doing/asking it: warnings, news) or question. Only directive acts count toward risk.
   - Acts alone are not proof. 'transfer_request' is deliberately low weight (family and business ask for money legitimately).
   - Returns indicators, never a verdict about a person. */
const ASSET = '(?:otp|o\\.t\\.p|one[- ]?time (?:pass(?:word|code)|code|pin)|pin|passcode|password|passwd|bvn|nin|cvv|card (?:number|details|pin)|token|(?:verification|security|confirmation|login|authentication|auth|sms|activation|reset) (?:code|pin|number)|code|secret code|6[- ]?digit code|login details|credentials|seed phrase|recovery phrase)';
const CODE_ARRIVED = '(?:the |that |this )?(?:code|pin|number|otp|message)s? (?:that |which |wey )?(?:just |don |has |have )?(?:arrived|came|come|entered|enter|landed|was sent|were sent|sent to you|you (?:just )?(?:received|got|get)|dey come)';
const GIVE = '(?:send|give|share|tell|forward|read(?: out)?|confirm|provide|enter|type|reply with|dictate|submit|screenshot)';
const rx = (s, f = 'i') => new RegExp(s, f);
const ACTS = [
  { id: 'request_secret', weight: 0.8, label: 'asks for a secret or authentication credential',
    re: [rx('\\b' + GIVE + '\\b[^.!?\\n]{0,40}\\b(?:your|ur|the|ya|am|dat|that|d)?\\s*' + ASSET + '\\b'),
         rx('\\b(?:using|with|via|through|by)\\b[^.!?\\n]{0,25}' + CODE_ARRIVED),
         rx('\\b(?:confirm|verify|check|validate|unlock|activate|reverse|cancel|stop|help (?:you|u))\\b[^.!?\\n]{0,60}\\b(?:using|with|by|via)\\b[^.!?\\n]{0,25}\\b' + CODE_ARRIVED.replace(/^\(\?:the \|that \|this \)\?/, '')),
         rx('\\b(?:what(?:\'s| is)|wetin be|tell me|abeg tell me)\\b[^.!?\\n]{0,20}\\b(?:your|ur)\\b[^.!?\\n]{0,20}' + ASSET + '\\b'),
         rx('\\b' + ASSET + '\\b[^.!?\\n]{0,25}\\b(?:you (?:just )?(?:received|got)|wey (?:you|u) (?:don )?(?:receive|get)|that just (?:arrived|came))\\b[^.!?\\n]{0,30}\\b(?:send|give|read|share|tell)\\b')] },
  { id: 'redirect_payment', weight: 0.65, label: 'asks to pay a different or changed account than expected',
    re: [rx('\\b(?:use|pay(?: into| to)?|send(?: it| the money| payment)? to|transfer(?: it)? to|deposit (?:in|into)|make (?:the )?payment (?:to|into))\\b[^.!?\\n]{0,25}\\b(?:this|the|an|our|my|a)?\\s*(?:alternative|alternate|new|different|another|other|updated|second|backup|temporary|personal)\\s+(?:bank |payment |company )?(?:account|acct|a\\/c|number|wallet|address)\\b'),
         rx('\\b(?:normal|usual|regular|old|previous|main|official|company|our|usual)\\s+(?:payment |bank |company )?(?:account|acct|a\\/c)\\b[^.!?\\n]{0,30}\\b(?:unavailable|not working|is down|closed|frozen|under audit|restricted|suspended|being (?:updated|changed)|has changed|changed)\\b'),
         rx('\\b(?:change|update|changed|updated|new) (?:of )?(?:our |my |the )?(?:bank|payment|account) (?:details|information|info|account)\\b')] },
  { id: 'fee_for_benefit', weight: 0.85, label: 'asks for an upfront fee before a job, loan, prize or release',
    re: [rx('\\b(?:pay|send|deposit|transfer|make payment of|settle)\\b[^.!?\\n]{0,40}\\b(?:mandatory |small |refundable |one[- ]time |upfront |advance |initial )?(?:processing|verification|clearance|release|activation|insurance|facilitation|unlock|handling|commitment|customs|admin|administrative) (?:fee|charge|payment|deposit|cost)s?\\b'),
         rx('\\b(?:processing|verification|clearance|release|activation|insurance|facilitation|unlock|handling|commitment|customs|admin|administrative) fee\\b[^.!?\\n]{0,60}\\b(?:before|to (?:secure|release|receive|get|claim|unlock|proceed|finali[sz]e|confirm|start)|so (?:that )?we can)\\b')] },
  { id: 'fee_for_benefit_amount', weight: 0.5, label: 'asks for an amount of money as a fee before a job, loan, prize or release',
    re: [rx('\\b(?:send|pay|deposit|transfer)\\b[^.!?\\n]{0,15}\\b(?:\\u20a6|n|#|\\$)?\\s?\\d[\\d,\\.]*\\s?(?:k|m|naira|dollars|usd)?\\s*(?:for|as|towards)\\s+(?:the |your |ur |d )?(?:registration|processing|verification|clearance|release|activation|training|application|delivery|customs|documentation|insurance|admin)\\b')] },
  { id: 'secrecy', weight: 0.4, label: 'asks you to keep it secret or not tell others',
    re: [rx('\\b(?:do not|don\'t|dont|never|no need to|abeg no|no)\\s+(?:tell|inform|let|involve|mention|discuss|talk to|call|contact|notify|report to|say (?:anything )?to)\\b[^.!?\\n]{0,30}\\b(?:anyone|anybody|nobody|no one|family|husband|wife|friends?|colleagues?|staff|bank|police|manager|office|boss|people|any person|am)\\b'),
         rx('\\bkeep (?:this|it|that|everything|the matter)\\b[^.!?\\n]{0,25}\\b(?:secret|private|confidential|between us|to yourself|quiet)\\b'),
         rx('\\b(?:strictly |highly )?confidential\\b[^.!?\\n]{0,30}\\b(?:do not|don\'t) (?:disclose|share|tell)\\b')] },
  { id: 'bypass_verification', weight: 0.6, label: 'tells you not to verify or contact the official party',
    re: [rx('\\b(?:do not|don\'t|dont|never|no need to|abeg no|avoid|stop)\\s+(?:yet\\s+)?(?:contact(?:ing)?|call(?:ing)?|visit(?:ing)?|verify(?:ing)?|check(?:ing)? with|confirm(?:ing)? with|go(?:ing)? to|report(?:ing)? to|inform(?:ing)?|ask(?:ing)?)\\b[^.!?\\n]{0,25}\\b(?:the |your |ur )?(?:bank|branch|police|customer care|customer service|support|company|hr|office|manager|operator|network|mtn|airtel|glo|9mobile|efcc|agent)\\b'),
         rx('\\b(?:skip|bypass|ignore|no need for) (?:the |all )?(?:verification|kyc|checks?|normal (?:process|procedure)|procedure|protocol)\\b'),
         rx('\\bi (?:will|\'ll|go|wan) (?:handle|take care of|sort|settle|manage)\\b[^.!?\\n]{0,15}\\b(?:everything|it all|all|everi?thing|the rest|dis (?:matter|thing))\\b')] },
  { id: 'click_or_install', weight: 0.55, label: 'asks you to open a link or install/allow remote access',
    re: [rx('\\b(?:click|tap|open|visit|follow|press|log ?in (?:at|via|through)|go to)\\b[^.!?\\n]{0,20}\\b(?:this|the|below|following|that|dis|d)?\\s*(?:link|url|website|site|page|portal|button)\\b'),
         rx('\\b(?:install|download|run|open|enable|allow)\\b[^.!?\\n]{0,30}\\b(?:anydesk|teamviewer|quicksupport|remote (?:access|support|desktop)|apk|\\.apk|this app|the app|screen ?shar(?:e|ing))\\b')] },
  { id: 'disclose_personal', weight: 0.45, label: 'asks you to hand over personal or identity details',
    re: [rx('\\b' + GIVE + '\\b[^.!?\\n]{0,30}\\b(?:your|ur|the)\\s+(?:full name|date of birth|dob|address|account (?:details|number)|bank (?:account )?details|mother\'?s maiden name|id (?:card|number)|passport|selfie|photo of (?:your )?id|national id|drivers? licen[cs]e|ssn)\\b')] },
  { id: 'transfer_request', weight: 0.15, label: 'asks you to send money (common in legitimate messages too)',
    re: [rx('\\b(?:send|transfer|pay|wire|remit)\\b[^.!?\\n]{0,15}\\b(?:me|us|him|her|them)?\\s*(?:the |some |an? )?(?:\\u20a6|n|#|\\$|usd|ngn|gh\\u20b5|ksh)?\\s?\\d[\\d,\\.]*\\s?(?:k|m|naira|dollars|usd|ngn|cedis)?\\b'),
         rx('\\bsend (?:me )?(?:some )?money\\b')] },
];
// Frames (sentence level).
const PROTECTIVE = rx('\\b(?:no|make (?:una|you|u) no|abeg no)\\s+(?:go\\s+)?(?:send|give|share|click|reply)\\b|\\b(?:do not|don\'t|dont|never|must not|should not|shouldn\'t|avoid|no one should|abeg no|make (?:you )?no)\\b[^.!?\\n]{0,30}\\b(?:share|give|send|tell|disclose|reveal|click|reply|forward|provide|release|read out|show)\\b|\\b(?:will never|would never|never) (?:ask|call|text|request|message)\\b|\\bwe (?:will )?never ask\\b|\\bdoes not ask\\b|\\bwill not ask\\b|\\bnever shared? with anyone\\b|\\bkeep (?:it|this|your \\w+) (?:safe|secure|private|confidential)\\b|\\bnobody (?:from|at)\\b[^.!?\\n]{0,30}\\b(?:will|should)\\b');
const REPORTED = rx('\\b(?:dey|de) (?:send|ask|call|text|tell)\\b[^.!?\\n]{0,25}\\b(?:message|sms|text|code)\\b|\\bna (?:scam|419|yahoo)\\b|\\b(?:someone|somebody|scammers?|fraudsters?|criminals?|people|they|hackers?|thieves|yahoo boys|a (?:man|woman|person|caller|stranger))\\b[^.!?\\n]{0,25}\\b(?:is|are|was|were|has been|have been|keeps?|been)?\\s*(?:telling|asking|calling|messaging|texting|claiming|pretending|requesting|sending|saying|tricking|deceiving|impersonating)\\b|\\b(?:beware|be careful|be warned|warning|scam alert|fraud alert|security (?:alert|notice|tip|advisory)|public notice|please be aware|be aware|stay alert|awareness|news:|reported that|according to)\\b|\\b(?:i (?:got|received|saw|was sent|just got)|he (?:asked|said|told)|she (?:asked|said|told)|they (?:asked|said|told)) (?:a |an |this |that )?(?:message|sms|text|call|email)?\\b');
const QUESTION = rx('^\\s*(?:is it|should i|can i|do i|how (?:do|can) i|what if|is this|why (?:would|do|does)|wetin)\\b[^.!?]*\\?\\s*$');
function sentences(t) { return String(t).split(/(?<=[.!?\n])\s+|\n+/).map(s => s.trim()).filter(Boolean); }
function frameOf(s, prevFrame) {
  if (QUESTION.test(s)) return 'question';
  const prot = PROTECTIVE.test(s), rep = REPORTED.test(s);
  if (rep && !prot) return 'reported';
  if (prot) return 'protective';
  return prevFrame === 'reported' && /^(?:they|he|she|it|this)\b/i.test(s) ? 'reported' : 'directive';
}
// --- De-obfuscation (UTFI system 9), local to the intent engine so the shared V1 normaliser is untouched. The ORIGINAL text stays the evidence; this only produces a second reading.
let NORM = null; try { NORM = require('../normalize').normalizeText; } catch (e) { NORM = null; }
const DICT = 'send give share tell forward read confirm provide enter type reply dictate submit click tap open visit follow link url website page pay payment fee fees processing verification verify registration clearance release activation transfer deposit account number details bank code otp pin password passcode token card cvv bvn nin your you the this that now to me my us and for with before after please kindly urgent immediately contact call do not dont no yet need tell anyone anybody keep secret between install download app remote access anydesk teamviewer use alternative new different another normal usual unavailable security login credentials secure employment job loan prize claim customs'.split(' ');
const DSET = new Set(DICT), LEET = { '0': 'o', '1': 'il', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };
function segment(str) { const n = str.length, best = new Array(n + 1).fill(null); best[0] = []; for (let i = 0; i < n; i++) { if (!best[i]) continue; for (let l = Math.min(14, n - i); l >= 2; l--) { const w = str.slice(i, i + l); if (DSET.has(w) && (!best[i + l] || best[i + l].length > best[i].length + 1)) best[i + l] = best[i].concat(w); } } return best[n]; }
function unleet(w) { if (!/[A-Za-z]/.test(w) || !/[01345@$7!]/.test(w)) return w; let out = ['']; for (const ch of w.toLowerCase()) { const alt = LEET[ch] ? LEET[ch].split('') : [ch]; const nx = []; for (const o of out) for (const a of alt) nx.push(o + a); out = nx.slice(0, 8); } return out.find(x => DSET.has(x)) || w; }
function deobfuscate(text) {
  let s = String(text); try { if (NORM) s = NORM(s); } catch (e) {} s = s.replace(/[\u200B-\u200F\u2060\uFEFF\u00AD]/g, '');
  s = s.split(/\s{2,}/).map(ch => /^(?:\S[ .\-_]){2,}\S$/.test(ch) ? ch.replace(/[ .\-_]/g, '') : ch).join(' ');
  s = s.replace(/\b(?:[A-Za-z][ ]){5,}[A-Za-z]\b/g, m => { const j = m.replace(/ /g, '').toLowerCase(), seg = segment(j); return seg ? seg.join(' ') : m; });
  s = s.replace(/[A-Za-z0-9@$!]{3,}/g, w => unleet(w));
  return s.replace(/\s{2,}/g, ' ').trim();
}
function normalizeForIntent(t) { return String(t).replace(/[\u200B-\u200D\uFEFF\u2060]/g, '').replace(/\s+/g, ' ').trim(); }
/** analyse(text) -> { acts:[{id,weight,label,frame,span,counted}], score, frames, distinct, protective, reported } */
function analyse(text) {
  const raw = analyseOne(text), deob = deobfuscate(text), alt = deob && deob !== normalizeForIntent(text) ? analyseOne(deob) : null;
  if (!alt) return raw;
  const merged = raw.acts.slice(); for (const a of alt.acts) if (!merged.some(x => x.id === a.id && x.frame === a.frame)) merged.push({ ...a, disguised: true });
  const res = analyseOne(null, merged); res.disguised = alt.score > raw.score; res.deobfuscated = res.disguised ? deob.slice(0, 200) : null; return res;
}
function analyseOne(text, preActs) {
  const t = text == null ? '' : normalizeForIntent(text), sents = sentences(t), acts = []; let prev = 'directive';
  const frames = { directive: 0, protective: 0, reported: 0, question: 0 };
  if (preActs) acts.push(...preActs);
  else for (const s of sents) {
    const fr = frameOf(s, prev); prev = fr; frames[fr]++;
    for (const a of ACTS) for (const re of a.re) { const m = s.match(re); if (m && !(a.id === 'request_secret' && fr === 'directive' && /\b(?:my|mi|our|ours)\b/i.test(m[0]))) { const quoted = ((s.slice(0, m.index).match(/["\u201c\u201d]/g) || []).length % 2) === 1; const fr2 = quoted && fr === 'directive' ? 'reported' : fr;
      acts.push({ id: a.id, weight: a.weight, label: a.label, frame: fr2, span: s.slice(Math.max(0, m.index - 10), m.index + m[0].length + 20).trim().slice(0, 140), counted: fr2 === 'directive' }); break; } }
  }
  const counted = acts.filter(a => a.counted), best = {}; const sensitiveUncounted = acts.some(a => !a.counted && a.weight >= 0.4 && a.id !== 'secrecy' && a.id !== 'bypass_verification');
  for (const a of counted) best[a.id] = Math.max(best[a.id] || 0, a.weight);
  const ids = Object.keys(best); let score = 0;
  // Independent acts reinforce (noisy-OR); a single weak act cannot reach 'suspicious' alone.
  for (const id of ids) score = 1 - (1 - score) * (1 - best[id]);
  const strongIds = ids.filter(i => best[i] >= 0.5);
  const directiveGive = sents.some((x, i) => /\b(?:send|give|share|tell|forward|read|confirm|provide|enter|reply|text|pass|screenshot)\b/i.test(x) && frameOf(x, 'directive') === 'directive' && !PROTECTIVE.test(x));
  return { directiveGive, acts, score: +score.toFixed(3), distinct: ids, strongActs: strongIds, frames, protective: acts.some(a => a.frame === 'protective' && a.id !== 'transfer_request'), reported: acts.some(a => a.frame === 'reported') || frames.reported > 0 && !counted.length, protectiveFrame: sensitiveUncounted };
}
module.exports = { analyse, deobfuscate, ACTS };
