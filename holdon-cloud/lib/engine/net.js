/* HoldOn neural text layer (AETHER semantic state). Hashed word, word-pair and character n-grams -> a small network with one hidden layer,
   trained in tools/train_net.py. This featurize() is used for BOTH training and the app, so they cannot drift apart. Runs offline. */
const DIM = 1 << 15;
const fnv = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
function clean(t) {
  return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ɓ]/g, 'b').replace(/[ɗ]/g, 'd').replace(/[ƙ]/g, 'k')
    .replace(/https?:\/\/\S+|www\.\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|ng|top|xyz|click|link|info|site|online|icu|vip|buzz|co|io|me|ly|cc|sbs|live|shop|app|support)\b\S*/g, ' urltok ')
    .replace(/\+?\d[\d\s().-]{8,}\d/g, ' phonetok ').replace(/(?:[\u20a6$\u00a3\u20ac]|\bn)\s?\d[\d,.]*k?\b|\b\d[\d,]*k\b|\b\d{1,3}(?:,\d{3})+\b/g, ' amttok ').replace(/\d+/g, ' numtok ')
    .replace(/[^a-z'*#?!\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
/** Returns the sorted, unique hashed feature indices present in the text. */
function featurize(text) {
  const w = clean(text).split(' ').filter(Boolean), f = new Set(); const add = k => f.add(fnv(k) % DIM);
  for (let i = 0; i < w.length; i++) {
    add('u' + w[i]); if (i) add('b' + w[i - 1] + '_' + w[i]); if (i > 1) add('s' + w[i - 2] + '_' + w[i]);
    const p = '<' + w[i] + '>'; for (let n = 3; n <= 4; n++) for (let j = 0; j + n <= p.length; j++) add('c' + p.slice(j, j + n));
  }
  return [...f].sort((a, b) => a - b);
}
let cache = null;
function decode(m) {
  if (cache && cache.m === m) return cache;
  const bytes = typeof Buffer !== 'undefined' ? Uint8Array.from(Buffer.from(m.w, 'base64')) : Uint8Array.from(atob(m.w), c => c.charCodeAt(0));
  return (cache = { m, w: new Int8Array(bytes.buffer) });
}
/** Probability (0..1) that a message is a scam. */
function probability(model, text) {
  const idx = featurize(text), { w } = decode(model), H = model.hidden, x = idx.length ? 1 / Math.sqrt(idx.length) : 0;
  let z = model.bias;
  for (let h = 0; h < H; h++) { let s = 0; for (const i of idx) s += w[i * H + h]; const a = s * model.scaleW * x + model.b1[h]; if (a > 0) z += a * model.w2[h]; }
  return 1 / (1 + Math.exp(-z / model.temperature));
}
module.exports = { DIM, clean, featurize, probability };
