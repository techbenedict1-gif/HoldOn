/* HoldOn on-device classifier: hashed word, bigram and character features -> multinomial logistic regression.
   The same featurize() is used for training (tools/train.js) and in the app, so they can never drift apart. */
const DIM = 8192;
const fnv = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const TLD = '(?:com|net|org|ng|top|xyz|click|link|info|site|online|icu|vip|buzz|co|io|me|ly|gl|ee|cc|cfd|sbs|live|shop|app|support|work)';
const URLRE = new RegExp('https?:\\/\\/\\S+|www\\.\\S+|\\b[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.' + TLD + '\\b\\S*', 'g');
const BADTLD = /\.(?:top|xyz|click|link|icu|vip|buzz|cfd|sbs|site|support|work|info)\b/;
function norm(t) {
  const hasBad = BADTLD.test(t.toLowerCase());
  const s = t.toLowerCase().replace(URLRE, ' urltok ').replace(/\+?\d[\d\s().-]{7,}\d/g, ' phonetok ')
    .replace(/[\u20A6$\u00A3\u20AC\u20B9]\s?[\d,]+(?:\.\d+)?|\b\d[\d,]{2,}\b/g, ' amttok ').replace(/\d+/g, ' numtok ')
    .replace(/[^a-z\u00C0-\u024F\s']/g, ' ').replace(/\s+/g, ' ').trim();
  return { s, hasBad };
}
function features(text) {
  const { s, hasBad } = norm(String(text)); const w = s.split(' ').filter(Boolean); const f = new Map();
  const add = (k, v = 1) => { const i = fnv(k) % DIM; f.set(i, (f.get(i) || 0) + v); };
  w.forEach(x => add('u:' + x));
  for (let i = 0; i < w.length - 1; i++) add('b:' + w[i] + '_' + w[i + 1]);
  w.forEach(x => { if (x.length >= 5) { const p = '^' + x + '$'; for (let i = 0; i < p.length - 2; i++) add('c:' + p.slice(i, i + 3), .5); } });
  if (/urltok/.test(s)) add('f:url', 2); if (hasBad) add('f:badtld', 2); if (w.length < 6) add('f:short'); if (w.length > 40) add('f:long');
  let n = 0; f.forEach(v => n += v * v); n = Math.sqrt(n) || 1; f.forEach((v, k) => f.set(k, v / n));
  return f;
}
function predict(model, text) {
  const C = model.classes.length, f = features(text), z = new Array(C);
  for (let c = 0; c < C; c++) { let s = model.b[c]; f.forEach((v, i) => { s += model.w[c * DIM + i] * v; }); z[c] = s; }
  const m = Math.max(...z); const ex = z.map(x => Math.exp(x - m)); const sum = ex.reduce((a, x) => a + x, 0); const p = ex.map(x => x / sum);
  const probs = {}; model.classes.forEach((c, i) => { probs[c] = p[i]; });
  const li = model.classes.indexOf('legit'); const scam = 1 - p[li];
  let best = -1, bi = -1; for (let c = 0; c < C; c++) if (c !== li && p[c] > best) { best = p[c]; bi = c; }
  return { scam, top: model.classes[bi], topP: best, probs };
}
module.exports = { DIM, features, predict, norm };
