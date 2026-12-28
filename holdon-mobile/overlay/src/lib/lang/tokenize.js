/* Tokeniser and sentence splitter. Keeps character offsets so every later stage can point back at the original text.
   Token types: word, num, time, money, phone, url, email, mention, emoji, punct. Leet-style characters (0 1 3 4 5 7 @ $ ! |) stay INSIDE a word token so
   "acc0unt" and "p@ssword" arrive as one token for the spelling engine to judge; plain trailing punctuation never attaches. */
const TLD = 'com|net|org|ng|top|xyz|click|link|info|site|online|icu|vip|buzz|co|io|me|ly|gl|ee|cc|cfd|sbs|live|shop|app|support|work|gov|edu|biz|store|tech|page|ws|tk|ml|ga|cf|gq';
const PATS = [
  ['url', '(?:https?:\\/\\/|hxxps?:\\/\\/|www\\.)[^\\s<>"\']+|\\b[a-z0-9][a-z0-9-]*(?:\\.[a-z0-9-]+)*\\.(?:' + TLD + ')(?:\\/[^\\s<>"\']*)?(?![\\p{L}\\d@-])'],
  ['email', '[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+'],
  ['time', '\\b\\d{1,2}(?:[:.]\\d{2})?\\s?(?:am|pm|AM|PM)\\b|\\b(?:[01]?\\d|2[0-3]):[0-5]\\d\\b'],
  ['money', '(?:[\\u20A6$\\u00A3\\u20AC]|\\bNGN\\s?|\\bUSD\\s?|\\bN(?=\\d))\\s?\\d[\\d,]*(?:\\.\\d+)?(?:\\s?[kKmM]\\b)?|\\b\\d[\\d,]*(?:\\.\\d+)?\\s?(?:naira|dollars?|usd|ngn|k)\\b'],
  ['phone', '\\+?\\d[\\d\\s().-]{8,}\\d'],
  ['num', '\\d+(?:[.,]\\d+)*(?![\\p{L}])'],
  ['mention', '[@#][\\p{L}][\\p{L}\\d_]{2,}'],
  ['word', '[\\p{L}@$\\d](?:[\\p{L}\\p{M}]|(?<=[\\p{L}\\d])[@$!|+\\d](?=[\\p{L}\\d])|[\'\\u2019\\-](?=\\p{L}))*\\d*'],
  ['emoji', '[\\u2600-\\u27BF\\u2B50\\uFE0F]|[\\uD83C-\\uD83E][\\uDC00-\\uDFFF]'],
  ['punct', '[^\\s]']
];
const RE = new RegExp(PATS.map(([n, p]) => '(?<' + n + '>' + p + ')').join('|'), 'giu');
function tokenize(text) {
  const s = String(text == null ? '' : text), out = []; RE.lastIndex = 0; let m;
  while ((m = RE.exec(s))) {
    const type = Object.keys(m.groups).find(k => m.groups[k] !== undefined), t = m[0];
    if (!t) { RE.lastIndex++; continue; }
    out.push({ t, s: m.index, e: m.index + t.length, type, lc: t.toLowerCase() });
  }
  return out;
}
const ABBR = new Set(['mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'no', 'vs', 'etc', 'eg', 'ie', 'inc', 'ltd', 'co', 'esq', 'hon', 'rev', 'engr', 'chief', 'alh', 'alhaji', 'barr', 'arc', 'pls', 'ref', 'tel', 'acct', 'approx', 'dept', 'govt', 'a.m', 'p.m']);
/** Splits text into sentences with offsets. Handles abbreviations (Dr. Ade), decimals (3.5), URLs, ellipses, newlines and bullet lines. */
function sentences(text) {
  const s = String(text == null ? '' : text), out = []; let start = 0; const n = s.length;
  const push = (a, b) => { while (a < b && /\s/.test(s[a])) a++; while (b > a && /\s/.test(s[b - 1])) b--; if (b > a) out.push({ text: s.slice(a, b), s: a, e: b }); };
  for (let i = 0; i < n; i++) {
    const c = s[i];
    if (c === '\n') { if (s[i + 1] === '\n' || /^\s*(?:[-*\u2022]|\d+[.)])\s/.test(s.slice(i + 1, i + 6)) || (i > start + 2 && /[.!?:]$/.test(s.slice(start, i).trim()))) { push(start, i); start = i + 1; } continue; }
    if (c === '.' || c === '!' || c === '?' || c === '\u2026') {
      let j = i; while (j + 1 < n && /[.!?\u2026"'\u201D)\]]/.test(s[j + 1])) j++;
      if (c === '.' && j === i) { // dot inside number, URL, domain or abbreviation?
        const prev = s.slice(Math.max(0, start), i), w = (prev.match(/([\p{L}.]+)$/u) || [, ''])[1].toLowerCase().replace(/\.$/, '');
        if (/\d$/.test(prev) && /^\d/.test(s.slice(i + 1))) continue; if (/^[a-z0-9-]/i.test(s.slice(i + 1, i + 2)) && !/\s/.test(s.slice(i + 1, i + 2))) continue; if (ABBR.has(w) || w.length === 1 && /[A-Za-z]/.test(w)) continue;
      }
      const rest = s.slice(j + 1); if (rest.length && !/^\s/.test(rest) && !/^["'\u201D)\]]/.test(rest)) { i = j; continue; }
      if (/^\s*[a-z]/.test(rest) && c === '.' && j === i && /^\s*(?:and|or|but|so|then)\b/i.test(rest) === false && /^[a-z]/.test(rest.trimStart()) && rest.trimStart().length && /[a-z]/.test(rest.trimStart()[0]) && !/^\s*\n/.test(rest) && false) continue;
      push(start, j + 1); start = j + 1; i = j;
    }
  }
  push(start, n); return out;
}
/** Contraction expansion used by the grammar layer: "don't" -> do + not. Returns the pieces or null. */
const CONTR = require('./data/closed.json').contractions;
const expandContraction = w => CONTR[w.toLowerCase().replace(/\u2019/g, "'")] || null;
module.exports = { tokenize, sentences, expandContraction };
