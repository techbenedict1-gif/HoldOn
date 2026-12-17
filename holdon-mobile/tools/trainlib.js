const fs = require('fs'), path = require('path');
const LIB = fs.existsSync(path.join(__dirname, '../src/lib/ml.js')) ? '../src/lib' : '../overlay/src/lib';
const { DIM, features, predict } = require(LIB + '/ml.js');
/** Streaming softmax regression. sampleFn() returns {y,x}. Returns a model object. */
function train({ sampleFn, classes, n, epochs = 1, seeds = e => e, setSeed, log = () => {}, lr0 = 0.5, l2 = 1e-7, init = null, seen0 = 0, totalAll = 0, raw = false }) {
  const C = classes.length, w = init ? Float32Array.from(init.w) : new Float32Array(C * DIM), b = init ? Float32Array.from(init.b) : new Float32Array(C), total = totalAll || n * epochs; let seen = seen0, loss = 0, cnt = 0; const t0 = Date.now();
  for (let ep = 0; ep < epochs; ep++) {
    if (setSeed) setSeed(seeds(ep));
    for (let i = 0; i < n; i++) {
      const s = sampleFn(), y = classes.indexOf(s.y); if (y < 0) continue; const f = [...features(s.x)]; const lr = lr0 * (1 - seen / (total + 1)) + 0.02; seen++;
      const z = new Float64Array(C); for (let c = 0; c < C; c++) { let v = b[c]; const o = c * DIM; for (const [k, x] of f) v += w[o + k] * x; z[c] = v; }
      let m = -1e9; for (let c = 0; c < C; c++) if (z[c] > m) m = z[c]; let sum = 0; for (let c = 0; c < C; c++) { z[c] = Math.exp(z[c] - m); sum += z[c]; }
      for (let c = 0; c < C; c++) { const p = z[c] / sum; if (c === y) { loss -= Math.log(Math.max(1e-9, p)); cnt++; } const g = p - (c === y ? 1 : 0); if (Math.abs(g) < 1e-4) continue; b[c] -= lr * g * .1; const o = c * DIM; for (const [k, x] of f) w[o + k] -= lr * (g * x + l2 * w[o + k]); }
      if (seen % 200000 === 0) { log(`seen ${seen.toLocaleString()}/${total.toLocaleString()} loss ${(loss / cnt).toFixed(4)} ${((Date.now() - t0) / 1000).toFixed(0)}s`); loss = 0; cnt = 0; }
    }
  }
  if (raw) return { w, b };
  const r2 = x => Math.round(x * 100) / 100;
  return { v: 3, trained: new Date().toISOString().slice(0, 10), n: total, classes, b: [...b].map(r2), w: [...w].map(r2) };
}
module.exports = { train, LIB, predict };
