/* Trains the learned decision layer.  node tools/stack_train.js [n]  -> src/lib/stacker.json
   The stacker only ever sees samples from a different random stream than the language model, and half the time the model's opinion is hidden from it,
   so it cannot simply copy the model. It is then judged on hand-written messages and the fairness audit, which it never saw. */
const fs = require('fs'), path = require('path');
const LIB = fs.existsSync(path.join(__dirname, '../src/lib/ml.js')) ? '../src/lib' : '../overlay/src/lib';
const model = require(LIB + '/model.json'), E = require(LIB + '/engine'), { tactics } = require(LIB + '/tactics'), { predict } = require(LIB + '/ml'), ST = require(LIB + '/stack'), D = require(LIB + '/detect'), { normalizeText } = require(LIB + '/normalize');
const { make, setSeed } = require('./corpus_v3.js'), core = require('./make_corpus.js'), SL = require('./slices.js');
const N = +(process.argv[2] || 250000);
const feat = (text, hideMl) => { const x = normalizeText(text); const r = E.analyzeText(x), t = tactics(x), ml = hideMl ? null : predict(model, x); return { v: ST.vector(r, t, ml, x), r, t }; };
setSeed(31337); const f = make({ part: 'all' }); const S = { names: ST.NAMES, w: new Array(ST.NAMES.length).fill(0), b: -1 };
const data = []; for (let i = 0; i < N; i++) { const s = f(); data.push({ y: s.y === 'legit' ? 0 : 1, ...feat(s.x, Math.random() < 0.4) }); if (i % 50000 === 0) process.stdout.write('.'); }
console.log(' features ready');
const W0 = 4; // an honest message wrongly accused counts 4x
for (let ep = 0; ep < 6; ep++) { const lr = 0.4 / (1 + ep); data.sort(() => Math.random() - .5); let loss = 0; for (const d of data) { const p = ST.predictStack(S, d.v), wt = d.y ? 1 : W0, g = (p - d.y) * wt; loss += -Math.log(Math.max(1e-9, d.y ? p : 1 - p)) * wt; for (let i = 0; i < d.v.length; i++) S.w[i] -= lr * (g * d.v[i] + 1e-5 * S.w[i]); S.b -= lr * g; } console.log('epoch', ep + 1, 'loss', (loss / data.length).toFixed(4)); }
// ----- judge on data the stacker never saw -----
const SETS = ['test_handwritten', 'test_fresh', 'test_adversarial', 'test_blind']; const hw = []; for (const n of SETS) for (const [y, x] of require('../data/' + n + '.js')) hw.push({ y: y === 'legit' ? 0 : 1, x });
core.setSeed(4242); const audit = []; for (const s of SL) for (let i = 0; i < 160; i++) audit.push(core.noise(core.fill(core.pick(s.audit))));
const evalT = T => { let tp = 0, fp = 0, fn = 0; for (const h of hw) { const d = feat(h.x, false); const p = ST.predictStack(S, d.v); const hit = p >= T && (d.t.asks.length > 0 || d.r.hits.some(q => q.r.w >= .3)); if (hit && h.y) tp++; else if (hit) fp++; else if (h.y) fn++; } let af = 0; for (const x of audit) { const d = feat(x, false); const p = ST.predictStack(S, d.v); if (p >= T && (d.t.asks.length > 0 || d.r.hits.some(q => q.r.w >= .3))) af++; } return { T, recall: tp / (tp + fn), fp, afp: af / audit.length }; };
console.log('\nthreshold  scams caught (hand-written)  honest hand-written flagged  honest-group audit flagged');
for (const T of [0.5, 0.7, 0.8, 0.9, 0.95, 0.98, 0.99]) { const r = evalT(T); console.log(String(T).padEnd(10), (r.recall * 100).toFixed(1).padStart(6) + '%', ' '.repeat(18), String(r.fp).padStart(3) + '/98', ' '.repeat(16), (r.afp * 100).toFixed(2) + '%'); }
S.trained = new Date().toISOString().slice(0, 10); S.n = N; S.w = S.w.map(x => Math.round(x * 1e4) / 1e4); S.b = Math.round(S.b * 1e4) / 1e4;
fs.writeFileSync(path.join(__dirname, LIB + '/stacker.json'), JSON.stringify(S)); console.log('\nsaved stacker.json');
