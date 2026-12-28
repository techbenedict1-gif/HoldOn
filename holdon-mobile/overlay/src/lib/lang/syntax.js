/* Grammar layer: contextual part-of-speech tagging, phrase chunking, clauses, voice, tense, negation, mood, conditionals, temporal expressions,
   dependency-style relations and a small grammar checker.
   HOW IT WORKS (and its limits): a Viterbi tagger over lexicon candidates (Open English WordNet word classes, sense-count priors, closed-class lists, suffix and
   morphology evidence) with hand-set transition weights for English phrase structure. It is NOT trained on a treebank (none could be downloaded), so it is
   rule-based. Tagging accuracy has NOT been measured against a gold treebank (none was available offline); it is covered only by the behavioural tests in tests/lang/lang.test.js. It handles ordinary
   English, Nigerian English and light Pidgin; it does not parse long nested sentences reliably and it does not understand Hausa, Yoruba or Igbo grammar. */
const L = require('./lexicon'), M = require('./morph'), T = require('./tokenize'), Lo = require('./local');
const CL = require('./data/closed.json'); const MASK = L.MASK;
const TAGS = ['NOUN', 'PROPN', 'VERB', 'AUX', 'MODAL', 'ADJ', 'ADV', 'PRON', 'DET', 'ADP', 'CCONJ', 'SCONJ', 'NUM', 'INTJ', 'PART', 'PUNCT', 'SYM'];
const SHORTTAG = { NOUN: 'N', PROPN: 'P', VERB: 'V', AUX: 'X', MODAL: 'M', ADJ: 'J', ADV: 'R', PRON: 'O', DET: 'D', ADP: 'A', CCONJ: 'C', SCONJ: 'S', NUM: 'U', INTJ: 'I', PART: 'T', PUNCT: 'W', SYM: 'Y' };
const ST = (() => { const o = {}; for (const k in SHORTTAG) o[SHORTTAG[k]] = k; return o; })();
const TR = { // successor probabilities by previous tag (short codes); anything unlisted gets 0.01
  '^': 'D.15 O.2 N.1 P.1 V.15 R.1 I.1 S.05 X.06 A.05 J.03 U.03 W.02 M.02 Y.03',
  D: 'N.5 J.33 U.05 R.03 P.03 V.01 O.01', J: 'N.55 J.15 C.08 A.05 W.05 V.03 R.02 T.02 U.01',
  N: 'V.2 X.12 M.06 A.2 N.1 C.08 W.1 S.04 O.02 R.03 J.01 D.01 T.01', P: 'V.22 X.1 M.05 A.15 N.08 P.1 C.07 W.1 S.03 R.03 O.02',
  O: 'V.33 X.2 M.12 R.06 A.05 C.04 W.05 O.02 T.02 S.02', V: 'D.2 N.08 O.1 A.2 R.1 J.06 T.05 C.05 W.06 S.04 V.03 U.04 P.05 X.01 Y.02',
  X: 'V.38 R.12 J.12 T.1 N.04 D.05 O.05 U.02 A.02 P.02', M: 'V.6 R.15 T.1 X.08 O.01', R: 'V.22 J.18 R.1 A.1 W.08 D.05 N.04 C.04 X.05 M.03 S.02 O.02 T.02 U.02 P.02',
  A: 'D.33 N.22 O.12 J.08 U.08 P.07 V.03 A.02 Y.03', C: 'N.12 V.15 O.15 D.12 J.08 R.08 P.06 X.05 M.04 A.04 U.03 S.02 W.01', S: 'O.33 D.15 N.15 P.08 V.06 X.05 J.02 R.04 M.03 U.02',
  U: 'N.55 J.1 A.08 W.06 U.04 C.04 V.03 Y.02', T: 'V.8 R.06 J.03 N.02', I: 'W.5 O.1 V.05 D.05', W: 'D.12 O.15 N.1 P.1 V.12 R.08 S.1 C.1 I.05 A.05 J.03 X.03 M.01 U.03 Y.03', Y: 'W.2 V.1 A.1 N.1 C.1 O.1'
};
const TRANS = {}; for (const k in TR) { TRANS[k] = {}; for (const p of TR[k].split(' ')) TRANS[k][p[0]] = Math.log(+p.slice(1)); }
const trans = (a, b) => (TRANS[a] && TRANS[a][b] !== undefined) ? TRANS[a][b] : Math.log(0.01);
const AMBIG = { that: ['D', 'S', 'O'], to: ['T', 'A'], for: ['A', 'S'], so: ['R', 'C', 'S'], like: ['A', 'V', 'J'], but: ['C', 'A'], before: ['A', 'S', 'R'], after: ['A', 'S', 'R'], since: ['A', 'S', 'R'], until: ['A', 'S'], as: ['A', 'S', 'R'], her: ['D', 'O'], one: ['U', 'O', 'N'], what: ['D', 'O'], which: ['D', 'O'], please: ['I', 'R', 'V'], well: ['R', 'J', 'I', 'N'], will: ['M', 'N', 'V'], can: ['M', 'N', 'V'], may: ['M', 'N'], do: ['X', 'V'], does: ['X', 'V'], did: ['X', 'V'], have: ['X', 'V'], has: ['X', 'V'], had: ['X', 'V'], be: ['X', 'V'], is: ['X', 'V'], are: ['X', 'V'], was: ['X', 'V'], were: ['X', 'V'], been: ['X', 'V'], being: ['X', 'V'], am: ['X', 'V'], no: ['D', 'I', 'R'], all: ['D', 'O', 'R'], some: ['D', 'O'], any: ['D', 'O'], more: ['D', 'R', 'O'], most: ['D', 'R', 'O'], this: ['D', 'O'], these: ['D', 'O'], those: ['D', 'O'], both: ['D', 'O', 'C'], each: ['D', 'O'], another: ['D', 'O'], other: ['D', 'J', 'O'], not: ['T'], 'n\'t': ['T'], out: ['R', 'A', 'T'], up: ['R', 'A', 'T'], off: ['R', 'A', 'T'], down: ['R', 'A'], yet: ['R', 'C'], only: ['R', 'J'], just: ['R', 'J'], even: ['R', 'J'], still: ['R', 'J'], right: ['R', 'J', 'N'], kindly: ['R', 'J'], now: ['R'], then: ['R', 'J'], once: ['R', 'S'], where: ['R', 'S'], when: ['R', 'S'], while: ['S', 'N'], if: ['S'], unless: ['S'], because: ['S'], though: ['S', 'R'], although: ['S'], whether: ['S'], and: ['C'], or: ['C'], nor: ['C'] };
const POSSDET = new Set('my your his her its our their whose'.split(' '));
const SUFFIX = [[/(?:tion|sion|ment|ness|ity|ance|ence|ship|hood|ism|ist|ery|age)s?$/, 'N'], [/(?:ous|ful|able|ible|ive|ical|less|ish|al|ic)$/, 'J'], [/ly$/, 'R'], [/(?:ize|ise|ify|ate)s?$/, 'V'], [/(?:ing|ed)$/, 'V']];
const SENSE_PRIOR = pos => { const w = pos; return w; };
function candidates(tok, i, toks) {
  const w = tok.lc, raw = tok.t, out = [];
  const push = (tag, p, feat) => out.push({ tag, lp: Math.log(p), feat: feat || '' });
  if (tok.type === 'punct' || tok.type === 'emoji') { push('W', 1); return out; }
  if (tok.type === 'url' || tok.type === 'email' || tok.type === 'mention') { push('Y', 1); return out; }
  if (tok.type === 'num' || tok.type === 'money' || tok.type === 'phone' || tok.type === 'time') { push('U', 0.9); push('N', 0.1); return out; }
  const m = L.mask(w), lem = M.lemmatize(w), sentStart = i === 0 || /^[.!?\n]$/.test((toks[i - 1] || {}).t || ''); let any = false;
  const A = AMBIG[w];
  if (A) { A.forEach((t, k) => push(t, k === 0 ? 0.6 : 0.3 / k, w === 'her' && t === 'D' ? 'poss' : '')); any = true; }
  else {
    if (m & MASK.det) { push('D', 0.9); any = true; } if (m & MASK.prep) { push('A', 0.85); any = true; } if (m & MASK.pron) { push('O', POSSDET.has(w) ? 0.05 : 0.9); if (POSSDET.has(w)) push('D', 0.9, 'poss'); any = true; }
    if (m & MASK.conj) { push(CL.conj_coord.includes(w) ? 'C' : 'S', 0.9); any = true; } if (m & MASK.aux) { push('X', 0.6); push('V', 0.3); any = true; } if (m & MASK.modal) { push('M', 0.95); any = true; }
    if (m & MASK.interj) { push('I', 0.6); any = true; } if (m & MASK.num && !(m & (MASK.n | MASK.a))) { push('U', 0.9); any = true; } if (m & MASK.wh) { push('O', 0.6); push('D', 0.3); any = true; }
  }
  if (!any || (m & (MASK.n | MASK.v | MASK.a | MASK.r))) {
    const n = L.senses(w, 'n').length, v = L.senses(w, 'v').length, a = L.senses(w, 'a').length, r = L.senses(w, 'r').length, tot = n + v + a + r;
    const share = (c, bit) => !(m & bit) ? 0 : tot ? Math.max(0.05, c / tot) : 0.3; const open = [];
    const ls = lem.filter(l => l.feat !== 'unknown');
    for (const l of ls) {
      if (l.pos === 'n' && (l.feat === 'plural' || l.feat === 'base')) open.push(['N', (tot ? Math.max(0.1, n / tot) : 0.5) * (l.feat === 'plural' ? 1.2 : 1), l.feat === 'plural' ? 'plural' : 'sg']);
      if (l.pos === 'v') open.push(['V', (tot ? Math.max(0.1, v / tot) : 0.5) * (l.feat === 'base' ? 1 : 1.3), l.feat]);
      if (l.pos === 'a') open.push(['J', (tot ? Math.max(0.1, a / tot) : 0.5), l.feat === 'comp' ? 'comp' : l.feat === 'sup' ? 'sup' : '']);
      if (l.pos === 'r' || l.feat === 'adverb') open.push(['R', 0.5, '']);
      if (l.feat === 'ing' || l.feat === 'past' || l.feat === 'past/pp' || l.feat === 'pp') { open.push(['J', 0.2, 'participle']); if (l.feat === 'ing') open.push(['N', 0.15, 'gerund']); }
    }
    if (m & MASK.a && !open.some(o => o[0] === 'J')) open.push(['J', share(a, MASK.a), '']); if (m & MASK.r && !open.some(o => o[0] === 'R')) open.push(['R', Math.max(0.15, share(r, MASK.r)), '']);
    if (m & MASK.n && !open.some(o => o[0] === 'N')) open.push(['N', share(n, MASK.n), 'sg']); if (m & MASK.v && !open.some(o => o[0] === 'V')) open.push(['V', share(v, MASK.v), 'base']);
    const seen = new Map(); for (const o of open) { const k = o[0] + o[2]; if (!seen.has(k) || seen.get(k)[1] < o[1]) seen.set(k, o); }
    const mult = any ? 0.15 : 1; for (const o of seen.values()) push(o[0], Math.min(0.95, o[1]) * mult, o[2]);
    if (m & MASK.proper || /^[A-Z]/.test(raw) && !sentStart) push('P', /^[A-Z]/.test(raw) && !sentStart ? 0.7 : 0.15);
  }
  if (!out.length) {
    if (/^[A-Z]/.test(raw) && !sentStart || /^[A-Z]{2,}$/.test(raw)) push('P', 0.8), push('N', 0.2); else { let sf = null; for (const [re, t] of SUFFIX) if (re.test(w)) { sf = t; break; } if (sf) { push(sf, 0.6); push('N', 0.25); } else { push('N', 0.55); push('V', 0.2); push('J', 0.15); push('P', 0.1); } }
  }
  return out;
}
function viterbi(toks) {
  const n = toks.length; if (!n) return []; const cands = toks.map((t, i) => candidates(t, i, toks)); let prev = null; const back = [];
  for (let i = 0; i < n; i++) {
    const cur = cands[i].map((c, k) => {
      let best = -1e9, bi = -1; const lead = prev ? prev : [{ tag: '^', sc: 0 }];
      lead.forEach((p, pk) => { const s = p.sc + trans(p.tag, c.tag) + (c.feat === 'poss' ? 0 : 0); if (s > best) { best = s; bi = pk; } });
      return { tag: c.tag, feat: c.feat, sc: best + c.lp * 1.3, bp: bi };
    });
    back.push(cur); prev = cur;
  }
  let k = prev.reduce((b, c, idx) => c.sc > prev[b].sc ? idx : b, 0); const res = new Array(n);
  for (let i = n - 1; i >= 0; i--) { res[i] = back[i][k]; k = back[i][k].bp; }
  return res.map(r => ({ tag: r.tag, feat: r.feat }));
}
const NEG = new Set(['not', 'never', 'no', 'none', 'nobody', 'nothing', 'nowhere', 'neither', 'nor', 'cannot', 'without', 'hardly', 'barely', "n't", 'nah', 'nope']);
const SUBORD = new Set('if unless because since although though while whereas when whenever once until before after as that whether so provided lest'.split(' '));
const REL = new Set(['which', 'who', 'whom', 'whose', 'that', 'wey']);
const COND = new Set(['if', 'unless', 'provided', 'otherwise', 'should', 'incase']);
const IMPMARK = new Set(['please', 'kindly', 'just', 'now', 'immediately', 'quickly', 'abeg', 'oya', 'make', 'always', 'never', 'do', "don't", 'dont']);
/** Tokenises (expanding contractions) and tags one sentence. */
function tagSentence(text) {
  const raw = T.tokenize(text), toks = [];
  for (const t of raw) { const c = t.type === 'word' ? T.expandContraction(t.t) : null; if (c) c.forEach((p, i) => toks.push({ t: i === 0 ? t.t.slice(0, Math.max(1, p.length)) : p, lc: p, s: t.s, e: t.e, type: 'word', from: t.t })); else toks.push(t); }
  const tags = viterbi(toks);
  // second pass: local repairs the transition table cannot express
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i].lc, prevT = i ? tags[i - 1].tag : '^', nextT = i + 1 < toks.length ? tags[i + 1].tag : '$';
    if (w === 'to') tags[i].tag = (nextT === 'V' || nextT === 'X' || nextT === 'R' && tags[i + 2] && tags[i + 2].tag === 'V') && nextT !== 'D' ? 'T' : 'A';
    if ((w === 'that') && tags[i].tag === 'S' && (prevT === '^' || prevT === 'W') && (nextT === 'X' || nextT === 'V')) tags[i].tag = 'O';
    if (tags[i].tag === 'X' && (nextT === 'D' || nextT === 'N' || nextT === 'O' || nextT === 'J') && /^(?:have|has|had|do|does|did)$/.test(w) && prevT !== 'T') tags[i].tag = 'V';
    if (/^(?:is|are|was|were|am|be|been|being)$/.test(w) && tags[i].tag === 'V' && (nextT === 'V' || nextT === 'R')) tags[i].tag = 'X';
  }
  for (let i = 0; i < toks.length; i++) { // C: sentence-initial verb-capable word read as noun/adj ("Reply with ...", "Send me ...")
    const w = toks[i].lc, startish = i === 0 || tags[i - 1].tag === 'W' && /^[.!?;:]$/.test(toks[i - 1].t);
    if (startish && (tags[i].tag === 'N' || tags[i].tag === 'J' || tags[i].tag === 'P') && toks[i].type === 'word' && (L.mask(w) & MASK.v) && i + 1 < toks.length && /^(?:with|to|me|us|your|ur|the|a|an|all|back|in|on|now|them|it|this|these|my|our|him|her|via|using|by|at|about|for)$/.test(toks[i + 1].lc) && !(L.mask(w) & MASK.det)) { tags[i].tag = 'V'; tags[i].feat = 'base'; }
    // B: a second finite "verb" after a noun inside a noun list with no subject/coordinator/subordinator in between is almost always a noun ("expiry date")
    if (tags[i].tag === 'V' && i > 0 && tags[i - 1].tag === 'N' && (L.mask(w) & MASK.n) && !/ing$|ed$/.test(w)) {
      let k = i - 1, sawVerb = false, blocked = false; while (k >= 0) { const tg = tags[k].tag; if (tg === 'V' || tg === 'X' || tg === 'M') { sawVerb = true; break; } if (tg === 'C' || tg === 'S' || (tg === 'O' && /^(?:i|you|he|she|it|we|they)$/.test(toks[k].lc)) || (tg === 'W' && /^[.!?;:]$/.test(toks[k].t))) { blocked = true; break; } k--; }
      if (sawVerb && !blocked) { tags[i].tag = 'N'; tags[i].feat = 'sg'; }
    }
  }
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i].lc; if (tags[i].tag !== 'J' && tags[i].tag !== 'V') continue;
    let k = i - 1; while (k >= 0 && (tags[k].tag === 'R' || toks[k].lc === 'not')) k--;
    if (k >= 0 && /^(?:is|are|am|was|were|be|been|being|get|gets|got|getting)$/.test(toks[k].lc) && M.lemmatize(w).some(l => l.pos === 'v' && /^(?:past|past\/pp|pp)$/.test(l.feat))) { tags[i].tag = 'V'; tags[i].feat = 'pp'; if (toks[k].lc === 'been' || toks[k].lc === 'be' || toks[k].lc === 'being') tags[k].tag = 'X'; }
    if (k >= 0 && /^(?:has|have|had|'ve|'s)$/.test(toks[k].lc) && M.lemmatize(w).some(l => l.pos === 'v' && /^(?:past|past\/pp|pp)$/.test(l.feat))) { tags[i].tag = 'V'; tags[i].feat = 'pp'; }
  }
  return toks.map((t, i) => ({ ...t, pos: ST[tags[i].tag] ? tags[i].tag : 'X', upos: ST[tags[i].tag], feat: tags[i].feat, lemma: ['N', 'V', 'J', 'R', 'X'].includes(tags[i].tag) ? M.lemma(t.lc) : t.lc, idx: i }));
}
// ---------- chunking ----------
function chunk(tt) {
  const chunks = []; let i = 0; const n = tt.length;
  while (i < n) {
    const t = tt[i];
    if (['D', 'J', 'N', 'P', 'U', 'O', 'Y'].includes(t.pos) && !(t.pos === 'O' && /^(?:who|whom|whose|which|what|that)$/.test(t.lc) && false)) {
      let j = i; if (t.pos === 'O' && !POSSDET.has(t.lc)) { j = i + 1; chunks.push({ type: 'NP', s: i, e: j, head: i }); i = j; continue; }
      while (j < n && ['D', 'J', 'N', 'P', 'U', 'Y'].includes(tt[j].pos) || (j < n && tt[j].pos === 'O' && POSSDET.has(tt[j].lc) && j === i)) { j++; if (j < n && tt[j].pos === 'C' && tt[j + 1] && tt[j + 1].pos === 'J' && tt[j - 1].pos === 'J') j += 2; }
      let h = j - 1; while (h > i && !['N', 'P', 'U', 'Y'].includes(tt[h].pos)) h--; if (j > i) { chunks.push({ type: 'NP', s: i, e: j, head: h }); i = j; continue; }
    }
    if (['X', 'M', 'V', 'T'].includes(t.pos) || (t.pos === 'R' && tt.slice(i, i + 3).some(x => ['V', 'X', 'M'].includes(x.pos)) && i > 0 && ['O', 'N', 'P', 'W'].includes(tt[i - 1].pos) && false)) {
      let j = i, head = -1; while (j < n && (['X', 'M', 'V', 'T', 'R'].includes(tt[j].pos) || tt[j].lc === 'not')) { if (['V'].includes(tt[j].pos) || (tt[j].pos === 'X' && j + 1 >= n)) head = j; else if (tt[j].pos === 'X' && head < 0) head = j; j++; if (tt[j] && tt[j].pos === 'V' && tt[j - 1].pos === 'V' && !/ing$/.test(tt[j].lc)) { break; } }
      if (head < 0) head = j - 1; while (j > i && tt[j - 1].pos === 'R' && head < j - 1 && !(j < n && ['V'].includes(tt[j].pos))) j--; chunks.push({ type: 'VP', s: i, e: j, head: Math.max(head, i) }); i = j; continue;
    }
    if (t.pos === 'A') { let j = i + 1; chunks.push({ type: 'PP', s: i, e: i + 1, head: i }); i = j; continue; }
    if (t.pos === 'R') { chunks.push({ type: 'ADVP', s: i, e: i + 1, head: i }); i++; continue; }
    if (t.pos === 'S' || t.pos === 'C') { chunks.push({ type: t.pos === 'S' ? 'SBAR' : 'CC', s: i, e: i + 1, head: i }); i++; continue; }
    chunks.push({ type: t.pos === 'W' ? 'PUNCT' : 'OTHER', s: i, e: i + 1, head: i }); i++;
  }
  // attach PP objects
  for (let k = 0; k < chunks.length - 1; k++) if (chunks[k].type === 'PP' && chunks[k + 1].type === 'NP') { chunks[k].obj = k + 1; }
  return chunks;
}
const textOf = (tt, c) => tt.slice(c.s, c.e).map(x => x.t).join(' ');
const headLemma = (tt, c) => tt[c.head] ? tt[c.head].lemma : '';
// ---------- temporal expressions ----------
const UNIT = { second: 1 / 3600, sec: 1 / 3600, minute: 1 / 60, min: 1 / 60, hour: 1, hr: 1, day: 24, week: 168, month: 720, year: 8760 };
const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-eight': 48, fortyeight: 48, seventy: 70, 'seventy-two': 72, seventytwo: 72 };
const DAYS = 'monday tuesday wednesday thursday friday saturday sunday'.split(' '), MONTHS = 'january february march april may june july august september october november december'.split(' ');
function temporal(text) {
  const s = String(text).toLowerCase(), out = []; let m; const add = (kind, t, hrs, extra) => out.push(Object.assign({ kind, text: t, hours: hrs }, extra));
  const re1 = /\b(within|in|after|for|next|last|past|over)\s+(?:the\s+)?(?:next\s+)?(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|forty|forty-eight|seventy-two)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?)\b/g;
  while ((m = re1.exec(s))) { const n = /^\d+$/.test(m[2]) ? +m[2] : NUMW[m[2]]; const u = UNIT[m[3].replace(/s$/, '')]; if (n && u) add(m[1] === 'within' ? 'deadline' : m[1] === 'in' ? 'relative-future' : 'duration', m[0], n * u, { preposition: m[1] }); }
  const re2 = /\b(?:before|by|until|till|on|this)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday|midnight|noon|tonight|today|tomorrow|end of (?:the )?(?:day|week|month)|eod|cob)\b/g;
  while ((m = re2.exec(s))) add(/^(?:before|by|until|till)/.test(m[0]) ? 'deadline' : 'point', m[0], /tonight|midnight|today|eod|cob|noon/.test(m[1]) ? 12 : /tomorrow/.test(m[1]) ? 24 : null);
  const re3 = /\b(now|immediately|right now|right away|asap|at once|instantly|today|tonight|tomorrow|yesterday|soon|later|sharp sharp|quick quick|this minute|this evening|this morning|this afternoon|last night)\b/g;
  while ((m = re3.exec(s))) add('relative', m[0], /now|immediately|right away|asap|at once|instantly|sharp|quick|this minute/.test(m[1]) ? 0 : /today|tonight|this/.test(m[1]) ? 12 : /tomorrow/.test(m[1]) ? 24 : null);
  const re4 = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+(\d{4}))?\b|\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g;
  while ((m = re4.exec(s))) add('date', m[0], null);
  const re5 = /\b(\d{1,2}(?::\d{2})?\s?(?:am|pm)|\d{1,2}:\d{2})\b/g; while ((m = re5.exec(s))) add('clock', m[0], null);
  const re6 = /\b(every|each)\s+(day|week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday|hour)\b|\b(daily|weekly|monthly|yearly|annually)\b/g; while ((m = re6.exec(s))) add('recurring', m[0], null);
  const dl = out.filter(o => o.hours !== null && o.hours !== undefined && ['deadline', 'relative', 'relative-future', 'point'].includes(o.kind)).map(o => o.hours);
  return { expressions: out, soonestHours: dl.length ? Math.min(...dl) : null, hasDeadline: out.some(o => o.kind === 'deadline') };
}
// ---------- clause analysis ----------
function classifyVerbGroup(tt, vp) {
  const w = tt.slice(vp.s, vp.e), lcs = w.map(x => x.lc), head = tt[vp.head]; const fv = w.find(x => x.pos === 'X' || x.pos === 'M' || x.pos === 'V'); const has = (re) => lcs.some(x => re.test(x));
  const aux = w.filter(x => x.pos === 'X' || x.pos === 'M'), main = w.filter(x => x.pos === 'V').pop() || head;
  const mainForm = main ? (main.feat || 'base') : 'base'; const hasBe = lcs.some(x => /^(?:is|are|am|was|were|be|been|being)$/.test(x)), hasHave = lcs.some(x => /^(?:has|have|had)$/.test(x));
  const mainPP = main && /^(?:past|past\/pp|pp)$/.test(mainForm) || (main && /(?:ed|en|wn|ne|nt|lt)$/.test(main.lc) && L.mask(main.lc) !== 0 && /^(?:past|past\/pp|pp)$/.test(M.lemmatize(main.lc)[0].feat));
  const passive = hasBe && mainPP && main && main.lc !== 'been' && main.lc !== 'being' && !/^(?:is|are|am|was|were|be)$/.test(main.lc);
  const modal = aux.find(x => x.pos === 'M'); let tense = 'present';
  if (has(/^(?:will|shall|'ll|wont|won't)$/) || (lcs.includes('going') && lcs.includes('to'))) tense = 'future'; else if (has(/^(?:was|were|did|had)$/) || (main && /^(?:past|past\/pp)$/.test(mainForm) && !hasHave && !hasBe)) tense = 'past'; else if (has(/^(?:would|could|might|should)$/)) tense = 'conditional/modal';
  const progressive = hasBe && main && /^ing$/.test(mainForm) || lcs.includes('been') && main && main.feat === 'ing', perfect = hasHave && (mainPP || lcs.includes('been'));
  const negated = lcs.some(x => NEG.has(x) || x === 'not');
  return { text: w.map(x => x.t).join(' '), lemma: main ? main.lemma : '', tense, voice: passive ? 'passive' : 'active', modal: modal ? modal.lc : null, progressive: !!progressive, perfect: !!perfect, negated, aspect: [perfect ? 'perfect' : null, progressive ? 'progressive' : null].filter(Boolean) };
}
/** Analyses one sentence. Returns tokens with tags, chunks, clauses (subject, predicate, objects, adjuncts), mood, voice, tense, negation, conditionals and temporal expressions. */
function analyzeSentence(text) {
  const tt = tagSentence(text), ch = chunk(tt), n = tt.length;
  const lcs = tt.map(t => t.lc);
  // split into clauses at subordinators, coordinators followed by a new subject/verb, relatives and punctuation
  const bounds = [0]; const vpIdx = ch.map((c, k) => c.type === 'VP' ? k : -1).filter(k => k >= 0);
  for (let i = 1; i < n; i++) {
    const t = tt[i], p = tt[i - 1];
    const sub = (t.pos === 'S' && SUBORD.has(t.lc)) || (t.pos === 'C' && /^(?:and|but|or|so|yet|nor|for)$/.test(t.lc) && followsClause(tt, i)) || (t.pos === 'W' && /^[;:]$/.test(t.t)) || (t.pos === 'W' && t.t === ',' && followsClause(tt, i) && /^(?:S|C|O|D|V)$/.test((tt[i + 1] || {}).pos || '') && hasVerbBefore(tt, i, bounds[bounds.length - 1]) && hasVerbAfter(tt, i + 1)) || (/^(?:which|who|whom|whose|wey)$/.test(t.lc) && hasVerbAfter(tt, i + 1)) || (t.lc === 'that' && p && p.pos !== 'W' && (tt[i + 1] || {}).pos !== 'N' && hasVerbAfter(tt, i + 1) && p.pos === 'N');
    let split = sub || (/^(?:otherwise|else)$/.test(t.lc) && hasVerbAfter(tt, i + 1) && !/^or$/.test(p.lc));
    if (!split && (t.pos === 'D' && POSSDET.has(t.lc) || t.pos === 'O' && /^(?:i|you|he|she|it|we|they)$/.test(t.lc) || t.pos === 'D' && /^(?:the|this|that|these|those)$/.test(t.lc)) && ['N', 'U', 'R', 'P'].includes(p.pos) && tt[bounds[bounds.length - 1]].pos === 'S' && hasVerbBefore(tt, i, bounds[bounds.length - 1]) && hasVerbAfter(tt, i + 1) && !tt.slice(bounds[bounds.length - 1], i).some(x => x.pos === 'W' && x.t === ',' ) ) split = true;
    if (split) bounds.push(i);
  }
  bounds.push(n); const clauses = [];
  for (let b = 0; b < bounds.length - 1; b++) {
    const s = bounds[b], e = bounds[b + 1]; if (e - s < 1) continue; const cc = ch.filter(c => c.s >= s && c.e <= e), first = tt[s];
    const marker = first && (first.pos === 'S' || first.pos === 'C' || first.lc === 'otherwise' || /^(?:which|who|whom|whose|wey)$/.test(first.lc)) ? first.lc : (first && first.pos === 'W' ? (tt[s + 1] || {}).lc : null);
    const vps = cc.filter(c => c.type === 'VP'), vpc = vps[0], nps = cc.filter(c => c.type === 'NP'); let subject = null, objects = [], complement = null, adjuncts = [];
    if (vpc) { const before = nps.filter(c => c.e <= vpc.s), after = nps.filter(c => c.s >= vpc.e);
      subject = before.length ? before[before.length - 1] : null; if (subject && tt[subject.head] && tt[subject.head].pos === 'O' && /^(?:which|who|that|wey|whom)$/.test(tt[subject.head].lc) && false) subject = null;
      const vg = classifyVerbGroup(tt, vpc), beVerb = /^(?:be|is|are|am|was|were|been)$/.test(vg.lemma) || /^(?:is|are|am|was|were|be)$/.test(tt[vpc.head].lc);
      for (const a of after) { const prevc = cc[cc.indexOf(a) - 1]; if (prevc && prevc.type === 'PP') { adjuncts.push({ prep: tt[prevc.head].lc, np: textOf(tt, a), head: headLemma(tt, a) }); continue; } if (!objects.length || ['D', 'O'].includes(tt[a.s].pos) && objects.length < 2 && !beVerb) objects.push(a); else if (beVerb) complement = complement || a; else adjuncts.push({ prep: null, np: textOf(tt, a), head: headLemma(tt, a) }); }
      if (beVerb && !complement && objects.length) { complement = objects.shift(); }
      const adjAfter = tt.slice(vpc.e, e).find(x => x.pos === 'J'); if (beVerb && !complement && adjAfter) complement = { type: 'ADJP', s: adjAfter.idx, e: adjAfter.idx + 1, head: adjAfter.idx };
      var group = vg;
    } else group = null;
    const subjText = subject ? textOf(tt, subject) : null, subjPron = subject && tt[subject.head].pos === 'O' ? tt[subject.head].lc : null;
    const firstContent = tt.slice(s, e).find(x => x.pos !== 'S' && x.pos !== 'C' && x.pos !== 'W' && x.pos !== 'I'); const isQ = /\?\s*$/.test(tt.slice(s, e).map(x => x.t).join(' ')) || (firstContent && (tt[firstContent.idx].pos === 'X' || tt[firstContent.idx].pos === 'M') && subject && subject.s > firstContent.idx) || (firstContent && /^(?:who|whom|whose|what|which|when|where|why|how|wetin)$/.test(firstContent.lc) && b === 0);
    // imperative: no overt subject and the verb group opens the clause with a base-form verb (optionally after please/kindly/do not/never)
    let imperative = false; if (group && !subject && !isQ) { const lead = tt.slice(s, vpc.s).filter(x => !['W', 'S', 'C', 'I'].includes(x.pos) && !IMPMARK.has(x.lc) && !(x.pos === 'R')); const mainV = tt[vpc.head]; const baseish = !mainV.feat || mainV.feat === 'base'; imperative = lead.length === 0 && baseish && !group.modal && mainV.pos === 'V'; }
    if (group && !subject && /^(?:let|lets)$/.test(tt[vpc.s].lc)) imperative = true; if (first && /^(?:abeg|oya|make)$/.test(first.lc) && group && vpc && !subject) imperative = true;
    if (/^(?:make)$/.test(lcs[s]) && /^(?:you|una|we|i)$/.test(lcs[s + 1] || '') && tt[s + 2] && tt[s + 2].pos === 'V') { imperative = true; subject = subject || null; }
    const neg = tt.slice(s, e).filter(x => NEG.has(x.lc)).map(x => x.lc);
    const dependent = !!(marker && (SUBORD.has(marker) || /^(?:which|who|whom|whose|wey)$/.test(marker))) ; const conditional = !!(marker && COND.has(marker)) || /\b(?:otherwise|or else)\b/.test(lcs.slice(s, e).join(' ')) || (b === 0 && /^should$/.test(lcs[s]) && subject && subject.s > s);
    clauses.push({ s, e, text: tt.slice(s, e).map(x => x.t).join(' ').replace(/\s+([,.;:!?])/g, '$1'), marker, dependent, conditional, mood: isQ ? 'interrogative' : imperative ? 'imperative' : 'declarative', subject: subjText, subjectPronoun: subjPron, subjectHead: subject ? headLemma(tt, subject) : null, predicate: group, objects: objects.map(o => ({ text: textOf(tt, o), head: headLemma(tt, o) })), complement: complement ? { text: textOf(tt, complement), head: headLemma(tt, complement) } : null, adjuncts, negation: neg, verb: group ? group.lemma : null });
  }
  const indep = clauses.filter(c => !c.dependent).length, dep = clauses.filter(c => c.dependent).length; const coord = tt.some(t => t.pos === 'C' && clauses.length > 1);
  const structure = clauses.length <= 1 ? 'simple' : dep && indep > 1 ? 'compound-complex' : dep ? 'complex' : 'compound';
  const moods = clauses.filter(c => !c.dependent).map(c => c.mood), hasImperative = clauses.some(c => c.mood === 'imperative' && !c.dependent);
  const mood = clauses.find(c => !c.dependent) ? clauses.find(c => !c.dependent).mood : (clauses[0] || {}).mood || 'declarative';
  const exclam = /!\s*$/.test(text);
  const relations = relationsOf(tt, clauses);
  return { text, moods, hasImperative, tokens: tt, chunks: ch.map(c => ({ type: c.type, text: textOf(tt, c), head: headLemma(tt, c), s: c.s, e: c.e })), clauses, structure, mood: exclam && mood === 'declarative' ? 'exclamative' : mood, passive: clauses.some(c => c.predicate && c.predicate.voice === 'passive'), negated: clauses.some(c => c.negation.length || c.predicate && c.predicate.negated), conditional: clauses.some(c => c.conditional), temporal: temporal(text), relations, grammar: checkGrammar(tt, text) };
}
const followsClause = (tt, i) => tt.slice(0, i).some(x => ['V', 'X', 'M'].includes(x.pos)) && hasVerbAfter(tt, i + 1);
const hasVerbBefore = (tt, i, from) => tt.slice(from, i).some(x => ['V', 'X', 'M'].includes(x.pos));
const hasVerbAfter = (tt, i) => { for (let j = i; j < tt.length && j < i + 9; j++) { if (['V', 'X', 'M'].includes(tt[j].pos)) return true; if (['W', 'S'].includes(tt[j].pos) && tt[j].t !== ',') return false; } return false; };
/** Dependency-style relations read off clauses (rule-derived, not a trained parser). */
function relationsOf(tt, clauses) {
  const out = []; for (const c of clauses) { if (!c.predicate) continue; const v = c.verb;
    if (c.subject) out.push({ rel: c.predicate.voice === 'passive' ? 'nsubj:pass' : 'nsubj', head: v, dep: c.subjectHead });
    for (const o of c.objects) out.push({ rel: c.predicate.voice === 'passive' ? 'obl:agent' : 'obj', head: v, dep: o.head });
    if (c.complement) out.push({ rel: 'xcomp/attr', head: v, dep: c.complement.head });
    for (const a of c.adjuncts) out.push({ rel: 'obl:' + (a.prep || 'adv'), head: v, dep: a.head });
    if (c.predicate.negated || c.negation.length) out.push({ rel: 'neg', head: v, dep: (c.negation[0] || 'not') });
    if (c.predicate.modal) out.push({ rel: 'aux:modal', head: v, dep: c.predicate.modal });
    if (c.marker) out.push({ rel: c.dependent ? 'mark' : 'cc', head: v, dep: c.marker });
  } return out;
}
// ---------- grammar checking ----------
function checkGrammar(tt, text) {
  const issues = [], add = (kind, msg, at) => issues.push({ kind, message: msg, at });
  for (let i = 0; i < tt.length; i++) {
    const t = tt[i], nx = tt[i + 1], pv = tt[i - 1];
    if ((t.lc === 'a' || t.lc === 'an') && nx && nx.type === 'word' && /^[a-z]/i.test(nx.t)) { const vowel = /^(?:[aeiou]|hour|honest|honou?r|heir)/i.test(nx.t) && !/^(?:uni|use|usu|eu|one|once|ubiq)/i.test(nx.t); if (t.lc === 'a' && vowel) add('article', '"a" before a vowel sound: "' + nx.t + '"', i); if (t.lc === 'an' && !vowel && !/^(?:hour|honest)/i.test(nx.t)) add('article', '"an" before a consonant sound: "' + nx.t + '"', i); }
    if (nx && t.lc === nx.lc && t.type === 'word' && /^[a-z]{2,}$/.test(t.lc) && !/^(?:had|that|very|no|bye|so|ha|hi)$/.test(t.lc)) add('repeated-word', 'word repeated: "' + t.t + '"', i);
    if (t.pos === 'O' && nx && nx.pos === 'V') { const sg3 = /^(?:he|she|it)$/.test(t.lc), pl = /^(?:they|we|you|i)$/.test(t.lc); const nf = nx.feat; if (sg3 && nf === 'base' && nx.lc !== 'will' && L.mask(nx.lc) & MASK.v && !/^(?:can|may|must|should|would|could|might)$/.test(nx.lc) && !/s$/.test(nx.lc) && nx.lemma === nx.lc && !(pv && pv.pos === 'M')) add('agreement', 'singular subject "' + t.t + '" with base verb "' + nx.t + '"', i); if (pl && nf === '3sg') add('agreement', 'subject "' + t.t + '" with singular verb "' + nx.t + '"', i); }
    if (/^i$/i.test(t.t) && t.t !== 'I') add('capitalisation', 'pronoun "I" should be capitalised', i);
    if (nx && /^(?:he|she|it|this|that)$/.test(t.lc) && /^(?:are|were|have|do)$/.test(nx.lc)) add('agreement', '"' + t.t + ' ' + nx.t + '"', i);
    if (nx && /^(?:they|we|you)$/.test(t.lc) && /^(?:is|was|has|does)$/.test(nx.lc)) add('agreement', '"' + t.t + ' ' + nx.t + '"', i);
    if (/^(?:dont|cant|wont|didnt|doesnt|isnt|arent|wasnt|havent|hasnt|shouldnt|wouldnt|couldnt|im|ive|youre|thats|whats|lets)$/.test(t.lc)) add('apostrophe', 'missing apostrophe in "' + t.t + '"', i);
  }
  if (/\s[,.;:!?]/.test(text)) add('punctuation', 'space before punctuation'); if (/[!?]{2,}/.test(text)) add('punctuation', 'repeated punctuation'); if (/\.{4,}/.test(text)) add('punctuation', 'excess dots');
  const first = tt.find(t => t.type === 'word'); if (first && /^[a-z]/.test(first.t) && text.trim().length > 20 && tt.some(t => t.pos === 'V' || t.pos === 'X')) add('capitalisation', 'sentence does not start with a capital');
  if (tt.filter(t => t.type === 'word').length >= 4 && !tt.some(t => ['V', 'X', 'M'].includes(t.pos))) add('fragment', 'no verb found');
  if (/(\b\w+\b)(?:\s+\1){2,}/i.test(text)) add('repeated-word', 'word repeated three or more times');
  const caps = (text.match(/[A-Z]/g) || []).length, letters = (text.match(/[A-Za-z]/g) || []).length; if (letters > 20 && caps / letters > 0.6) add('capitalisation', 'mostly capital letters');
  return { issues, count: issues.length, rate: +(issues.length / Math.max(1, tt.filter(t => t.type === 'word').length)).toFixed(3) };
}
/** Analyses text of any length: sentence segmentation then analyzeSentence on each sentence. */
function analyze(text) {
  const ss = T.sentences(text).map(x => ({ ...analyzeSentence(x.text), offset: x.s }));
  return { sentences: ss, count: ss.length, mood: ss.map(s => s.mood), negated: ss.some(s => s.negated), conditional: ss.some(s => s.conditional), passive: ss.some(s => s.passive), temporal: mergeTemporal(ss), grammar: { issues: ss.flatMap(s => s.grammar.issues), rate: +(ss.reduce((a, s) => a + s.grammar.count, 0) / Math.max(1, ss.reduce((a, s) => a + s.tokens.filter(t => t.type === 'word').length, 0))).toFixed(3) } };
}
function mergeTemporal(ss) { const ex = ss.flatMap(s => s.temporal.expressions), h = ex.filter(e => e.hours !== null && e.hours !== undefined && ['deadline', 'relative', 'relative-future', 'point'].includes(e.kind)).map(e => e.hours); return { expressions: ex, soonestHours: h.length ? Math.min(...h) : null, hasDeadline: ex.some(e => e.kind === 'deadline') }; }
/** Maps the engine's internal tags to Universal Dependencies UPOS conventions (MODAL->AUX, possessive determiners->PRON as in UD English,
    capitalised mid-sentence nouns->PROPN). Does not change tagging; used for measurement against UD gold and for external consumers. */
