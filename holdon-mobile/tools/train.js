/* Train: node tools/train.js [corpus.jsonl]   (jsonl lines: {"y":"label","x":"text"})  -> src/lib/model.json */
const fs = require('fs'), path = require('path');
const LIB = fs.existsSync(path.join(__dirname, '../src/lib/ml.js')) ? '../src/lib' : '../overlay/src/lib';
const { DIM, features, predict } = require(LIB + '/ml.js');
const file = process.argv[2] || path.join(__dirname, '../data/corpus.jsonl');
const rows = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
const classes = ['legit', ...[...new Set(rows.map(r => r.y))].filter(c => c !== 'legit').sort()];
const C = classes.length, w = new Float32Array(C * DIM), b = new Float32Array(C);
const data = rows.map(r => ({ f: [...features(r.x)], y: classes.indexOf(r.y) }));
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const EPOCHS = 12, L2 = 1e-5;
for (let ep = 0; ep < EPOCHS; ep++) {
  const lr = 0.6 * (1 - ep / (EPOCHS + 2)); let loss = 0;
  for (let i = data.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [data[i], data[j]] = [data[j], data[i]]; }
  for (const d of data) {
    const z = new Array(C); for (let c = 0; c < C; c++) { let s = b[c]; for (const [i, v] of d.f) s += w[c * DIM + i] * v; z[c] = s; }
    const m = Math.max(...z); const ex = z.map(x => Math.exp(x - m)); const sum = ex.reduce((a, x) => a + x, 0); const p = ex.map(x => x / sum);
    loss -= Math.log(Math.max(1e-9, p[d.y]));
    for (let c = 0; c < C; c++) { const g = p[c] - (c === d.y ? 1 : 0); b[c] -= lr * g * .1; for (const [i, v] of d.f) { const k = c * DIM + i; w[k] -= lr * (g * v + L2 * w[k]); } }
  }
  console.log('epoch', ep + 1, 'loss', (loss / data.length).toFixed(4));
}
const r2 = x => Math.round(x * 100) / 100;
const model = { v: 1, trained: new Date().toISOString().slice(0, 10), n: rows.length, classes, b: [...b].map(r2), w: [...w].map(r2) };
fs.writeFileSync(path.join(__dirname, LIB + '/model.json'), JSON.stringify(model));
let ok = 0; for (const r of rows.slice(0, 2000)) { const p = predict(model, r.x); if ((p.scam < .5 ? 'legit' : p.top) === r.y) ok++; }
console.log('train-sample accuracy', (ok / 2000).toFixed(3), 'model KB', (JSON.stringify(model).length / 1024).toFixed(0));
