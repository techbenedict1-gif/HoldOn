/* Does depth help?  Compares the linear model and the deep network on stories and wording NEITHER has seen.  node tools/dnn_eval.js [holdout.json]
   Reports AUC (1.0 is perfect separation) and scams caught when at most 1% of honest messages may be wrongly flagged. */
const fs = require('fs'), path = require('path');
const LIB = fs.existsSync(path.join(__dirname, '../src/lib/ml.js')) ? '../src/lib' : '../overlay/src/lib';
const { make, FAMS, STORIES, HOLDOUT_IDS, setSeed } = require('./corpus_v3.js'), { train, predict } = require('./trainlib.js'), dnn = require(fs.existsSync(path.join(__dirname, '../research/dnn.js')) ? '../research/dnn.js' : LIB + '/dnn.js');
const classes = ['legit', ...FAMS]; const seen = STORIES.filter(s => !HOLDOUT_IDS.includes(s.id)), unseen = STORIES.filter(s => HOLDOUT_IDS.includes(s.id));
setSeed(11); const lin = train({ sampleFn: make({ stories: seen, part: 'train' }), classes, n: 300000, epochs: 1, setSeed, seeds: () => 11 });
const net = dnn.loadModel(JSON.parse(fs.readFileSync(process.argv[2] || '/tmp/dnn_holdout.json', 'utf8')));
function auc(pos, neg) { const all = [...pos.map(s => [s, 1]), ...neg.map(s => [s, 0])].sort((a, b) => a[0] - b[0]); let r = 0, rs = 0; all.forEach((x, i) => { if (x[1]) rs += i + 1; }); return (rs - pos.length * (pos.length + 1) / 2) / (pos.length * neg.length); }
const rec = (pos, neg) => { const t = neg.slice().sort((a, b) => a - b)[Math.floor(neg.length * .99)]; return pos.filter(s => s > t).length / pos.length; };
function run(name, cfg) {
  setSeed(99); const f = make(cfg); const P = { lin: [], net: [], avg: [] }, N = { lin: [], net: [], avg: [] };
  for (let i = 0; i < 8000; i++) { const s = f(); const a = predict(lin, s.x).scam, b = dnn.predict(net, s.x, classes).scam, c = (a + b) / 2; const T = s.y === 'legit' ? N : P; T.lin.push(a); T.net.push(b); T.avg.push(c); }
  console.log(name.padEnd(36), ['lin', 'net', 'avg'].map(k => `${{ lin: 'linear', net: 'deep', avg: 'average' }[k]} AUC ${auc(P[k], N[k]).toFixed(4)} catch@1%FPR ${(rec(P[k], N[k]) * 100).toFixed(1)}%`).join(' | '));
}
run('(a) seen stories, seen phrasing', { stories: seen, part: 'train' }); run('(b) seen stories, UNSEEN phrasing', { stories: seen, part: 'test' }); run('(c) UNSEEN stories, UNSEEN phrasing', { stories: unseen, part: 'test' });
