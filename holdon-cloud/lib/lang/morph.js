/* Morphology: inflection, lemmatisation, affix analysis, compounds and word families. Every analysis is checked against the lexicon, so a
   decomposition is only returned when the pieces are real words. Rule-based by design; coverage and limits are listed in docs/LANGUAGE_ENGINE.md. */
const L = require('./lexicon'), irr = require('./data/irregular.json'), M = L.MASK;
const VOW = /[aeiou]/, isV = c => 'aeiou'.includes(c);
// ---------- irregular tables ----------
const VERB = new Map(), VFORM = new Map(), NOUN = new Map(), NFORM = new Map(), ADJ = new Map(), AFORM = new Map();
for (const line of irr.verbs.split(';')) { const [b, past, pp, ing, s3] = line.split(':'); const pasts = past.split(','), s3s = s3.split(','); VERB.set(b, { past: pasts, pp: pp.split(','), ing, s3: s3s });
  for (const f of pasts) if (!VFORM.has(f)) VFORM.set(f, { lemma: b, feat: 'past' }); for (const f of pp.split(',')) if (!VFORM.has(f) || VFORM.get(f).feat === 'past') VFORM.set(f, { lemma: b, feat: f === pasts[0] ? 'past/pp' : 'pp' }); VFORM.set(ing, { lemma: b, feat: 'ing' }); for (const f of s3s) VFORM.set(f, { lemma: b, feat: '3sg' }); }
