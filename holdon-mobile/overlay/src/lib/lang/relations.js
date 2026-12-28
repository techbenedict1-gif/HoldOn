/* Sentence-relation engine (RULE-BASED + lexical knowledge; NOT a trained NLI model).
   frame(text)    -> {pred, predSyn, polarity, subj, obj, quant, modal, tense?}
   relate(a, b)   -> {label, confidence, evidence[], unknowns[]}   labels: equivalent | entails | contradiction | converse | different_event | unrelated | undetermined
   stance(text)   -> request | warning | report | explain_question | statement  (+ speaker / content for reports)
   Separate from cosine similarity on purpose: negation and event direction are structural, not lexical-overlap, properties. */
const Lx = require('./lexicon'), Sy = require('./syntax'), Dp = require('./dep');
const NEG = new Set(['not', "n't", 'never', 'no', 'nobody', 'none', 'neither', 'nor', 'cannot', 'nothing', 'without']);
const QUANT = { all: 'ALL', every: 'ALL', each: 'ALL', everyone: 'ALL', everybody: 'ALL', no: 'NONE', none: 'NONE', nobody: 'NONE', some: 'SOME', several: 'SOME', any: 'SOME', most: 'MOST', many: 'MOST', few: 'FEW' };
// Converse / opposite verb pairs whose subject-object roles swap or whose meaning reverses. AUTHORED, small, extendable; WordNet antonyms are also used.
const CONVERSE = [['buy', 'sell'], ['purchase', 'sell'], ['give', 'receive'], ['lend', 'borrow'], ['hire', 'fire'], ['win', 'lose'], ['send', 'receive'], ['pay', 'charge'], ['teach', 'learn'], ['accept', 'reject'], ['approve', 'reject'], ['approve', 'deny'], ['approve', 'decline'], ['open', 'close'], ['arrive', 'leave'], ['increase', 'decrease'], ['allow', 'forbid'], ['deposit', 'withdraw'], ['credit', 'debit'], ['lock', 'unlock'], ['block', 'unblock'], ['freeze', 'unfreeze']];
const CONV = new Map(); for (const [a, b] of CONVERSE) { (CONV.get(a) || CONV.set(a, new Set()).get(a)).add(b); (CONV.get(b) || CONV.set(b, new Set()).get(b)).add(a); }
const SWAPS = new Set(['buy|sell', 'sell|buy', 'purchase|sell', 'sell|purchase', 'give|receive', 'receive|give', 'lend|borrow', 'borrow|lend', 'send|receive', 'receive|send', 'teach|learn', 'learn|teach', 'pay|charge', 'charge|pay']);
const LIGHT = new Set(['be', 'have', 'do', 'get', 'go', 'make']);
function sense1Members(w, pos) { const s = Lx.senses(w, pos).slice(0, 2); const m = new Set([w]); for (const x of s) for (const y of x.members || []) m.add(y.toLowerCase()); return m; }
function synonymous(a, b, pos) { if (a === b) return true; return sense1Members(a, pos).has(b) || sense1Members(b, pos).has(a); }
function ids(w, pos) { return Lx.senses(w, pos).slice(0, 2).map(s => s.id); }
function broader(narrow, wide, pos) { if (narrow === wide) return false; const w = new Set(ids(wide, pos)); for (const id of ids(narrow, pos)) { for (const c of Lx.chain(id).slice(1)) if (w.has(c)) return true; } return false; }
// Dependency-based frame (uses the TRAINED parser). Returns null if parsing yields no usable verb root, so the heuristic below can run.
function frameDep(text) {
  let ud, p; try { ud = Sy.tagUD(text); if (!ud.length) return null; p = Dp.parse(ud.map(x => x.t), ud.map(x => x.ud)); } catch (e) { return null; }
  const lem = {}; for (const t of Sy.tagSentence(text)) if (t.type === 'word') lem[t.lc] = t.lemma || t.lc; const L = i => lem[p[i - 1].form.toLowerCase()] || p[i - 1].form.toLowerCase();
  const kids = i => p.filter(x => x.head === i); const root = p.find(x => x.head === 0 && x.deprel === 'root'); if (!root) return null;
  let v = root; if (!/VERB/.test(v.upos)) { const c = kids(v.i).find(x => x.deprel === 'cop' ? false : /VERB/.test(x.upos) && /^(xcomp|ccomp|csubj)$/.test(x.deprel)); if (!/NOUN|ADJ|PROPN/.test(v.upos)) { if (c) v = c; else return null; } else return null; }
  let attributedTo = null; const REPORT = /^(claim|say|allege|state|report|assert|insist|suggest|believe|think|reckon|pretend|imply|rumour|rumor)$/;
  if (REPORT.test(L(v.i))) { const c = kids(v.i).find(x => /^(ccomp|xcomp)$/.test(x.deprel) && /VERB/.test(x.upos)); if (c) { const sj0 = kids(v.i).find(x => /^nsubj/.test(x.deprel)); attributedTo = sj0 ? L(sj0.i) : 'someone'; v = c; } }
  const k = kids(v.i); let neg = 0, quant = null; const negWords = [];
  const scan = (arr, owner) => { for (const x of arr) { const lc = x.form.toLowerCase(); if (NEG.has(lc) || /n't$/.test(lc)) { neg++; negWords.push(lc); } if (QUANT[lc] && !quant && (owner === 'subj' || owner === 'obj')) quant = QUANT[lc]; } };
  scan(k.filter(x => x.deprel === 'advmod' || x.deprel === 'aux' || x.deprel === 'det'), 'v');
  const sj = k.find(x => /^(nsubj|csubj)$/.test(x.deprel)), ob = k.find(x => x.deprel === 'obj') || k.find(x => x.deprel === 'iobj');
  let subjQ = null; if (sj) for (const x of kids(sj.i)) { const lc = x.form.toLowerCase(); if (QUANT[lc] && x.deprel === 'det') { subjQ = QUANT[lc]; } }
  if (sj && QUANT[sj.form.toLowerCase()]) subjQ = QUANT[sj.form.toLowerCase()];
  quant = subjQ || quant;
  if (subjQ === 'NONE') { const nn = negWords.filter(w => w !== 'no'); neg = nn.length; }
  if (/^(nobody|none)$/.test(sj ? sj.form.toLowerCase() : '')) neg = 0;
  const HEDGE = /^(may|might|could|would|should|perhaps|possibly|maybe|probably)$/;
  const modal = k.some(x => (x.deprel === 'aux' || x.deprel === 'advmod') && HEDGE.test(x.form.toLowerCase()));
  const passive = k.some(x => x.deprel === 'aux' && /^(was|were|been|is|are|being)$/.test(x.form.toLowerCase())) && (/ed$|en$/.test(v.form.toLowerCase()) || k.some(x => x.deprel === 'obl' && kids(x.i).some(c => c.deprel === 'case' && c.form.toLowerCase() === 'by')));
  const PRON = /^(it|he|she|they|them|him|her|this|that|who|which|i|we|you)$/; let S = sj && !PRON.test(L(sj.i)) ? L(sj.i) : null, O = ob && !PRON.test(L(ob.i)) ? L(ob.i) : null;
  if (passive && sj && !ob) { const ag = k.find(x => x.deprel === 'obl' && kids(x.i).some(c => c.deprel === 'case' && c.form.toLowerCase() === 'by')); O = S; S = ag ? L(ag.i) : null; }
  return { pred: L(v.i), polarity: neg % 2 ? 'neg' : 'pos', quant, subj: S, obj: O, modal, passive, attributedTo, tokens: p.length, via: 'dependency-parser' };
}
function frame(text) {
  const d = frameDep(text); if (d && d.pred) return d;
  const toks = Sy.tagSentence(text).filter(t => t.type === 'word');
  let neg = 0, quant = null, qIdx = -1; const negWords = [];
  toks.forEach((t, i) => { if (NEG.has(t.lc) || /n't$/.test(t.lc)) { neg++; negWords.push(t.lc); } if (QUANT[t.lc] && !quant) { quant = QUANT[t.lc]; qIdx = i; } });
  // "No employees received" : determiner "no" is a quantifier, not clause negation.
  if (quant === 'NONE' && qIdx >= 0 && toks[qIdx].lc === 'no' && negWords.filter(w => w !== 'no').length === 0) neg = 0;
  if (quant === 'NONE' && /^(nobody|none)$/.test(toks[qIdx] && toks[qIdx].lc)) neg = Math.max(0, neg - 1);
  let vi = toks.findIndex(t => t.upos === 'VERB' && !LIGHT.has(t.lemma));
  if (vi < 0) vi = toks.findIndex(t => t.upos === 'VERB');
  if (vi < 0) return { pred: null, polarity: neg % 2 ? 'neg' : 'pos', quant, subj: null, obj: null, tokens: toks.length };
  const head = t => (t.lemma || t.lc);
  let subj = null; for (let i = vi - 1; i >= 0; i--) if (/NOUN|PROPN|PRON/.test(toks[i].upos)) { subj = head(toks[i]); break; }
  let obj = null; for (let i = vi + 1; i < toks.length; i++) { if (/NOUN|PROPN/.test(toks[i].upos)) { obj = head(toks[i]); break; } if (/PRON/.test(toks[i].upos) && !obj) obj = head(toks[i]); }
  const modal = toks.some((t, i) => i < vi && /^(may|might|could|would|should|must|will|can)$/.test(t.lc)) ? true : false;
  const passive = toks.slice(Math.max(0, vi - 2), vi).some(t => /^(was|were|been|is|are|being)$/.test(t.lc)) && /ed$|en$/.test(toks[vi].lc);
  return { pred: head(toks[vi]), polarity: neg % 2 ? 'neg' : 'pos', quant, subj, obj, modal, passive, tokens: toks.length };
}
function nounRel(x, y) { if (x == null || y == null) return { rel: 'unknown' }; if (x === y || synonymous(x, y, 'n')) return { rel: 'same' }; if (broader(x, y, 'n')) return { rel: 'narrower' }; if (broader(y, x, 'n')) return { rel: 'broader' }; return { rel: 'different' }; }
function predRel(p, q) {
  if (p === q || synonymous(p, q, 'v')) return 'same';
  if (CONV.get(p) && CONV.get(p).has(q)) return SWAPS.has(p + '|' + q) ? 'converse_swap' : 'opposite';
  const an = Lx.antonyms(p, 'v') || []; if (an.includes(q)) return SWAPS.has(p + '|' + q) ? 'converse_swap' : 'opposite';
  return 'different';
}
function relate(a, b) {
  const r = relateCore(a, b); const A = r.frames && r.frames[0], B = r.frames && r.frames[1]; if (!A || !B) return r;
  const fa = (A.attributedTo ? 'attributed' : A.modal ? 'hedged' : 'asserted'), fb = (B.attributedTo ? 'attributed' : B.modal ? 'hedged' : 'asserted');
  r.factuality = [fa, fb];
  if (fa !== fb && !['unrelated', 'undetermined', 'different_event'].includes(r.label)) {
    const note = fa === 'asserted' ? fb : fa;
    return { ...r, coreLabel: r.label, label: note === 'attributed' ? 'unverified_claim' : 'possible_not_established', confidence: Math.min(r.confidence, 0.6), evidence: r.evidence.concat(`factuality differs (${fa} vs ${fb}); the core relation is "${r.label}" only if the ${note} statement is true`), unknowns: r.unknowns.concat(note === 'attributed' ? 'speaker may be wrong or lying; claim is not verified' : 'event is hedged, not stated as having happened') };
  }
  return r;
}
function relateCore(a, b) {
  const A = frame(a), B = frame(b), ev = [], unk = [];
  if (!A.pred || !B.pred) return { label: 'undetermined', confidence: 0, evidence: ['no main verb found in one sentence'], unknowns: ['predicate'], frames: [A, B] };
  const pr = predRel(A.pred, B.pred), sub = nounRel(A.subj, B.subj), ob = nounRel(A.obj, B.obj);
  ev.push(`predicate: ${A.pred} vs ${B.pred} = ${pr}`, `subject: ${A.subj} vs ${B.subj} = ${sub.rel}`, `object: ${A.obj} vs ${B.obj} = ${ob.rel}`, `polarity: ${A.polarity} vs ${B.polarity}`);
  if (A.quant || B.quant) ev.push(`quantifier: ${A.quant || '-'} vs ${B.quant || '-'}`);
  const argsSame = (sub.rel === 'same' || sub.rel === 'unknown') && (ob.rel === 'same' || ob.rel === 'unknown');
  const argsNarrow = ['same', 'narrower'].includes(sub.rel) && ['same', 'narrower'].includes(ob.rel);
  if (A.modal !== B.modal) unk.push('modality differs (possible vs actual)');
  if (pr === 'same') {
    if (argsSame) {
      const qa = A.quant, qb = B.quant; const qClash = (qa === 'ALL' && qb === 'NONE') || (qa === 'NONE' && qb === 'ALL');
      if (qClash) return { label: 'contradiction', confidence: 0.85, evidence: ev.concat('universal vs null quantifier over the same predicate'), unknowns: unk.concat('same scope and time assumed, not verified'), frames: [A, B] };
      if (A.polarity !== B.polarity) return { label: 'contradiction', confidence: 0.85, evidence: ev.concat('same event, opposite polarity'), unknowns: unk.concat('same time/scope assumed'), frames: [A, B] };
      if (A.passive !== B.passive && A.subj !== B.subj && sub.rel === 'same') unk.push('passive/active mismatch');
      return { label: 'equivalent', confidence: sub.rel === 'unknown' || ob.rel === 'unknown' ? 0.55 : 0.8, evidence: ev, unknowns: unk, frames: [A, B] };
    }
    if (argsNarrow && A.polarity === B.polarity) return { label: 'entails', confidence: 0.65, evidence: ev.concat('first statement is more specific (hypernym relation), so it implies the second'), unknowns: unk, frames: [A, B] };
    const argsWide = ['same', 'broader'].includes(sub.rel) && ['same', 'broader'].includes(ob.rel);
    if (argsWide && A.polarity === B.polarity) return { label: 'entailed_by', confidence: 0.65, evidence: ev.concat('second statement is more specific, so it implies the first'), unknowns: unk, frames: [A, B] };
    const allRel = ['same', 'narrower', 'broader'];
    if (allRel.includes(sub.rel) && allRel.includes(ob.rel) && A.polarity === B.polarity) return { label: 'near_equivalent', confidence: 0.55, evidence: ev.concat('same event; arguments differ in generality in mixed directions, so neither strictly implies the other'), unknowns: unk, frames: [A, B] };
    return { label: 'different_event', confidence: 0.6, evidence: ev, unknowns: unk, frames: [A, B] };
  }
  if (pr === 'converse_swap' || pr === 'opposite') {
    if (argsSame || (A.subj === B.subj && ob.rel !== 'different')) return { label: pr === 'converse_swap' ? 'converse' : 'contradiction', confidence: 0.75, evidence: ev.concat(pr === 'converse_swap' ? 'opposite direction of the same transaction (not a paraphrase)' : 'antonymous predicates'), unknowns: unk.concat('whether both describe the same event is unknown'), frames: [A, B] };
  }
  if (A.subj === B.subj && ob.rel === 'same') return { label: 'different_event', confidence: 0.6, evidence: ev.concat('same actor and object, unrelated action'), unknowns: unk, frames: [A, B] };
  return { label: 'unrelated', confidence: 0.4, evidence: ev, unknowns: unk, frames: [A, B] };
}
// ---- speech stance: request vs warning vs report vs explanation question ----
function stance(text) {
  const t = String(text).trim(), lc = t.toLowerCase();
  let m = lc.match(/^(?:(?:someone|somebody|a stranger|a man|a woman|he|she|they|my \w+|the \w+|\w+)\s+)(?:told|asked|said to|warned|advised|texted|called|messaged|emailed)\s+(me|us)\b(?:\s+(?:that|to))?\s*(.*)$/);
  if (m) { const inner = stance(m[2].replace(/^(to|that)\s+/, '')); const speaker = lc.split(/\s+(?:told|asked|said|warned|advised|texted|called|messaged|emailed)\b/)[0]; return { kind: 'report', speaker, reportedStance: inner.kind, content: m[2], note: 'a reported statement is evidence about what someone said, not itself a request to the reader' }; }
  if (/^(?:can|could|would|will|why|how|what|is|are|does|do)\b.*\b(?:explain|why|how|dangerous|safe|mean)\b.*\?$/.test(lc) || /^(?:can|could) you explain\b/.test(lc)) return { kind: 'explain_question' };
  if (/^(?:never|do not|don't|dont|please do not|please don't|always|make sure you never|be careful|beware|avoid)\b/.test(lc) || /\b(?:never|do not|don't) (?:share|give|send|tell|click|enter|disclose)\b/.test(lc) && !/\bplease (?:send|share)\b/.test(lc)) return { kind: 'warning' };
  if (/^(?:please\s+)?(?:send|share|give|enter|provide|confirm|forward|click|verify|reply|transfer|pay|call)\b/.test(lc) || /\b(?:you (?:must|need to|should)|kindly) (?:send|share|enter|provide|confirm|click|verify)\b/.test(lc)) return { kind: 'request' };
  return { kind: 'statement' };
}
module.exports = { frame, relate, stance, predRel, nounRel, CONVERSE };
