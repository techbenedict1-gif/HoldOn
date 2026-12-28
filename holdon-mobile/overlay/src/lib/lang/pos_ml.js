'use strict';
/* Trained UPOS tagger: averaged perceptron, trained on UD English-EWT train only (CC BY-SA 4.0; see data/lang/MODEL_SOURCES.md). Feature extraction must match tools/pos/train_pos.py.
   Measured (gold tokens): EWT test 94.2%, GUM test 94.0%, LinES test 92.4% (GUM/LinES = out-of-domain, evaluation only). Works on a token array; mobile-safe (static data via data.js). */
const D = require('./data');
let M = null; const model = () => (M = M || D.get('pos'));
function norm(w) { if (/^\d+$/.test(w) && w.length === 4) return '!YEAR'; if (/\d/.test(w)) return '!DIGITS'; if (w.startsWith('http') || w.startsWith('www.')) return '!URL'; return w.toLowerCase(); }
const isUp = c => c !== undefined && c !== '' && c === c.toUpperCase() && c !== c.toLowerCase();
function feats(words, i, t1, t2) {
  const w = words[i], n = norm(w), F = ['b', 'w=' + n, 's3=' + n.slice(-3), 's2=' + n.slice(-2), 's1=' + n.slice(-1), 'p1=' + n.slice(0, 1), 'p2=' + n.slice(0, 2), 't1=' + t1, 't1t2=' + t1 + '|' + t2, 't1w=' + t1 + '|' + n];
  F.push('cap=' + (isUp(w[0]) ? 1 : 0) + ((w === w.toUpperCase() && w !== w.toLowerCase()) ? 1 : 0) + (i === 0 ? 1 : 0)); F.push('hy=' + (w.includes('-') ? 1 : 0));
  for (const [d, nm] of [[-1, 'm1'], [-2, 'm2'], [1, 'a1'], [2, 'a2']]) { const j = i + d, x = j >= 0 && j < words.length ? norm(words[j]) : '!PAD'; F.push(nm + '=' + x); if (Math.abs(d) === 1) F.push(nm + 's3=' + x.slice(-3)); }
  return F;
}
/** words: string[] -> UPOS string[] */
function tag(words) {
  const m = model(), out = []; let t1 = '!S', t2 = '!S';
  for (let i = 0; i < words.length; i++) {
    let t = m.tagdict[norm(words[i])];
    if (t === undefined) { const sc = {}; for (const x of m.tags) sc[x] = 0; for (const f of feats(words, i, t1, t2)) { const r = m.w[f]; if (r) for (const k in r) sc[k] += r[k]; } let best = null; for (const x of m.tags) if (best === null || sc[x] > sc[best] || (sc[x] === sc[best] && x > best)) best = x; t = best; }
    out.push(t); t2 = t1; t1 = t;
  }
  return out;
}
module.exports = { tag, feats, norm, meta: () => model().meta };
