/* Semantic layer: word vectors + similarity, word-sense disambiguation, concept spotting, speech-act / intent frames.
   HONEST DESCRIPTION
   - Vectors: small PPMI+SVD distributional vectors trained by HoldOn (tools/lang/train_vectors.py) on WordNet glosses/examples + HoldOn training text,
     retrofitted to WordNet synonym/hypernym links. They are NOT a pretrained transformer and carry modest quality; used for soft similarity only.
   - WSD: knowledge-based (gloss overlap + sense-rank prior + concept membership + vector similarity), not a supervised WSD model.
   - Concepts: authored seeds (weight 1) are trusted; WordNet-expanded members (weight < 1) are noisy and only fire when the chosen sense is a member synset.
   - Frames: deterministic rules over the grammar layer's clauses. They distinguish "share your OTP" (request) from "never share your OTP" (warning). */
const D = require('./data');
const L = require('./lexicon'), M = require('./morph'), S = require('./syntax');
let VEC = null, CON = null, CIDX = null;
function loadVectors() {
  if (VEC) return VEC; const j = D.get('vectors'), u8 = D.b64(j.data), d = j.dim, q = new Int8Array(u8.buffer, u8.byteOffset, u8.length), idx = new Map(); j.words.forEach((w, i) => idx.set(w, i));
  VEC = { dim: d, q, idx, words: j.words, meta: j.meta, pc: Float32Array.from(j.pc || []), sw: Float32Array.from((j.cnt || []).map(c => 1e-3 / (1e-3 + c / (j.total || 1)))) }; return VEC;
}
const STOP = new Set('a an the of to in on at by for with from and or but is are was were be been being am do does did have has had this that these those it its i you he she we they me him her us them my your his our their not no as if so than then there here will would can could may might shall should must just very also too s'.split(' '));
function vec(w) { const v = loadVectors(), i = v.idx.get(String(w).toLowerCase()); if (i === undefined) return null; const out = new Float32Array(v.dim), o = i * v.dim; for (let k = 0; k < v.dim; k++) out[k] = v.q[o + k] / 127; return out; }
const cos = (a, b) => { let s = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return na && nb ? s / Math.sqrt(na * nb) : 0; };
function wordSim(a, b) { a = a.toLowerCase(); b = b.toLowerCase(); if (a === b) return 1; const x = vec(a), y = vec(b); if (!x || !y) return 0; return cos(x, y); }
/** Weighted mean vector of content words (weight ~ rarity from WordNet-derived frequency rank). */
function bag(words) {
  const v = loadVectors(), out = new Float32Array(v.dim); let tw = 0;
  for (const w of words) { if (STOP.has(w)) continue; const i = v.idx.get(String(w).toLowerCase()); if (i === undefined) continue; const x = vec(w), wt = v.sw.length ? v.sw[i] : 1; for (let k = 0; k < v.dim; k++) out[k] += x[k] * wt; tw += wt; }
  if (tw) for (let k = 0; k < v.dim; k++) out[k] /= tw; return { vec: out, n: tw, raw: out.slice() };
}
/** Gloss-expanded bag: each content word also contributes (at 0.4) the words of its most frequent sense definition, injecting WordNet knowledge ("hungry" -> "desire to eat"). */
function bagX(tt) {
  const base = bag(tt.map(t => t.lemma)), ex = []; for (const t of tt) { const pos = posKey(t.pos); if (!pos || STOP.has(t.lemma)) continue; const ss = L.senses(t.lemma, pos); if (ss.length) for (const w of ((ss[0].gloss || '') + ' ' + (ss[0].members || []).join(' ')).toLowerCase().split(/[^a-z]+/)) if (w && !STOP.has(w)) ex.push(M.lemma(w)); }
  const g = bag(ex), out = new Float32Array(base.vec.length); for (let k = 0; k < out.length; k++) out[k] = base.vec[k] * (base.n ? 1 : 0) + 0.4 * g.vec[k] * (g.n ? 1 : 0); return { vec: out, n: base.n + g.n };
}
const lemmasOf = text => S.tagSentence(text).filter(t => t.type === 'word').map(t => t.lemma);
/** Soft semantic similarity of two texts in [-1,1] (+ content-word overlap). Not an entailment test: related ≠ same meaning. */
function similarity(a, b) {
  const ta = S.tagSentence(a).filter(t => t.type === 'word'), tb = S.tagSentence(b).filter(t => t.type === 'word'), la = ta.map(t => t.lemma), lb = tb.map(t => t.lemma), A = bagX(ta), B = bagX(tb); const sa = new Set(la.filter(w => !STOP.has(w))), sb = new Set(lb.filter(w => !STOP.has(w)));
  let inter = 0; for (const w of sa) if (sb.has(w)) inter++; const jac = sa.size + sb.size - inter ? inter / (sa.size + sb.size - inter) : 0;
  const rm = x => { const v = loadVectors(); if (!v.pc.length) return x; let d = 0; for (let k = 0; k < x.length; k++) d += x[k] * v.pc[k]; const o = new Float32Array(x.length); for (let k = 0; k < x.length; k++) o[k] = x[k] - d * v.pc[k]; return o; };
  const c = A.n && B.n ? cos(rm(A.vec), rm(B.vec)) : 0; return { cosine: +c.toFixed(3), overlap: +jac.toFixed(3), score: +(0.7 * c + 0.3 * jac).toFixed(3) };
}
function nearest(word, k = 8) { const v = loadVectors(), x = vec(word); if (!x) return []; const r = []; for (let i = 0; i < v.words.length; i++) { const w = v.words[i]; if (w === word) continue; let s = 0, o = i * v.dim; for (let d = 0; d < v.dim; d++) s += x[d] * v.q[o + d] / 127; r.push([w, s]); } r.sort((p, q) => q[1] - p[1]); return r.slice(0, k).map(p => ({ word: p[0], sim: +p[1].toFixed(3) })); }
// ---------- concepts ----------
function concepts() {
  if (CON) return CON; CON = D.get('concepts').concepts; CIDX = { lem: new Map(), syn: new Map(), phr: new Map() };
  for (const [name, c] of Object.entries(CON)) {
    for (const [k, w] of Object.entries(c.lem)) { if (!CIDX.lem.has(k)) CIDX.lem.set(k, []); CIDX.lem.get(k).push({ c: name, w, seed: w >= 0.99 }); }
    for (const [id, w] of Object.entries(c.syn)) { if (!CIDX.syn.has(+id)) CIDX.syn.set(+id, []); CIDX.syn.get(+id).push({ c: name, w }); }
    for (const p of c.phrases) { const ws = p.toLowerCase().split(/[\s-]+/).map(x => M.lemma(x)); const key = ws[0]; if (!CIDX.phr.has(key)) CIDX.phr.set(key, []); CIDX.phr.get(key).push({ c: name, ws, raw: p }); }
  }
  for (const v of CIDX.phr.values()) v.sort((a, b) => b.ws.length - a.ws.length); return CON;
}
// ---------- word-sense disambiguation ----------
const posKey = p => ({ N: 'n', P: 'n', V: 'v', X: 'v', J: 'a', R: 'r' })[p] || null;
/** Chooses a WordNet sense for tokens[i] (tokens from syntax.tagSentence). Returns {sense, score, margin, candidates}. */
const WSDW = { prior: 0.15, ov: 0.5, vec: 0.9, hyper: 0, win: 8, cap: 6 };
const GENERIC = new Set(['entity', 'abstraction', 'physical', 'object', 'thing', 'whole', 'unit', 'matter', 'psychological', 'feature', 'attribute', 'state', 'event', 'act', 'group', 'organization', 'artifact', 'instrumentality', 'social', 'communication', 'measure', 'relation', 'cognition', 'content']);
const idf = w => { const v = loadVectors(), i = v.idx.get(w); return i === undefined ? 1.2 : 0.3 + 1.3 * v.sw[i]; };
const sigCache = new Map();
/** Extended-Lesk signature: gloss + example + synonyms (own words), and members of the hypernym chain (taxonomic words such as "financial institution"). */
function signature(s) {
  if (sigCache.has(s.id)) return sigCache.get(s.id);
  const own = ((s.gloss || '') + ' ' + (s.example || '') + ' ' + (s.members || []).join(' ')).toLowerCase().split(/[^a-z]+/).filter(w => w && !STOP.has(w)).map(w => M.lemma(w));
  const hy = []; try { const ch = L.chain(s.id, 5).slice(1); for (const id of ch) { const r = L.synRow(id); if (!r) continue; for (const m of r.members) for (const w of String(m).toLowerCase().split(/[^a-z]+/)) if (w && !STOP.has(w) && !GENERIC.has(w)) hy.push(M.lemma(w)); } } catch (e) { /* hypernym chain unavailable */ }
  const sig = { own: new Set(own), hy: new Set(hy), bag: bag(own.concat(hy)) }; sigCache.set(s.id, sig); return sig;
}
function wsd(tokens, i, win = WSDW.win) {
  const t = tokens[i], pos = posKey(t.pos); if (!pos) return null; const cands = L.senses(t.lemma, pos); if (!cands.length) return null; if (cands.length === 1) return { sense: cands[0], score: 1, margin: 1, candidates: 1 };
  concepts(); const ctx = []; for (let k = Math.max(0, i - win); k < Math.min(tokens.length, i + win + 1); k++) if (k !== i && tokens[k].type === 'word' && !STOP.has(tokens[k].lc)) ctx.push(tokens[k].lemma);
  const cset = new Set(ctx), cv = bag(ctx); const scored = cands.map((s, r) => {
    const sg = signature(s); let ov = 0, ovh = 0; for (const w of cset) { if (sg.own.has(w)) ov += idf(w); if (sg.hy.has(w)) ovh += idf(w); }
    const sim = cv.n && sg.bag.n ? cos(cv.vec, sg.bag.vec) : 0; const prior = 1 / (1 + r * 0.9); const hits = CIDX.syn.get(s.id) || []; let cb = 0; for (const h of hits) { for (const k of ctx) { const e = CIDX.lem.get(k + '#n') || CIDX.lem.get(k + '#v') || CIDX.lem.get(k + '#a'); if (e && e.some(x => x.c !== h.c && x.seed)) { cb += 0.1; break; } } }
    return { s, score: WSDW.prior * prior + WSDW.ov * Math.min(ov, WSDW.cap) + WSDW.hyper * Math.min(ovh, WSDW.cap) + WSDW.vec * Math.max(0, sim) + cb };
  }); scored.sort((a, b) => b.score - a.score); return { sense: scored[0].s, score: scored[0].score, margin: scored[0].score - scored[1].score, candidates: cands.length };
}
// ---------- concept spotting ----------
/** Finds concepts in tagged tokens. Seeds fire directly; WordNet-expanded members fire only if WSD picks a member synset. Negation is read from the grammar layer. */
function spotTokens(tokens) {
  concepts(); const hits = [], used = new Array(tokens.length).fill(false); const lem = tokens.map(t => t.lemma || t.lc);
  for (let i = 0; i < tokens.length; i++) { // phrases (longest first)
    const list = CIDX.phr.get(lem[i]); if (!list) continue;
    for (const p of list) { let ok = true; for (let k = 0; k < p.ws.length; k++) { const tk = tokens[i + k]; if (!tk || (lem[i + k] !== p.ws[k] && tk.lc !== p.ws[k])) { ok = false; break; } } if (ok) { hits.push({ concept: p.c, text: tokens.slice(i, i + p.ws.length).map(x => x.t).join(' '), s: i, e: i + p.ws.length, weight: 1, via: 'phrase' }); for (let k = 0; k < p.ws.length; k++) used[i + k] = true; break; } }
  }
  for (let i = 0; i < tokens.length; i++) {
    if (used[i]) continue; const t = tokens[i]; const pos = posKey(t.pos); if (!pos || STOP.has(t.lc)) continue; const keys = [t.lemma + '#' + pos]; if (t.lc !== t.lemma) keys.push(t.lc + '#' + pos);
    let list = null; for (const k of keys) { const l = CIDX.lem.get(k); if (l) { list = l; break; } } if (!list && pos === 'v' && t.pos === 'N') list = null;
    if (!list) continue; let sense; const seeds = list.filter(x => x.seed);
    for (const x of seeds) hits.push({ concept: x.c, text: t.t, s: i, e: i + 1, weight: 1, via: 'seed' });
    const exp = list.filter(x => !x.seed && !seeds.some(s => s.c === x.c)); if (exp.length) {
      const w = wsd(tokens, i); if (!w) continue; const n = L.senses(t.lemma, pos).length; if (n > 4) continue; const sh = CIDX.syn.get(w.sense.id) || [];
      for (const x of exp) if (sh.some(h => h.c === x.c) && w.sense.rank <= 1) hits.push({ concept: x.c, text: t.t, s: i, e: i + 1, weight: +(0.5 * x.w).toFixed(2), via: 'wordnet' });
    }
  }
  const best = new Map(); for (const h of hits) { const k = h.concept + ':' + h.s; if (!best.has(k) || best.get(k).weight < h.weight) best.set(k, h); } return [...best.values()].sort((a, b) => a.s - b.s);
}
// ---------- intent frames ----------
const TRANSFER_V = new Set('send share give provide tell forward reply enter submit confirm verify read supply disclose reveal type input key post text whatsapp drop dictate'.split(' '));
const NEED = /^(?:need|require|must|have to|has to|should|ought|want|required|necessary|needed|compulsory|mandatory|urgent)/;
const FEE_N = new Set('fee charge fees charges registration clearance processing activation delivery insurance customs tax levy deposit advance commitment stamp duty'.split(' '));
const STRICT_PAY = new Set('pay transfer remit deposit wire settle fund donate recharge refund reimburse disburse'.split(' '));
const AMBIG_SECRET = new Set(['key', 'code', 'token', 'answer', 'secret', 'word']);
const NOT_SECRET = new Set(['certificate', 'certification', 'mystery', 'enigma', 'closed book', 'parole', 'countersign', 'arcanum']);
const SECRET_MOD = new Set('verification security secret private access login activation confirmation authentication recovery reset one-time otp digit pass sms atm card transaction'.split(' '));
const SECRET_CTX = /\b(?:otp|verify|verification|account|bank|login|log in|confirm|sms|received|bvn|pin|password|card|atm|transaction|wallet|reset|authenticate)\b/i;
const STRONG_INST = new Set('install download remote anydesk teamviewer apk sideload macro'.split(' '));
const DIGITAL_OBJ = new Set('link url website site portal page app application online here below button form attachment download login'.split(' '));
const FIRST = new Set(['i', 'we', 'me', 'us', 'my', 'our']);
function clauseDirective(c) {
  if (c.mood === 'imperative') return 'imperative'; if (c.mood === 'interrogative' && c.predicate && (c.predicate.modal || /^(?:can|could|will|would)/.test((c.text.split(/\s+/)[0] || '').toLowerCase()))) return 'question-request';
  const t = c.text.toLowerCase(); if (/\b(?:need|needs|required?|must|have to|has to|kindly|please|abeg|oya|make you|make una|you should|you are to|you will need)\b/.test(t)) return 'need'; if (c.predicate && c.predicate.modal && /^(?:must|should|shall|will)$/.test(c.predicate.modal) && c.subjectPronoun === 'you') return 'need'; return null;
}
/** Derives dialogue acts/frames from grammar analysis + concept hits. Each frame: {act, polarity, conditional, evidence, concepts, addressedTo, confidence}. */
function frames(analysis) {
  const out = []; for (const sent of analysis.sentences) {
    const hits = spotTokens(sent.tokens); const tt = sent.tokens;
    let carry = null; const recent = analysis._recent = analysis._recent || [];
    for (const c of sent.clauses) {
      const ch = hits.filter(h => h.s >= c.s && h.e <= c.e), has = n => ch.filter(h => h.concept === n), pick = n => has(n)[0];
      const neg = c.negation.length > 0 || (c.predicate && c.predicate.negated); let dir = clauseDirective(c); const joined = carry && /^(?:and|or)$/.test(c.marker || '') && !(c.predicate && (TRANSFER_V.has(c.verb) || STRICT_PAY.has(c.verb))); if (joined && !dir) dir = carry.dir; const sub = c.subjectPronoun; const firstPerson = sub && FIRST.has(sub);
      const verbLem = c.verb || ''; const text = c.text; const ev = h => h.text; const base = { clause: c.text, conditional: c.conditional || c.dependent && /^(?:if|unless|once|when)$/.test(c.marker || ''), negated: !!neg, directive: dir };
      const add = (act, concepts, conf, extra) => out.push(Object.assign({ act, concepts, evidence: concepts.map(ev), confidence: +conf.toFixed(2) }, base, extra || {}));
      const PRO_OBJ = tt.slice(c.s, c.e).some(t => /^(?:it|them|this|that|these|those|the same)$/.test(t.lc) && t.pos === 'O'); const refd = PRO_OBJ && !has('SECRET_CREDENTIAL').length && !has('MONEY').length && !has('IDENTITY_DATA').length ? recent.slice(-1)[0] : null;
      const objSecret = (refd && refd.c === 'SECRET_CREDENTIAL' ? [{ concept: 'SECRET_CREDENTIAL', text: refd.text + ' (it)', s: c.s, e: c.s + 1, weight: 0.8, via: 'coref' }] : []).concat(has('SECRET_CREDENTIAL')).filter(h => { const t = tt[h.s]; if (h.e - h.s === 1 && NOT_SECRET.has(t.lemma) && !SECRET_CTX.test(sent.text)) return false; if (h.via !== 'seed' || h.e - h.s > 1 || !AMBIG_SECRET.has(t.lemma)) return true; const pv = tt[h.s - 1]; return !!(pv && SECRET_MOD.has(pv.lc)) || (pv && /^(?:your|ur|yr|the|ur)$/.test(pv.lc) && SECRET_CTX.test(sent.text)) || SECRET_CTX.test(c.text) && !/\b(?:car|door|house|room|office|gate|drop|locker|shop|apartment|flat|hostel)\b/i.test(sent.text); }), objId = has('IDENTITY_DATA'), objMoney = has('MONEY'), payV = has('PAY'), verV = has('VERIFY'), clickV = has('CLICK_OPEN'), instV = has('INSTALL_ACCESS').filter(h => h.via === 'phrase' || STRONG_INST.has(tt[h.s].lemma)), moveV = has('CONTACT_MOVE');
      const cverbs = tt.slice(c.s, c.e).filter(t => t.pos === 'V').map(t => t.lemma); const xfer = TRANSFER_V.has(verbLem) || cverbs.some(v => TRANSFER_V.has(v)) || ch.some(h => TRANSFER_V.has(tt[h.s].lemma)) || (joined && carry.xfer);
      const addressedAtYou = !firstPerson || /\bme\b|\bus\b/.test(text.toLowerCase()) && dir;
      for (const h of ch) if (['SECRET_CREDENTIAL', 'MONEY', 'IDENTITY_DATA'].includes(h.concept)) recent.push({ c: h.concept, text: h.text }); if (recent.length > 4) recent.shift();
      if (c.predicate) carry = { dir: c.mood === 'imperative' ? 'imperative' : dir, xfer };
      // secrets: request vs warning (negated imperative or WARN_SECURITY context)
      if (objSecret.length && (xfer || verV.length) && !(firstPerson && !dir && !/\b(?:send|give|tell|share)\s+(?:me|us)\b/i.test(text))) {
        const warn = neg || has('WARN_SECURITY').length || (/^(?:never|don't|do not|dont|do n't|beware|careful|avoid|no one|nobody|please do not|kindly do not)\b/i.test(text.replace(/^[^a-z]+/i, '')) || /\b(?:with|to) (?:anyone|anybody|no one|nobody)\b/i.test(text)) && c.mood === 'imperative';
        if (warn) add('WARN_SECURITY', [objSecret[0], ...has('WARN_SECURITY')], 0.8, { polarity: 'protective' });
        else if (dir || c.predicate && c.predicate.voice === 'passive' && /\b(?:required|needed|requested)\b/i.test(text) || /\bneed|require|provide|supply\b/i.test(text)) add('REQUEST_SECRET', [objSecret[0], ...(xfer ? [] : verV.slice(0, 1))], dir ? 0.9 : 0.7, { polarity: 'demand' });
        else if (c.mood === 'declarative' && /\b(?:send|sent|share|shared|gave|give|provided)\b/i.test(text) && firstPerson) add('INFORM_TRANSACTION', [objSecret[0]], 0.4, { polarity: 'disclosure-by-speaker' });
      } else if (objSecret.length && has('WARN_SECURITY').length) add('WARN_SECURITY', [objSecret[0]], 0.7, { polarity: 'protective' });
      if (objId.length && (xfer || verV.length) && dir && !neg) add('REQUEST_PERSONAL_DATA', [objId[0]], 0.8, { polarity: 'demand' });
      // payments / fees
      const moneyTok = objMoney.length || tt.slice(c.s, c.e).some(t => t.type === 'money' || /^(?:naira|ngn|dollars?|usd|k|cedis|pounds?)$/.test(t.lc)); const strictPay = payV.some(h => STRICT_PAY.has(tt[h.s].lemma)) || cverbs.some(v => STRICT_PAY.has(v));
      if (((strictPay) || (payV.length && moneyTok) || (xfer && moneyTok)) && !(objSecret.length && !moneyTok) && (dir || /\b(?:need|required|pay|must)\b/i.test(text)) && !neg && !(firstPerson && !dir)) { const fee = tt.slice(c.s, c.e).some(t => FEE_N.has(t.lemma) || FEE_N.has(t.lc)) || ch.some(h => /fee|charge/.test(h.text)); add(fee ? 'REQUEST_FEE_FIRST' : 'REQUEST_PAYMENT', [...(payV.slice(0, 1)), ...objMoney.slice(0, 1)], dir ? 0.85 : 0.65, { polarity: 'demand' }); }
      else if (strictPay && c.conditional && neg) add('REQUEST_PAYMENT', payV.slice(0, 1).concat(objMoney.slice(0, 1)), 0.7, { polarity: 'implied-by-condition' });
      const digital = tt.slice(c.s, c.e).some(t => t.type === 'url' || DIGITAL_OBJ.has(t.lemma)) || tt.slice(c.s, Math.min(tt.length, c.e + 3)).some(t => t.type === 'url') || clickV.some(h => /^(?:click|tap|download|log ?in|sign ?in|login|press)/.test(tt[h.s].lemma));
      if (clickV.length && digital && !neg && (dir || /\b(?:click|tap|open|visit|follow|login|log in|sign in)\b/i.test(text)) && !firstPerson) add('REQUEST_CLICK', clickV.slice(0, 1), dir ? 0.85 : 0.6, { polarity: 'demand' });
      if (instV.length && !neg && (dir || NEED.test(text)) && !firstPerson) add('REQUEST_INSTALL_ACCESS', instV.slice(0, 1), 0.8, { polarity: 'demand' });
      if (moveV.length && !neg && (dir || /\b(?:let'?s|lets|chat|talk|message|dm|text|contact|reach)\b/i.test(text))) add('REQUEST_CHANNEL_SWITCH', moveV.slice(0, 1), 0.7, { polarity: 'demand' });
      if (verV.length && !objSecret.length && !neg && dir && !firstPerson) add('REQUEST_CONFIRMATION', verV.slice(0, 1), 0.6, { polarity: 'demand' });
      // claims & pressure (not when negated, not when the whole clause is a protective warning)
      const claimOK = !neg && !firstPerson || firstPerson && /\b(?:my|i won|i have|i am|i'm)\b/i.test(text) && false;
      if (has('BLOCKED').length && has('ACCOUNT').length || has('BLOCKED').length && /\b(?:your|ur|yr|card|wallet|sim|line|number)\b/i.test(text) || has('PROBLEM_CLAIM').length && has('ACCOUNT').length) { if (!neg) add('CLAIM_ACCOUNT_PROBLEM', [...has('BLOCKED').slice(0, 1), ...has('PROBLEM_CLAIM').slice(0, 1), ...has('ACCOUNT').slice(0, 1)], 0.75, { polarity: 'claim' }); }
      if (has('PRIZE_WIN').length && !neg) add('CLAIM_PRIZE_WIN', has('PRIZE_WIN').slice(0, 2), 0.75, { polarity: 'claim' });
      if (has('AUTHORITY').length) add('CLAIM_AUTHORITY', has('AUTHORITY').slice(0, 1), 0.5, { polarity: 'claim' });
      if (has('DELIVERY').length && (has('PROBLEM_CLAIM').length || has('BLOCKED').length || /\b(?:fail|failed|held|hold|pending|unable|could not|couldn't|reschedule|redeliver)\b/i.test(text))) add('CLAIM_DELIVERY_PROBLEM', has('DELIVERY').slice(0, 1), 0.7, { polarity: 'claim' });
      if (has('OFFER_RETURN').length && !neg) add('OFFER_RETURN', has('OFFER_RETURN').slice(0, 2), 0.7, { polarity: 'offer' });
      if (has('OFFER_JOB').length && !neg && !has('INFORM_TXN').length) add('OFFER_JOB', has('OFFER_JOB').slice(0, 1), 0.65, { polarity: 'offer' });
      if (has('THREAT').length || (c.conditional && /\b(?:will|would)\b/.test(text) && has('BLOCKED').length)) add('THREAT', (has('THREAT').length ? has('THREAT') : has('BLOCKED')).slice(0, 2), 0.7, { polarity: 'pressure' });
      if (has('URGENCY').length && !neg || sent.temporal.soonestHours !== null && sent.temporal.soonestHours <= 24 && sent.temporal.hasDeadline && b2(c, sent)) add('URGENCY', has('URGENCY').length ? has('URGENCY').slice(0, 1) : [], 0.6, { polarity: 'pressure', deadlineHours: sent.temporal.soonestHours });
      if (has('SECRECY').length && !neg) add('SECRECY', has('SECRECY').slice(0, 1), 0.7, { polarity: 'pressure' });
      const symp = has('SYMPATHY').filter(h => !/^(?:please|pls|plz|kindly|help|thanks|thank)$/.test(tt[h.s].lemma));
      if (symp.length && !neg) add('SYMPATHY', symp.slice(0, 1), 0.4, { polarity: 'pressure' });
      if (has('INFORM_TXN').length && !dir) add('INFORM_TRANSACTION', has('INFORM_TXN').slice(0, 1), 0.5, { polarity: 'inform' });
      if (has('SCHEDULE_MEET').length && !has('DELIVERY').length) add('INVITE_MEETING', has('SCHEDULE_MEET').slice(0, 1), 0.5, { polarity: 'benign' });
      if (has('WARN_SECURITY').length && !objSecret.length && !c.conditional && !has('THREAT').length && !has('BLOCKED').length) add('WARN_SECURITY', has('WARN_SECURITY').slice(0, 1), 0.55, { polarity: 'protective' });
    }
  }
  // de-duplicate (same act in the same clause keeps the highest confidence)
  const m = new Map(); for (const f of out) { const k = f.act + '|' + f.clause; if (!m.has(k) || m.get(k).confidence < f.confidence) m.set(k, f); } return [...m.values()];
}
const b2 = (c, sent) => c.s === 0 || c.dependent || /\b(?:within|before|by|until)\b/i.test(c.text);
/** Full semantic analysis of a message (call after spell.repair if desired). */
function understand(text) {
  const analysis = S.analyze(text), fr = frames(analysis), acts = {}; for (const f of fr) if (!acts[f.act] || acts[f.act] < f.confidence) acts[f.act] = f.confidence;
  const sums = analysis.sentences.map(s => ({ text: s.text, concepts: spotTokens(s.tokens) })); return { analysis, frames: fr, acts, concepts: sums };
}
module.exports = { WSDW, vec, wordSim, similarity, nearest, bag, concepts, wsd, spotTokens, frames, understand, loadVectors };
