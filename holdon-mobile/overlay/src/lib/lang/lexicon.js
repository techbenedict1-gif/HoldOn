/* HoldOn lexicon access. One interface over three tiers:
     vocab  (every single-word lemma, about 86k, with part-of-speech mask and a frequency bucket)   data/vocab.json     always available
     senses (glosses, examples, synonyms, antonyms, hypernyms, pronunciation, word families for the core lemmas)  data/senses.json   loaded on first use
     full   (the whole Open English WordNet in SQLite; Node only)                                      attachFull(db)      optional, server side
   Words outside the core sense pack fall back to the full tier when it is attached. Nothing here guesses: an unknown word returns an empty answer. */
const MASK = { n: 1, v: 2, a: 4, r: 8, det: 16, prep: 32, pron: 64, conj: 128, aux: 256, modal: 512, interj: 1024, num: 2048, part: 4096, proper: 8192, wh: 16384 };
const POSNAME = [['n', 1], ['v', 2], ['a', 4], ['r', 8], ['det', 16], ['prep', 32], ['pron', 64], ['conj', 128], ['aux', 256], ['modal', 512], ['interj', 1024], ['num', 2048], ['part', 4096], ['wh', 16384]];
let V = null, S = null, A = null, FULL = null, FAM = null;
function vocab() {
  if (V) return V; V = new Map(); const raw = require('./data/vocab.json').data;
  let i = 0; while (i < raw.length) { let j = raw.indexOf('\n', i); if (j < 0) j = raw.length; const l = raw.slice(i, j), a = l.indexOf('\t'), b = l.indexOf('\t', a + 1); V.set(l.slice(0, a), [+l.slice(a + 1, b), +l.slice(b + 1)]); i = j + 1; }
  return V;
}
function pack() { return S || (S = require('./data/senses.json')); }
function ancestors() { return A || (A = require('./data/ancestors.json')); }
const lc = w => String(w).toLowerCase();
/** Is this a word we know (lemma, irregular form, closed-class word or frequent observed form)? */
const has = w => vocab().has(lc(w));
const mask = w => { const e = vocab().get(lc(w)); return e ? e[0] : 0; };
/** 0 (never seen) to 9 (very frequent), measured on WordNet text plus any domain corpus used at build time. */
const freq = w => { const e = vocab().get(lc(w)); return e ? e[1] : 0; };
const isProperOnly = w => { const m = mask(w); return !!(m & MASK.proper) && !(m & ~(MASK.proper | 1 << 20)); };
const isFunctionWord = w => !!(mask(w) & (MASK.det | MASK.prep | MASK.pron | MASK.conj | MASK.aux | MASK.modal | MASK.wh | MASK.part));
/** Part-of-speech labels a word can take, from the lexicon. */
function posOf(w) { const m = mask(w); return POSNAME.filter(([, b]) => m & b).map(([n]) => n); }
const POSMAP = { n: 'n', v: 'v', a: 'a', s: 'a', r: 'r' };
function synRow(i) {
  const p = pack(); let r;
  if (i < p.nCore) r = p.syn[i]; else { const a = ancestors(), x = a.syn[i - a.base]; r = x && [x[0], 0, x[1], x[2], '', '', '']; }
  return r ? { id: i, pos: r[0] === 's' ? 'a' : r[0], lexname: p.lex[r[1]] || '', members: r[2] ? r[2].split(',') : [], hypernyms: r[3] || [], antonyms: r[4] ? r[4].split(',') : [], gloss: r[5] || '', example: r[6] || '' } : null;
}
/** Every sense the core pack holds for a word (optionally for one part of speech), most frequent sense first. */
function senses(word, pos) {
  const w = lc(word), out = [];
  for (const p of pos ? [POSMAP[pos] || pos] : ['n', 'v', 'a', 'r']) { const k = pack().idx[w + '#' + p]; if (k) for (const i of k.split(',')) { const s = synRow(+i); if (s) out.push(Object.assign({ rank: out.length, word: w }, s)); } }
  if (!out.length && FULL) return FULL.senses(w, pos);
  return out;
}
const synonyms = (w, pos) => [...new Set(senses(w, pos).flatMap(s => s.members).filter(m => m !== lc(w)))];
const antonyms = (w, pos) => [...new Set(senses(w, pos).flatMap(s => s.antonyms))];
const pron = w => pack().pron[lc(w)] || (FULL && FULL.pron ? FULL.pron(lc(w)) : null);
function families() {
  if (FAM) return FAM; FAM = new Map(); const fam = pack().fam;
  for (const w in fam) { const k = fam[w]; if (!FAM.has(k)) FAM.set(k, []); FAM.get(k).push(w); }
  return FAM;
}
/** Words linked to this one by derivation in WordNet (trust, trusted, trustful, distrust, trustworthy ...). */
function family(w) {
  w = lc(w); const k = pack().fam[w]; if (k === undefined) return [];
  const n = Math.min(4, w.length - 1), pre = w.slice(0, n); // WordNet's derivation links also bridge unrelated words, so keep members that share the stem start
  return families().get(k).filter(x => x !== w && x.startsWith(pre));
}
/** Hypernym chain (most specific first) of a synset, for taxonomy-based similarity. */
function chain(i, max = 20) {
  const out = []; let cur = i; const seen = new Set();
  while (cur !== undefined && !seen.has(cur) && out.length < max) { seen.add(cur); out.push(cur); const r = synRow(cur); cur = r && r.hypernyms.length ? r.hypernyms[0] : undefined; }
  return out;
}
/** Optional server-side tier. `backend` must provide senses(word,pos) and may provide pron(word). */
const attachFull = b => { FULL = b; };
const stats = () => ({ vocab: vocab().size, coreWordPos: Object.keys(pack().idx).length, coreSynsets: pack().nCore, families: pack().families, fullAttached: !!FULL });
module.exports = { MASK, has, mask, freq, isProperOnly, isFunctionWord, posOf, senses, synonyms, antonyms, pron, family, chain, synRow, attachFull, stats, vocab };