for (const line of irr.nouns.split(';')) { const [s, p] = line.split(':'); NOUN.set(s, p); NFORM.set(p, s); }
for (const line of irr.adjs.split(';')) { const [b, c, s] = line.split(':'); ADJ.set(b, { comp: c, sup: s }); AFORM.set(c, { lemma: b, feat: 'comp' }); AFORM.set(s, { lemma: b, feat: 'sup' }); }
const UNCOUNT = new Set(irr.uncountable);
// ---------- regular inflection ----------
const doubles = w => /[^aeiou][aeiou][^aeiouwxy]$/.test(w) && w.length <= 5 || /(?:ad|ar|ed|er|el|et|ip|it|op|ot|ug|um|un|ut|ub|ob|id|ig|ag|in|ap|an|em|ot|ur)$/.test(w) && /[^aeiou][aeiou][bdglmnprt]$/.test(w) && w.length <= 6;
function plural(n) {
  if (NOUN.has(n)) return NOUN.get(n); if (UNCOUNT.has(n)) return n;
  if (/[^aeiou]y$/.test(n)) return n.slice(0, -1) + 'ies'; if (/(?:s|x|z|ch|sh)$/.test(n)) return n + 'es'; if (/[^aeiou]o$/.test(n) && !/(?:photo|piano|memo|logo|video|radio|auto|solo|promo|demo|info)$/.test(n)) return n + 'es'; return n + 's';
}
function verbForms(v) {
  if (VERB.has(v)) { const x = VERB.get(v); return { s3: x.s3[0], past: x.past[0], pp: x.pp[0], ing: x.ing }; }
  const e = /[^aeiou]y$/.test(v) ? v.slice(0, -1) : null;
  const s3 = e !== null ? e + 'ies' : /(?:s|x|z|ch|sh|o)$/.test(v) ? v + 'es' : v + 's';
  const past = e !== null ? e + 'ied' : v.endsWith('e') ? v + 'd' : v + 'ed';
  let ing = v.endsWith('ie') ? v.slice(0, -2) + 'ying' : v.endsWith('e') && !/(?:ee|ye|oe)$/.test(v) ? v.slice(0, -1) + 'ing' : v + 'ing';
  return { s3, past, pp: past, ing };
}
function inflect(lemma, pos) {
  const w = String(lemma).toLowerCase(), out = [];
  if (pos === 'n') out.push({ form: plural(w), feat: 'plural' });
  else if (pos === 'v') { const f = verbForms(w); out.push({ form: f.s3, feat: '3sg' }, { form: f.past, feat: 'past' }, { form: f.pp, feat: 'pp' }, { form: f.ing, feat: 'ing' }); }
  else if (pos === 'a') { const a = ADJ.get(w); if (a) out.push({ form: a.comp, feat: 'comp' }, { form: a.sup, feat: 'sup' }); else if (w.length <= 6 || /(?:y|er|ow|le)$/.test(w)) { const b = w.endsWith('e') ? w.slice(0, -1) : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'i' : doubles(w) ? w + w.slice(-1) : w; out.push({ form: b + 'er', feat: 'comp' }, { form: b + 'est', feat: 'sup' }); } }
  return out;
}
// ---------- lemmatisation: strip, repair, and keep only what the lexicon confirms ----------
const known = (w, bit) => { const m = L.mask(w); return bit ? !!(m & bit) : !!m; };
function lemmatize(word) {
  const w = String(word).toLowerCase(), out = [], add = (lemma, pos, feat, rule, conf) => { if (!out.some(o => o.lemma === lemma && o.pos === pos && o.feat === feat)) out.push({ lemma, pos, feat, rule, conf }); };
  if (/^[^a-z]/.test(w) || w.length < 2) return [{ lemma: w, pos: '', feat: 'base', rule: 'none', conf: 0.5 }];
  const m = L.mask(w);
  if (VFORM.has(w)) { const x = VFORM.get(w); add(x.lemma, 'v', x.feat, 'irregular', 0.97); }
  if (NFORM.has(w)) add(NFORM.get(w), 'n', 'plural', 'irregular', 0.97);
  if (AFORM.has(w)) { const x = AFORM.get(w); add(x.lemma, 'a', x.feat, 'irregular', 0.95); }
  const tryNoun = (b, rule) => { if (known(b, M.n)) add(b, 'n', 'plural', rule, 0.9); };
  const tryVerb = (b, feat, rule) => { if (known(b, M.v)) add(b, 'v', feat, rule, 0.9); };
  if (w.length > 3 && w.endsWith('ies')) { tryNoun(w.slice(0, -3) + 'y', 'ies>y'); tryVerb(w.slice(0, -3) + 'y', '3sg', 'ies>y'); }
  if (w.length > 3 && w.endsWith('ves')) { tryNoun(w.slice(0, -3) + 'f', 'ves>f'); tryNoun(w.slice(0, -3) + 'fe', 'ves>fe'); }
  if (w.length > 2 && /(?:s|x|z|ch|sh|o)es$/.test(w)) { tryNoun(w.slice(0, -2), 'es'); tryVerb(w.slice(0, -2), '3sg', 'es'); }
  if (w.length > 2 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) { tryNoun(w.slice(0, -1), 's'); tryVerb(w.slice(0, -1), '3sg', 's'); }
  if (w.length > 3 && w.endsWith('ied')) tryVerb(w.slice(0, -3) + 'y', 'past', 'ied>y');
  if (w.length > 3 && w.endsWith('ed')) {
    const s = w.slice(0, -2); tryVerb(s, 'past', 'ed'); tryVerb(s + 'e', 'past', 'ed>e'); if (s.length > 2 && s[s.length - 1] === s[s.length - 2]) tryVerb(s.slice(0, -1), 'past', 'undouble');
    if (known(s, M.a) === false && known(w, M.a)) add(w, 'a', 'participle', 'lexical', 0.6);
  }
  if (w.length > 4 && w.endsWith('ing')) { const s = w.slice(0, -3); tryVerb(s, 'ing', 'ing'); tryVerb(s + 'e', 'ing', 'ing>e'); if (s.length > 2 && s[s.length - 1] === s[s.length - 2]) tryVerb(s.slice(0, -1), 'ing', 'undouble'); if (w.endsWith('ying')) tryVerb(w.slice(0, -4) + 'ie', 'ing', 'ying>ie'); }
  if (w.length > 4 && w.endsWith('est')) { const s = w.slice(0, -3); for (const b of [s, s + 'e', s.slice(0, -1), s.endsWith('i') ? s.slice(0, -1) + 'y' : null]) if (b && known(b, M.a) && !known(w, M.n | M.v)) add(b, 'a', 'sup', 'est', 0.9); }
  if (w.length > 3 && w.endsWith('er')) { const s = w.slice(0, -2); for (const b of [s, s + 'e', s.slice(0, -1), s.endsWith('i') ? s.slice(0, -1) + 'y' : null]) if (b && known(b, M.a) && !known(w, M.n | M.v)) add(b, 'a', 'comp', 'er', 0.9); }
  if (w.length > 3 && w.endsWith('ly')) { const s = w.slice(0, -2); for (const b of [s, s.endsWith('i') ? s.slice(0, -1) + 'y' : null, w.endsWith('ally') ? w.slice(0, -4) + 'ic' : null, w.endsWith('ably') ? w.slice(0, -4) + 'able' : null, w.endsWith('ibly') ? w.slice(0, -4) + 'ible' : null, w.endsWith('ully') ? w.slice(0, -2) : null]) if (b && known(b, M.a)) add(b, 'a', 'adverb', 'ly', 0.85); }
  if (m & (M.n | M.v | M.a | M.r)) { const pos = m & M.n ? 'n' : m & M.v ? 'v' : m & M.a ? 'a' : 'r'; add(w, pos, 'base', 'lexicon', 0.85); }
  if (!out.length) add(w, '', 'unknown', 'none', 0.2);
  return out.sort((a, b) => b.conf - a.conf);
}
const lemma = w => lemmatize(w)[0].lemma;
// ---------- derivational affixes ----------
const PREFIX = { un: ['negation/reversal', 'av'], dis: ['negation/reversal', 'av'], re: ['again', 'v'], mis: ['wrongly', 'v'], pre: ['before', 'any'], over: ['too much', 'any'], under: ['too little', 'any'], anti: ['against', 'any'], non: ['not', 'any'], in: ['not', 'a'], im: ['not', 'a'], il: ['not', 'a'], ir: ['not', 'a'], de: ['reverse/remove', 'v'], inter: ['between', 'any'], trans: ['across', 'any'], sub: ['under', 'any'], super: ['above/beyond', 'any'], semi: ['half', 'any'], auto: ['self', 'any'], co: ['together', 'any'], ex: ['former/out', 'any'], out: ['surpass/external', 'any'], fore: ['before', 'any'], en: ['make/put in', 'v'], em: ['make/put in', 'v'], mal: ['badly', 'any'], pro: ['for/forward', 'any'], counter: ['against', 'any'], mid: ['middle', 'any'], mono: ['one', 'any'], multi: ['many', 'any'], hyper: ['excess', 'any'], cyber: ['computer/online', 'any'], e: ['electronic', 'n'], mega: ['very large', 'any'], micro: ['very small', 'any'], tele: ['distance', 'any'], bio: ['life', 'any'], geo: ['earth', 'any'], uni: ['one', 'any'], bi: ['two', 'any'], tri: ['three', 'any'], up: ['upward', 'any'], down: ['downward', 'any'], self: ['oneself', 'any'] };
const SUFFIX = [
  // [suffix, meaning, resulting pos, base pos, repairs]
  ['ness', 'state or quality', 'n', 'a'], ['ment', 'result or means', 'n', 'v'], ['ation', 'action or result', 'n', 'v'], ['ition', 'action or result', 'n', 'v'], ['tion', 'action or result', 'n', 'v'], ['sion', 'action or result', 'n', 'v'], ['ance', 'state or action', 'n', 'v'], ['ence', 'state or action', 'n', 'v'],
  ['ity', 'state or quality', 'n', 'a'], ['ship', 'status or skill', 'n', 'n'], ['hood', 'condition', 'n', 'n'], ['dom', 'realm or state', 'n', 'n'], ['ism', 'doctrine or practice', 'n', 'n'], ['ist', 'practitioner', 'n', 'n'], ['ee', 'person affected', 'n', 'v'], ['er', 'one who does', 'n', 'v'], ['or', 'one who does', 'n', 'v'], ['ant', 'one who does', 'n', 'v'], ['ian', 'person of', 'n', 'n'],
  ['ful', 'having or full of', 'a', 'n'], ['less', 'without', 'a', 'n'], ['able', 'can be done', 'a', 'v'], ['ible', 'can be done', 'a', 'v'], ['worthy', 'deserving of', 'a', 'n'], ['ous', 'full of', 'a', 'n'], ['ive', 'tending to', 'a', 'v'], ['al', 'relating to', 'a', 'n'], ['ial', 'relating to', 'a', 'n'], ['ic', 'relating to', 'a', 'n'], ['ical', 'relating to', 'a', 'n'], ['ish', 'somewhat like', 'a', 'n'], ['y', 'characterised by', 'a', 'n'], ['ly', 'in the manner of', 'r', 'a'], ['ward', 'direction', 'r', 'n'], ['wise', 'in the manner of', 'r', 'n'],
  ['ize', 'make into', 'v', 'a'], ['ise', 'make into', 'v', 'a'], ['ify', 'make into', 'v', 'a'], ['en', 'become or make', 'v', 'a'], ['ate', 'cause to be', 'v', 'n']
];
const SUF_BY = SUFFIX.slice().sort((a, b) => b[0].length - a[0].length);
const INFL = [['ing', 'progressive/gerund'], ['ed', 'past/participle'], ['es', 'plural/3sg'], ['s', 'plural/3sg'], ['est', 'superlative'], ['er', 'comparative']];
function repairs(stem, suffix) { // candidate base forms for a stem left after removing a suffix (spelling changes)
  const c = [stem]; if (!stem) return c;
  c.push(stem + 'e'); if (stem.endsWith('i')) c.push(stem.slice(0, -1) + 'y');
  if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) c.push(stem.slice(0, -1));
  if (suffix === 'ation' || suffix === 'ition') { c.push(stem + 'ate'); c.push(stem + 'e'); c.push(stem.endsWith('ific') ? stem.slice(0, -2) + 'y' : stem); }
  if (suffix === 'tion' || suffix === 'sion') { c.push(stem + 't'); c.push(stem + 'te'); c.push(stem + 'd'); c.push(stem + 'de'); c.push(stem.endsWith('s') ? stem : stem + 's'); c.push(stem.endsWith('ip') ? stem.slice(0, -2) + 'ribe' : stem); c.push(stem.endsWith('is') ? stem.slice(0, -1) + 'de' : stem); c.push(stem.endsWith('uc') ? stem + 'e' : stem); }
  if (suffix === 'ity') { c.push(stem + 'e', stem.endsWith('bil') ? stem.slice(0, -3) + 'ble' : stem, stem.endsWith('al') ? stem : stem + 'al'); }
  if (suffix === 'able' || suffix === 'ible') { c.push(stem + 'ate'); }
  if (suffix === 'ly' && stem.endsWith('ical')) c.push(stem.slice(0, -2));
  return [...new Set(c)].filter(x => x.length >= 2);
}
const okBase = (b, wantPos) => { const m = L.mask(b); if (!m) return false; if (!(m & (M.n | M.v | M.a | M.r | M.proper)) && !L.freq(b)) return false; return true; };
const score = (b) => L.freq(b) + (L.mask(b) ? 1 : 0);
const PRODUCTIVE = new Set(['ness', 'less', 'ful', 'ly', 'able', 'ible', 'worthy', 'ment', 'ship', 'hood', 'dom', 'ism', 'ist', 'ize', 'ise', 'ify', 'ward', 'wise', 'ation', 'ition']);
const PRODUCTIVE_PREFIX = new Set(['un', 'dis', 're', 'mis', 'pre', 'over', 'under', 'anti', 'non', 'de', 'inter', 'sub', 'super', 'semi', 'auto', 'co', 'out', 'fore', 'mal', 'counter', 'mid', 'mono', 'multi', 'hyper', 'cyber', 'mega', 'micro', 'tele', 'bio', 'geo', 'bi', 'tri', 'up', 'down', 'self', 'in', 'im', 'il', 'ir', 'trans', 'pro', 'ex', 'en', 'em', 'uni', 'e']);
const sameFamily = (a, b) => { const fa = L.family(a); return fa.includes(b) || L.family(b).includes(a); };
/** Break a word into prefixes, root and suffixes where every piece checks out. A decomposition is preferred over the whole word, but ambiguous affixes
    (er, y, al, ...) are only accepted when WordNet derivation links confirm the relation or the whole word is not itself a dictionary word. */
