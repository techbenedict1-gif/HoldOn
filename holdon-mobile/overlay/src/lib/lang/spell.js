/* Typographical, spelling and obfuscation repair. It recovers the intended words from: invisible characters, look-alike (homoglyph) letters,
   full-width and styled Unicode, leetspeak, spaced-out and dotted letters, split words, run-together words, repeated letters, transpositions,
   keyboard-neighbour slips, phonetic spellings and defanged links. Every change is recorded with a kind and a confidence, nothing is changed silently,
   and unknown words that are not close to anything are left alone (names, Pidgin, Hausa, Yoruba and Igbo words are never "corrected" into English).
   Deliberate-evasion edits (homoglyph, invisible, leet, spaced, defang, split) are counted apart from ordinary typos: a typo is not evidence of fraud. */
const L = require('./lexicon'), T = require('./tokenize'), Lo = require('./local'), A = require('./abbrev');
// ---------- character tables ----------
const HOMO = {};
const pairs = {
  a: '\u0430\u03B1\u0251\u1D00\u0430\u00E0\u00E1\u00E2\u00E4\u00E3\u00E5\u0101', b: '\u0432\u0253\u0299\u0184', c: '\u0441\u03F2\u1D04\u0188', d: '\u0501\u0257\u1D05', e: '\u0435\u03B5\u1D07\u0117\u00E8\u00E9\u00EA\u00EB\u0113', f: '\u0192\uA730', g: '\u0261\u0262\u0581', h: '\u04BB\u0570\u029C', i: '\u0456\u0131\u026A\u03B9\u1D09\u00EC\u00ED\u00EE\u00EF\u0269\u2170', j: '\u0458\u0249\u1D0A', k: '\u043A\u03BA\u1D0B', l: '\u04CF\u2113\u217C\u01C0\u029F\u0399', m: '\u043C\u1D0D', n: '\u0578\u0272\u0274\u03B7', o: '\u043E\u03BF\u1D0F\u0585\u00F2\u00F3\u00F4\u00F6\u00F5\u00F8\u0151', p: '\u0440\u03C1\u1D18', q: '\u051B\u0566', r: '\u0433\u0280\u1D26', s: '\u0455\u0282\uA731\u015B\u0161', t: '\u0442\u03C4\u1D1B', u: '\u03C5\u057D\u1D1C\u00F9\u00FA\u00FB\u00FC\u0173', v: '\u03BD\u1D20\u2174', w: '\u0461\u051D\u1D21', x: '\u0445\u03C7\u2179', y: '\u0443\u04AF\u028F\u03B3\u00FD\u00FF', z: '\u1D22\u0290\u017E\u017A'
};
for (const k in pairs) for (const ch of pairs[k]) HOMO[ch] = k;
Object.assign(HOMO, { '\u0410': 'A', '\u0412': 'B', '\u0415': 'E', '\u041A': 'K', '\u041C': 'M', '\u041D': 'H', '\u041E': 'O', '\u0420': 'P', '\u0421': 'C', '\u0422': 'T', '\u0425': 'X', '\u0406': 'I', '\u0408': 'J', '\u0405': 'S', '\u04AE': 'Y', '\u0391': 'A', '\u0392': 'B', '\u0395': 'E', '\u0396': 'Z', '\u0397': 'H', '\u0399': 'I', '\u039A': 'K', '\u039C': 'M', '\u039D': 'N', '\u039F': 'O', '\u03A1': 'P', '\u03A4': 'T', '\u03A5': 'Y', '\u03A7': 'X', '\u0555': 'O', '\u054D': 'U', '\u2160': 'I', '\u216C': 'L', '\u216D': 'C', '\u216E': 'D', '\u216F': 'M' });
const INVIS = /[\p{Cf}\u00AD\u034F\u115F\u1160\u17B4\u17B5\u180E\u2800\u3164\uFE00-\uFE0F\uFFA0]/gu;
const LEET = { '0': ['o'], '1': ['i', 'l'], '3': ['e'], '4': ['a'], '5': ['s'], '7': ['t'], '8': ['b'], '9': ['g'], '@': ['a'], '$': ['s'], '!': ['i'], '|': ['l', 'i'], '+': ['t'], '\u20AC': ['e'], '\u00A2': ['c'], '\u00A3': ['l'] };
const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']; const NEIGH = {};
KEYS.forEach((row, r) => [...row].forEach((c, i) => { NEIGH[c] = new Set(); for (const dr of [-1, 0, 1]) { const rw = KEYS[r + dr]; if (!rw) continue; for (const di of dr === 0 ? [-1, 1] : dr === -1 ? [-1, 0] : [0, 1]) if (rw[i + di]) NEIGH[c].add(rw[i + di]); } }));
const VOWELS = new Set('aeiou');
// ---------- critical (fraud-relevant) vocabulary, from the concept inventory ----------
let CRIT = null;
function crit() {
  if (CRIT) return CRIT; CRIT = new Set(); let c; try { c = require('./data/concepts.json').concepts; } catch (e) { c = {}; }
  for (const k in c) { for (const key in c[k].lem) { const w = key.split('#')[0]; if (/^[a-z]{4,}$/.test(w)) CRIT.add(w); } for (const p of c[k].phrases) for (const w of p.toLowerCase().split(/\s+/)) if (/^[a-z]{4,}$/.test(w) && L.has(w)) CRIT.add(w); }
  ['verify', 'account', 'password', 'congratulations', 'transfer', 'urgent', 'security', 'suspended', 'restricted', 'confirm', 'payment', 'winner', 'prize', 'bitcoin', 'whatsapp', 'immediately', 'official', 'customer', 'service', 'details', 'update', 'activate', 'unlock', 'bonus', 'reward', 'delivery', 'investment', 'guaranteed', 'profit', 'loan', 'refund', 'claim', 'access'].forEach(w => CRIT.add(w));
  return CRIT;
}
let PROTECT = null; const protectFn = w => { if (PROTECT === null) { try { PROTECT = require('./entities').isKnownName; } catch (e) { PROTECT = () => false; } } return PROTECT(w); };
// ---------- distance ----------
function cost(a, b, limit) { // weighted Damerau-Levenshtein with keyboard, vowel and doubled-letter awareness
  const n = a.length, m = b.length; if (Math.abs(n - m) > limit) return limit + 1;
  let p2 = null, p1 = Array.from({ length: m + 1 }, (_, j) => j), cur;
  for (let i = 1; i <= n; i++) {
    cur = [i]; let rowMin = i; const ca = a[i - 1];
    for (let j = 1; j <= m; j++) {
      const cb = b[j - 1]; let sub = ca === cb ? 0 : NEIGH[ca] && NEIGH[ca].has(cb) ? 0.5 : VOWELS.has(ca) && VOWELS.has(cb) ? 0.7 : 1;
      let v = Math.min(p1[j - 1] + sub, p1[j] + (ca === a[i - 2] || ca === cb ? 0.5 : 1), cur[j - 1] + (cb === b[j - 2] || cb === ca ? 0.5 : 1));
      if (i > 1 && j > 1 && ca === b[j - 2] && a[i - 2] === cb) v = Math.min(v, p2[j - 2] + 0.6);
      cur[j] = v; if (v < rowMin) rowMin = v;
    }
    if (rowMin > limit) return limit + 1; p2 = p1; p1 = cur;
  }
  return p1[m];
}
const bits = w => { let m = 0; for (let i = 0; i < w.length; i++) { const c = w.charCodeAt(i) - 97; if (c >= 0 && c < 26) m |= 1 << c; } return m; };
function phon(w) {
  w = w.toLowerCase().replace(/[^a-z]/g, ''); if (!w) return '';
  w = w.replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/^wh/, 'w').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/(?:t|s)i(?:o|ou)n/g, 'xn').replace(/tch/g, 'x').replace(/sh|ch/g, 'x').replace(/th/g, 't').replace(/dg/g, 'j').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/q/g, 'k').replace(/z/g, 's').replace(/gh/g, '').replace(/x(?!n)/g, 'ks').replace(/(.)\1+/g, '$1').replace(/s$/, '');
  return w[0] + w.slice(1).replace(/[aeiouyhw]/g, '');
}
// ---------- candidate dictionary ----------
let DICT = null, BYLEN = null, PH = null;
function dictionary() {
  if (DICT) return DICT; DICT = []; BYLEN = new Map(); PH = new Map(); const C = crit();
  for (const [w, [m, f]] of L.vocab()) {
    if (!/^[a-z]{3,16}$/.test(w)) continue; const proper = m & L.MASK.proper && !(m & ~(L.MASK.proper | 1 << 20)); if (proper) continue;
    if (f < 2 && !C.has(w) && !(m & ~(L.MASK.n | L.MASK.v | L.MASK.a | L.MASK.r | 1 << 20))) continue; if (f < 2 && !C.has(w)) continue;
    const e = { w, f, m: bits(w), c: C.has(w) }; DICT.push(e); if (!BYLEN.has(w.length)) BYLEN.set(w.length, []); BYLEN.get(w.length).push(e);
    const k = phon(w); if (k.length >= 3) { if (!PH.has(k)) PH.set(k, []); PH.get(k).push(e); }
  }
  return DICT;
}
/** Ranked correction candidates for an unknown token: [{word, cost, conf, kind}] */
function suggest(token, opts = {}) {
  dictionary(); const w = token.toLowerCase(); if (!/^[a-z]{3,16}$/.test(w)) return [];
  const limit = w.length <= 4 ? 1.1 : w.length <= 7 ? 1.6 : 2.1, mw = bits(w), out = [], seen = new Set();
  for (let len = w.length - 2; len <= w.length + 2; len++) {
    const arr = BYLEN.get(len); if (!arr) continue;
    for (const e of arr) { let d = mw & ~e.m, c = 0; while (d) { c++; d &= d - 1; } if (c > 2) continue; const k = cost(w, e.w, limit); if (k <= limit) { out.push({ word: e.w, cost: k, f: e.f, crit: e.c, kind: kindOf(w, e.w) }); seen.add(e.w); } }
  }
  const pk = phon(w); if (pk.length >= 3 && PH.has(pk)) for (const e of PH.get(pk)) if (!seen.has(e.w) && Math.abs(e.w.length - w.length) <= 3) { const k = cost(w, e.w, 3.2); if (k <= 3.2) out.push({ word: e.w, cost: Math.max(k, 1.2), f: e.f, crit: e.c, kind: 'phonetic' }); }
  out.sort((a, b) => (a.cost - 0.12 * a.f - (a.crit ? 0.4 : 0)) - (b.cost - 0.12 * b.f - (b.crit ? 0.4 : 0)));
  const top = out.slice(0, 5); const second = top[1] ? top[1].cost - 0.12 * top[1].f : 9;
  top.forEach((c, i) => { const margin = Math.min(1, (i === 0 ? second - (c.cost - 0.12 * c.f) : 0) / 1.2); c.conf = +Math.max(0, Math.min(0.98, 0.93 - 0.3 * c.cost + 0.015 * c.f + (c.crit ? 0.12 : 0) + (c.kind === 'phonetic' && c.crit ? 0.15 : 0) + (i === 0 ? 0.08 * margin : -0.2) - (w.length <= 4 ? 0.12 : 0))).toFixed(2); });
  return top;
}
function kindOf(a, b) {
  if (a.length === b.length) { let d = 0, nb = 0, tr = false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { d++; if (NEIGH[a[i]] && NEIGH[a[i]].has(b[i])) nb++; if (i + 1 < a.length && a[i] === b[i + 1] && a[i + 1] === b[i]) tr = true; } if (tr && d === 2) return 'transposition'; if (nb === d) return 'keyboard'; return 'substitution'; }
  return a.length < b.length ? 'missing-letter' : 'extra-letter';
}
// ---------- run-together words ----------
const SHORT = new Set('a i to of in on at is it be by my me we he no so up us do go or an as am if ok'.split(' '));
function segment(w, max = 5) {
  w = w.toLowerCase(); if (w.length < 6 || !/^[a-z]+$/.test(w)) return null; const C = crit(), n = w.length, best = new Array(n + 1).fill(null); best[0] = { c: 0, p: [] };
  const wc = p => { if (SHORT.has(p)) return 2.6; if (p.length < 3) return 99; if (!L.has(p)) return 99; const f = L.freq(p); if (f < 2 && !C.has(p) && !L.isFunctionWord(p)) return 99; return 2.0 - 0.22 * f - (C.has(p) ? 0.5 : 0) + (p.length === 3 ? 0.5 : 0); };
  for (let i = 0; i < n; i++) { if (!best[i]) continue; for (let j = i + 1; j <= Math.min(n, i + 16); j++) { const k = wc(w.slice(i, j)); if (k >= 99) continue; const c = best[i].c + k; if (!best[j] || c < best[j].c) best[j] = { c, p: [...best[i].p, w.slice(i, j)] }; } }
  const r = best[n]; return r && r.p.length >= 2 && r.p.length <= max ? r.p : null;
}
// ---------- stages ----------
function defang(s, st) {
  let n = 0; const r = (re, f) => { s = s.replace(re, (...a) => { n++; return f(...a); }); };
  r(/\bhxxp(s?)(?=:|\[)/gi, (m, x) => 'http' + x); r(/\bh\*\*p(s?)/gi, (m, x) => 'http' + x); r(/\[\s*:\s*\]/g, () => ':'); r(/(?<=[\p{L}\d])\s?(?:\[\s*\.\s*\]|\(\s*\.\s*\)|\{\s*\.\s*\}|\[\s*dot\s*\]|\(\s*dot\s*\)|\{\s*dot\s*\})\s?(?=[\p{L}\d])/giu, () => '.');
  r(/(?<=[\p{L}\d])\s?(?:\[\s*at\s*\]|\(\s*at\s*\)|\{\s*at\s*\})\s?(?=[\p{L}\d])/giu, () => '@'); r(/(?<=[a-z0-9-])\s+dot\s+(?=(?:com|net|org|ng|top|xyz|click|link|info|site|online|icu|vip|co|io|me|support|gov)\b)/gi, () => '.');
  st.defang += n; return s;
}
function foldUnicode(s, st) {
  const inv = s.match(INVIS); if (inv) st.invisible += inv.length; s = s.replace(INVIS, ''); try { const f = s.normalize('NFKC'); if (f !== s) { for (let i = 0, j = 0; i < s.length && i < 4000; i++) if (s.charCodeAt(i) > 0x2000 && /[\uFF00-\uFFEF\u2100-\u214F\u2460-\u24FF]|[\uD835][\uDC00-\uDFFF]/.test(s[i] + (s[i + 1] || ''))) { st.styled++; break; } s = f; } } catch (e) { /* keep */ }
  return s.replace(/[\p{L}\p{M}]+/gu, tok => {
    if (/^[\x00-\x7F]+$/.test(tok)) return tok; const chars = [...tok]; const hasLatin = /[A-Za-z]/.test(tok), nonAscii = chars.filter(c => c.charCodeAt(0) > 127); const mapped = chars.map(c => HOMO[c] || c);
    const asciiForm = mapped.join(''), full = /^[A-Za-z]+$/.test(asciiForm);
    if (full && (hasLatin || L.has(asciiForm.toLowerCase()) && L.freq(asciiForm.toLowerCase()) >= 2)) { const hom = nonAscii.filter(c => HOMO[c]).length; if (hom) { st.homoglyph += hom; st.mixedScript = st.mixedScript || hasLatin; return asciiForm; } }
    // diacritics: fold only when the folded form is a plain English word that no Nigerian language list claims
    const f = tok.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); if (f !== tok && /^[A-Za-z]+$/.test(f) && L.has(f.toLowerCase()) && L.freq(f.toLowerCase()) >= 2 && !Lo.isLocal(f)) { st.diacritic++; return f; }
    return tok;
  });
}
const isAlphaTok = t => t.type === 'word' && /^[A-Za-z]+$/.test(t.t);
function rejoinSpaced(s, st, edits) {
  const toks = T.tokenize(s); const rep = []; let i = 0;
  while (i < toks.length) {
    if (toks[i].type === 'word' && toks[i].t.length === 1 && /[A-Za-z]/.test(toks[i].t)) {
      let j = i; while (j + 1 < toks.length && toks[j + 1].type === 'word' && toks[j + 1].t.length === 1 && /[A-Za-z]/.test(toks[j + 1].t) && /^[ .\-_*,\u00B7]{1,3}$/.test(s.slice(toks[j].e, toks[j + 1].s))) j++;
      // also accept dots/dashes parsed as punct between letters
      let run = [toks[i]]; let k = i;
      while (k + 1 < toks.length) { let nx = k + 1; if (toks[nx].type === 'punct' && /^[.\-_*\u00B7]$/.test(toks[nx].t) && toks[nx + 1] && toks[nx + 1].type === 'word' && toks[nx + 1].t.length === 1 && /[A-Za-z]/.test(toks[nx + 1].t) && toks[nx].s === toks[k].e) nx++; if (toks[nx] && toks[nx].type === 'word' && toks[nx].t.length === 1 && /[A-Za-z]/.test(toks[nx].t) && /^[ .\-_*\u00B7]{0,2}$/.test(s.slice(toks[k].e, toks[nx].s))) { run.push(toks[nx]); k = nx; } else break; }
      if (run.length >= 3) { const joined = run.map(x => x.t).join('').toLowerCase(); let ok = null;
        if (run.length <= 14 && (L.has(joined) && (L.freq(joined) >= 1 || A.has(joined)) || A.has(joined))) ok = joined; else if (run.length >= 5) { const sg = segment(joined, 6); if (sg) ok = sg.join(' '); }
        if (ok) { rep.push({ s: run[0].s, e: run[run.length - 1].e, to: ok }); edits.push({ kind: 'spaced-letters', from: s.slice(run[0].s, run[run.length - 1].e), to: ok, conf: 0.9 }); st.spaced++; i = k + 1; continue; } }
    }
    i++;
  }
  for (let r = rep.length - 1; r >= 0; r--) s = s.slice(0, rep[r].s) + rep[r].to + s.slice(rep[r].e); return s;
}
function decodeLeet(w) {
  if (!/[\p{L}]/u.test(w) || !/[01345789@$!|+\u20AC\u00A2\u00A3]/.test(w)) return null; const chars = [...w.toLowerCase()]; const opts = chars.map(c => LEET[c] ? [...LEET[c], c] : [c]); let combos = [''];
  for (const o of opts) { const nx = []; for (const p of combos) for (const x of o) nx.push(p + x); combos = nx.length > 64 ? nx.slice(0, 64) : nx; }
  let best = null; for (const c of combos) if (/^[a-z]+$/.test(c) && c !== w.toLowerCase() && L.has(c) && (L.freq(c) >= 2 || crit().has(c))) { const sc = L.freq(c) + (crit().has(c) ? 3 : 0); if (!best || sc > best.sc) best = { w: c, sc }; }
  if (!best) { for (const c of combos) { if (!/^[a-z]+$/.test(c) || c === w.toLowerCase()) continue; const s = suggest(c); if (s[0] && s[0].conf >= 0.7 && s[0].cost <= 1.1) { const sc = s[0].conf; if (!best || sc > best.sc) best = { w: s[0].word, sc, typo: true }; } } }
  return best;
}
const squeezes = w => { const runs = w.match(/(.)\1*/g) || []; if (!runs.some(r => r.length > 2)) return null; let combos = ['']; for (const r of runs) { const opts = r.length > 2 ? [r[0], r[0] + r[0]] : [r]; const nx = []; for (const p of combos) for (const o of opts) nx.push(p + o); combos = nx; } return combos.slice(0, 32); };
const matchCase = (src, to) => src === src.toUpperCase() && src.length > 1 ? to.toUpperCase() : src[0] === src[0].toUpperCase() && src[0] !== src[0].toLowerCase() ? to[0].toUpperCase() + to.slice(1) : to;
/** Repairs text. Returns {text, original, edits, stats, deliberate, typoRate, obfuscation}. */
function repair(raw, opts = {}) {
  const original = String(raw == null ? '' : raw); const st = { invisible: 0, styled: 0, homoglyph: 0, diacritic: 0, defang: 0, spaced: 0, leet: 0, split: 0, segment: 0, repeat: 0, typo: 0, phonetic: 0, unknown: 0, mixedScript: false }; const edits = [];
  let s = foldUnicode(original, st); s = defang(s, st); s = rejoinSpaced(s, st, edits);
  const toks = T.tokenize(s); const words = toks.map(t => t.lc); const rep = []; let nWords = 0; const C = crit();
  // split-word rejoin (two or three fragments that make one word)
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]; if (!isAlphaTok(t) || rep.some(r => r.s <= t.s && r.e >= t.e)) continue;
    for (const span of [3, 2]) { const parts = toks.slice(i, i + span); if (parts.length < span || !parts.every((p, k) => isAlphaTok(p) && (k === 0 || s.slice(parts[k - 1].e, p.s) === ' '))) continue;
      const j = parts.map(p => p.lc).join(''); if (j.length < 5 || !L.has(j) || !(L.freq(j) >= 2 || C.has(j))) continue;
      const frag = parts.some(p => p.t.length <= 3 && !L.isFunctionWord(p.lc) && !SHORT.has(p.lc) || !L.has(p.lc)); const allKnown = parts.every(p => L.has(p.lc) && L.freq(p.lc) >= 2);
      if (frag || (allKnown && C.has(j) && span === 2 && parts[0].lc.length >= 3 && parts[1].lc.length >= 3 && !Lo.isLocal(parts[0].lc))) { rep.push({ s: parts[0].s, e: parts[span - 1].e, to: matchCase(parts[0].t, j), kind: 'split-word', from: s.slice(parts[0].s, parts[span - 1].e), conf: frag ? 0.85 : 0.7 }); st.split++; i += span - 1; break; }
    }
  }
  const covered = t => rep.some(r => r.s <= t.s && r.e >= t.e);
  const M = require('./morph'); const validWord = w => L.has(w) || M.lemmatize(w).some(l => l.feat !== 'unknown' && L.has(l.lemma || l.w || '') ) || (w.endsWith('s') && L.has(w.slice(0, -1)));
  // Messages that contain Pidgin/Hausa/Yoruba/Igbo are never typo-corrected towards English (only deliberate obfuscation is undone).
  const lid = Lo.identify(toks.filter(t => t.type === 'word').map(t => t.t)); const nonEn = Math.max(lid.scores.pcm || 0, lid.scores.ha || 0, lid.scores.yo || 0, lid.scores.ig || 0) >= 0.12; const general = !!opts.general;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]; if (t.type !== 'word' || covered(t)) continue; nWords++; const w = t.lc;
    if (L.has(w) && !/\d/.test(w) || validWord(w) && !/\d/.test(w) || A.has(w) || Lo.isLocal(w) || /^[A-Z][A-Z0-9]{1,}$/.test(t.t) && !/[01345789@$!|+]/.test(t.t.replace(/[0-9]+$/, '')) || /^\d+[a-z]{1,3}$/i.test(w) || /^\d+(?:st|nd|rd|th)$/.test(w) || /^\d+[a-z]{0,2}$/.test(w) && A.has(w)) continue;
    const sentenceStart = i === 0 || /^[.!?]$/.test((toks[i - 1] || {}).t || '');
    if (/^[A-Z][a-z]+[A-Za-z]*$/.test(t.t) && !/[01345789@$!|+]/.test(t.t) && !(sentenceStart && validWord(w))) continue; if (protectFn(w)) continue;
    let to = null, kind = '', conf = 0;
    const hasLeet = /[01345789@$!|+\u20AC\u00A2\u00A3]/.test(w) && /\p{L}/u.test(w);
    if (hasLeet) { const d = decodeLeet(w); if (d) { to = d.w; kind = d.typo ? 'leet+typo' : 'leet'; conf = d.typo ? 0.75 : 0.9; if (!d.typo || true) st.leet++; } }
    if (!to && !nonEn && /^[a-z]+$/.test(w) && w.length >= 3) {
      const sq = squeezes(w); if (sq) { const hit = sq.find(c => L.has(c) && (L.freq(c) >= 2 || C.has(c)) || A.has(c)); if (hit) { to = hit; kind = 'repeated-letters'; conf = 0.9; st.repeat++; } else { for (const c of sq) { const sg = suggest(c); if (sg[0] && sg[0].conf >= 0.7 && sg[0].cost <= 1.1) { to = sg[0].word; kind = 'repeated-letters+typo'; conf = sg[0].conf - 0.05; st.repeat++; break; } } } }
      if (!to) { const sg = suggest(w); if (sg[0] && sg[0].conf >= 0.8 && (general || C.has(sg[0].word) || A.has(sg[0].word))) { to = sg[0].word; kind = sg[0].kind; conf = sg[0].conf; if (kind === 'phonetic') st.phonetic++; else st.typo++; } }
      if (!to && w.length >= 7) { const sg = segment(w); if (sg && sg.every(p => p.length >= 3 || SHORT.has(p)) && (general || sg.some(p => C.has(p)) || w.length >= 10)) { to = sg.join(' '); kind = 'run-together'; conf = 0.8; st.segment++; } }
      if (!to) { const sg = suggest(w); if (sg[0] && sg[0].conf >= (opts.minConf || 0.62) && (general || C.has(sg[0].word) || A.has(sg[0].word))) { to = sg[0].word; kind = sg[0].kind; conf = sg[0].conf; if (kind === 'phonetic') st.phonetic++; else st.typo++; } }
    }
    if (!to && /[-_.*]/.test(w)) { const j = w.replace(/[-_.*]/g, ''); if (j !== w && L.has(j) && L.freq(j) >= 2 && !w.split(/[-_.*]/).every(x => L.has(x))) { to = j; kind = 'inserted-punctuation'; conf = 0.8; st.split++; } }
    if (to) rep.push({ s: t.s, e: t.e, to: matchCase(t.t, to), kind, from: t.t, conf }); else st.unknown++;
  }
  rep.sort((a, b) => a.s - b.s); for (const r of rep) edits.push({ kind: r.kind, from: r.from, to: r.to, conf: r.conf });
  for (let r = rep.length - 1; r >= 0; r--) s = s.slice(0, rep[r].s) + rep[r].to + s.slice(rep[r].e);
  const tidy = s.replace(/([!?.,])\1{2,}/g, '$1$1').replace(/[ \t]{2,}/g, ' ').trim(); if (tidy !== s.trim() || /[!?.,]{3,}|\s{3,}/.test(original)) st.noise = 1; s = tidy;
  const deliberate = st.invisible + st.homoglyph + st.leet + st.spaced + st.defang + st.styled * 0.5 + st.split + (st.mixedScript ? 2 : 0);
  const obfuscation = Math.min(1, +(1 - Math.exp(-0.55 * deliberate)).toFixed(3));
  return { text: s, original, edits, stats: st, deliberate, typoRate: nWords ? +((st.typo + st.phonetic + st.repeat) / nWords).toFixed(3) : 0, obfuscation, changed: s !== original };
}
module.exports = { repair, suggest, segment, phon, cost, crit, foldUnicode, defang, HOMO };