const POSS_PRON = new Set(['my', 'your', 'his', 'her', 'its', 'our', 'their', 'thy', 'whose']);
function toUPOS(toks) {
  return toks.map((t, i) => {
    let u = t.upos; const w = t.lc;
    if (/^(?:is|are|am|was|were|be|been|being|'s|'re|'m)$/.test(w) && (u === 'VERB' || u === 'NOUN' || u === 'ADJ')) u = 'AUX';
    else if (/^(?:have|has|had|do|does|did|will|would|shall|should|can|could|may|might|must)$/.test(w) && u === 'VERB' && toks[i + 1] && /^(?:VERB|ADV|PART)$/.test(toks[i + 1].upos)) u = 'AUX';
    if (u === 'MODAL') u = 'AUX'; else if (u === 'DET' && POSS_PRON.has(w)) u = 'PRON';
    else if ((u === 'NOUN' || u === 'ADJ' || u === 'X' || u === 'VERB') && t.type === 'word' && /^[A-Z]/.test(t.t) && (i > 0 && !/^[.!?]$/.test(toks[i - 1].t) || /^[A-Z]{2,}$/.test(t.t))) u = 'PROPN';
    return u;
  });
}
/** Trained UPOS tags (pos_ml, UD-EWT) over the engine's own tokens. Returns [{t,s,ud}] for every token; the rule-based tagger above is kept for chunking/clauses. */
function tagUD(text) {
  const toks = tagSentence(text), tags = require('./pos_ml').tag(toks.map(t => t.t));
  return toks.map((t, i) => ({ t: t.t, s: t.s, ud: tags[i] }));
}
module.exports = { tagUD, toUPOS, tagSentence, chunk, analyzeSentence, analyze, temporal, checkGrammar, classifyVerbGroup, TAGS };