function affixes(word, depth = 0) {
  const w = String(word).toLowerCase(); let best = null; const whole = L.has(w);
  const consider = a => { if (!best || a.cost < best.cost || (a.cost === best.cost && a.rootFreq > best.rootFreq)) best = a; };
  const fallback = { word: w, prefixes: [], root: w, suffixes: [], cost: whole ? 4 : 9, rootFreq: score(w), valid: whole, confirmed: false };
  if (depth > 3 || w.length < 5) return fallback;
  for (const p in PREFIX) {
    if (w.length - p.length < 3 || !w.startsWith(p)) continue; const rest = w.slice(p.length);
    const rl = lemmatize(rest)[0]; if (rl.feat === 'unknown' || !L.has(rl.lemma)) continue; const rb = rl.lemma;
    if (rb.length < 3 || L.freq(rb) < 2 && !L.family(rb).length) continue; const sub = affixes(rb, depth + 1);
    const need = PREFIX[p][1], rm = L.mask(rb), posOk = need === 'any' || (need.includes('a') && rm & M.a) || (need.includes('v') && rm & M.v) || (need.includes('n') && rm & M.n);
    const ok = PRODUCTIVE_PREFIX.has(p) && posOk && (rb.length >= 4 || sameFamily(rb, w));
    if (!ok) continue;
    consider({ word: w, prefixes: [{ affix: p + '-', meaning: PREFIX[p][0] }, ...sub.prefixes], root: sub.root, suffixes: sub.suffixes, cost: 1 + sub.cost - 3, rootFreq: sub.rootFreq, valid: true, confirmed: sameFamily(sub.root, w), via: rl.feat !== 'base' ? rl.feat : '' });
  }
  for (const [suf, meaning, rpos, bpos] of SUF_BY) {
    if (w.length - suf.length < 3 || !w.endsWith(suf)) continue; const stem = w.slice(0, -suf.length);
    for (const b of repairs(stem, suf)) {
      if (!L.has(b) || L.freq(b) < 2 && !L.family(b).length) continue; const bm = L.mask(b);
      const bposOk = bpos === 'n' ? bm & M.n : bpos === 'v' ? bm & M.v : bpos === 'a' ? bm & M.a : bm; if (!bposOk) continue;
      const conf = sameFamily(b, w); if (whole && !PRODUCTIVE.has(suf) && !conf) continue;
      const sub = affixes(b, depth + 1);
      consider({ word: w, prefixes: sub.prefixes, root: sub.root, suffixes: [...sub.suffixes, { affix: '-' + suf, meaning, makes: rpos }], cost: 1 + sub.cost - 3 + (b === stem ? 0 : 0.1), rootFreq: sub.rootFreq, valid: true, confirmed: conf || sub.confirmed });
    }
  }
  return best || fallback;
}
/** Full word analysis: inflection (lemma), derivation (affix chain), and word family. */
function analyze(word) {
  const w = String(word).toLowerCase(), lem = lemmatize(w); const base = lem[0] && lem[0].lemma || w; const a = affixes(base);
  const infl = lem.filter(l => l.feat !== 'base' && l.feat !== 'unknown').map(l => ({ feat: l.feat, from: l.lemma, pos: l.pos }));
  return { word: w, lemma: base, lemmas: lem, inflection: infl, prefixes: a.prefixes, root: a.root, suffixes: a.suffixes, derived: a.prefixes.length + a.suffixes.length > 0 && a.valid, family: L.family(a.root).slice(0, 25), derivationConfirmed: !!a.confirmed, known: L.has(w) };
}
// ---------- compounds ----------
const SHORT = new Set('a i to of in on at is it be by my me we he no so up us do go or an as am if ox ad ax ex id'.split(' '));
function splitCompound(word, max = 3) {
  const w = String(word).toLowerCase(); if (w.length < 6 || !/^[a-z]+$/.test(w)) return null;
  const ok = p => p.length >= 3 ? L.has(p) && (L.freq(p) >= 2 || L.isFunctionWord(p)) : SHORT.has(p) && p.length === 2;
  let best = null; const memo = new Map();
  (function go(i, parts) {
    if (parts.length > max) return; if (i === w.length) { if (parts.length >= 2) { const c = parts.length * 3 - parts.reduce((s, p) => s + L.freq(p), 0) / parts.length; if (!best || c < best.cost) best = { parts: parts.slice(), cost: c }; } return; }
    for (let j = w.length; j > i + 2; j--) { const p = w.slice(i, j); if (ok(p)) { parts.push(p); go(j, parts); parts.pop(); } }
  })(0, []);
  return best ? best.parts : null;
}
// ---------- classic Porter stemmer (for feature hashing and fuzzy matching only) ----------
function stem(w) {
  w = String(w).toLowerCase(); if (w.length < 3) return w;
  const c = '[^aeiou]', v = '[aeiouy]', C = c + '[^aeiouy]*', Vv = v + '[aeiou]*', mgr0 = new RegExp('^(' + C + ')?' + Vv + C), meq1 = new RegExp('^(' + C + ')?' + Vv + C + '(' + Vv + ')?$'), mgr1 = new RegExp('^(' + C + ')?' + Vv + C + Vv + C), sv = new RegExp('^(' + C + ')?' + v);
  let st, re, re2, fp; if (w[0] === 'y') w = 'Y' + w.slice(1);
  re = /^(.+?)(ss|i)es$/; re2 = /^(.+?)([^s])s$/; if (re.test(w)) w = w.replace(re, '$1$2'); else if (re2.test(w)) w = w.replace(re2, '$1$2');
  re = /^(.+?)eed$/; re2 = /^(.+?)(ed|ing)$/; if (re.test(w)) { fp = re.exec(w); if (mgr0.test(fp[1])) w = w.slice(0, -1); } else if (re2.test(w)) { fp = re2.exec(w); st = fp[1]; if (sv.test(st)) { w = st; if (/(at|bl|iz)$/.test(w)) w += 'e'; else if (/([^aeiouylsz])\1$/.test(w)) w = w.slice(0, -1); else if (new RegExp('^' + C + v + '[^aeiouwxy]$').test(w)) w += 'e'; } }
  re = /^(.+?)y$/; if (re.test(w)) { fp = re.exec(w); if (sv.test(fp[1])) w = fp[1] + 'i'; }
  const s2 = { ational: 'ate', tional: 'tion', enci: 'ence', anci: 'ance', izer: 'ize', bli: 'ble', alli: 'al', entli: 'ent', eli: 'e', ousli: 'ous', ization: 'ize', ation: 'ate', ator: 'ate', alism: 'al', iveness: 'ive', fulness: 'ful', ousness: 'ous', aliti: 'al', iviti: 'ive', biliti: 'ble', logi: 'log' };
  re = /^(.+?)(ational|tional|enci|anci|izer|bli|alli|entli|eli|ousli|ization|ation|ator|alism|iveness|fulness|ousness|aliti|iviti|biliti|logi)$/; if (re.test(w)) { fp = re.exec(w); if (mgr0.test(fp[1])) w = fp[1] + s2[fp[2]]; }
  const s3 = { icate: 'ic', ative: '', alize: 'al', iciti: 'ic', ical: 'ic', ful: '', ness: '' };
  re = /^(.+?)(icate|ative|alize|iciti|ical|ful|ness)$/; if (re.test(w)) { fp = re.exec(w); if (mgr0.test(fp[1])) w = fp[1] + s3[fp[2]]; }
  re = /^(.+?)(al|ance|ence|er|ic|able|ible|ant|ement|ment|ent|ou|ism|ate|iti|ous|ive|ize)$/; re2 = /^(.+?)(s|t)(ion)$/; if (re.test(w)) { fp = re.exec(w); if (mgr1.test(fp[1])) w = fp[1]; } else if (re2.test(w)) { fp = re2.exec(w); st = fp[1] + fp[2]; if (mgr1.test(st)) w = st; }
  re = /^(.+?)e$/; if (re.test(w)) { fp = re.exec(w); st = fp[1]; if (mgr1.test(st) || meq1.test(st) && !new RegExp('^' + C + v + '[^aeiouwxy]$').test(st)) w = st; }
  if (/ll$/.test(w) && mgr1.test(w)) w = w.slice(0, -1); if (w[0] === 'Y') w = 'y' + w.slice(1); return w;
}
module.exports = { inflect, plural, verbForms, lemmatize, lemma, affixes, analyze, splitCompound, stem, PREFIX, SUFFIX };
