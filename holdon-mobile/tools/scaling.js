/* Does more training data help?  node tools/scaling.js 250000 1000000 ...
   Trains the production model at each size and tests it on the hand-written messages it has never seen. If the curve is flat, more synthetic data is wasted effort
   and the next gain must come from real data or better features. */
const fs = require('fs'), path = require('path');
const { make, FAMS, setSeed } = require('./corpus_v3.js'), { train, LIB, predict } = require('./trainlib.js'), { normalizeText } = require(LIB + '/normalize.js');
const classes = ['legit', ...FAMS]; const T = []; for (const f of ['test_handwritten', 'test_fresh', 'test_adversarial', 'test_blind']) for (const [y, x] of require('../data/' + f + '.js')) T.push([y !== 'legit', normalizeText(x)]);
const auc = (pos, neg) => { const all = [...pos.map(s => [s, 1]), ...neg.map(s => [s, 0])].sort((a, b) => a[0] - b[0]); let rs = 0; all.forEach((x, i) => { if (x[1]) rs += i + 1; }); return (rs - pos.length * (pos.length + 1) / 2) / (pos.length * neg.length); };
const rows = []; for (const n of process.argv.slice(2).map(Number)) {
  const t0 = Date.now(); setSeed(1000 + n % 997); const model = train({ sampleFn: make({ part: 'all' }), classes, n, epochs: 1, setSeed, seeds: () => 1000 + n % 997 });
  const pos = [], neg = []; for (const [p, x] of T) (p ? pos : neg).push(predict(model, x).scam); const th = neg.slice().sort((a, b) => a - b)[Math.floor(neg.length * .95)];
  const r = { examples: n, seconds: Math.round((Date.now() - t0) / 1000), auc: +auc(pos, neg).toFixed(4), catchAt5pctFalseAlarms: +(pos.filter(s => s > th).length / pos.length).toFixed(3) }; rows.push(r); console.log(JSON.stringify(r));
}
const f = path.join(__dirname, '../data/scaling_report.json'); const old = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : []; fs.writeFileSync(f, JSON.stringify([...old.filter(o => !rows.some(r => r.examples === o.examples)), ...rows].sort((a, b) => a.examples - b.examples), null, 1));
