/* Train the deep network.  node tools/dnn_train.js --n 1500000 [--holdout] [--out file]
   --holdout trains on 50 stories and saves a model that has never seen 16 stories, for fair comparison (tools/dnn_eval.js). */
const fs = require('fs'), path = require('path');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const LIB = fs.existsSync(path.join(__dirname, '../src/lib/ml.js')) ? '../src/lib' : '../overlay/src/lib';
const { features } = require(LIB + '/ml.js'), dnn = require(fs.existsSync(path.join(__dirname, '../research/dnn.js')) ? '../research/dnn.js' : LIB + '/dnn.js'); const { make, FAMS, STORIES, HOLDOUT_IDS, setSeed } = require('./corpus_v3.js');
const N = +arg('n', 1500000), hold = process.argv.includes('--holdout'); const classes = ['legit', ...FAMS], C = classes.length;
const stories = hold ? STORIES.filter(s => !HOLDOUT_IDS.includes(s.id)) : STORIES; setSeed(hold ? 5150 : 9001); const sample = make({ stories, part: hold ? 'train' : 'all' });
const m = dnn.init(C, {}, 7), { D, H, H2 } = m; const G = { E: new Float32Array(m.E.length), W2: new Float32Array(m.W2.length), W3: new Float32Array(m.W3.length), W4: new Float32Array(m.W4.length), b1: new Float32Array(D), b2: new Float32Array(H), b3: new Float32Array(H2), b4: new Float32Array(C) };
const step = (w, g, grad, i, lr) => { g[i] += grad * grad; w[i] -= lr * grad / (Math.sqrt(g[i]) + 1e-6); };
let loss = 0, cnt = 0, t0 = Date.now();
for (let n = 0; n < N; n++) {
  const s = sample(), y = classes.indexOf(s.y); if (y < 0) continue; const f = [...features(s.x)]; const lr = 0.06 * (1 - n / N) + 0.004;
  const r = dnn.forward(m, f, true), p = r.p; loss -= Math.log(Math.max(1e-9, p[y])); cnt++;
  const d4 = new Float32Array(C); for (let c = 0; c < C; c++) d4[c] = p[c] - (c === y ? 1 : 0);
  const d3 = new Float32Array(H2); for (let k = 0; k < H2; k++) { let s2 = 0; for (let c = 0; c < C; c++) s2 += d4[c] * m.W4[k * C + c]; d3[k] = r.a3[k] > 0 ? s2 : 0; }
  const d2 = new Float32Array(H); for (let k = 0; k < H; k++) { let s2 = 0; for (let j = 0; j < H2; j++) s2 += d3[j] * m.W3[k * H2 + j]; d2[k] = r.a2[k] > 0 ? s2 : 0; }
  const d1 = new Float32Array(D); for (let k = 0; k < D; k++) { let s2 = 0; for (let j = 0; j < H; j++) s2 += d2[j] * m.W2[k * H + j]; d1[k] = r.z1[k] > 0 ? s2 : 0; }
  for (let k = 0; k < H2; k++) { for (let c = 0; c < C; c++) step(m.W4, G.W4, r.a3[k] * d4[c], k * C + c, lr); } for (let c = 0; c < C; c++) step(m.b4, G.b4, d4[c], c, lr);
  for (let k = 0; k < H; k++) { for (let j = 0; j < H2; j++) step(m.W3, G.W3, r.a2[k] * d3[j], k * H2 + j, lr); } for (let j = 0; j < H2; j++) step(m.b3, G.b3, d3[j], j, lr);
  for (let k = 0; k < D; k++) { for (let j = 0; j < H; j++) step(m.W2, G.W2, r.a1[k] * d2[j], k * H + j, lr); } for (let j = 0; j < H; j++) step(m.b2, G.b2, d2[j], j, lr);
  for (let k = 0; k < D; k++) step(m.b1, G.b1, d1[k], k, lr); for (const [i, v] of f) { const o = i * D; for (let k = 0; k < D; k++) step(m.E, G.E, d1[k] * v, o + k, lr); }
  if ((n + 1) % 100000 === 0) { console.log(`seen ${(n + 1).toLocaleString()} loss ${(loss / cnt).toFixed(4)} ${((Date.now() - t0) / 1000).toFixed(0)}s`); loss = 0; cnt = 0; }
}
const out = arg('out', hold ? '/tmp/dnn_holdout.json' : path.join(__dirname, '../research/dnn.json'));
fs.writeFileSync(out, JSON.stringify(dnn.exportModel(m, classes, { trained: new Date().toISOString().slice(0, 10), n: N, holdout: hold }))); console.log('saved', out, (fs.statSync(out).size / 1024).toFixed(0), 'KB');
