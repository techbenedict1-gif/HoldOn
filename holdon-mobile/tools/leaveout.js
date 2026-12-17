/* How well does it catch scam STORIES AND WORDING IT HAS NEVER SEEN?  node tools/leaveout.js [n]
   Trains on 50 stories using 60% of the phrase variants, then tests on (a) the same stories and phrases, (b) the same stories with unseen phrasing,
   (c) 16 stories the model never saw, in unseen phrasing. Synthetic, so treat as a relative measure. Real traffic is the real test. */
const { make, FAMS, STORIES, HOLDOUT_IDS, setSeed } = require('./corpus_v3.js');
const { train, LIB, predict } = require('./trainlib.js');
const { tactics } = require(LIB + '/tactics.js'); const E = require(LIB + '/engine.js');
const N = +(process.argv[2] || 300000);
const seen = STORIES.filter(s => !HOLDOUT_IDS.includes(s.id)), unseen = STORIES.filter(s => HOLDOUT_IDS.includes(s.id));
const classes = ['legit', ...FAMS];
setSeed(11); const model = train({ sampleFn: make({ stories: seen, part: 'train' }), classes, n: N, epochs: 1, setSeed, seeds: () => 11, log: console.log });
function evalSet(name, cfg) {
  setSeed(99); const f = make(cfg); const rows = []; for (let i = 0; i < 12000; i++) { const s = f(); rows.push({ pos: s.y !== 'legit', ml: predict(model, s.x).scam * 100, tac: tactics(s.x).score, rules: E.analyzeText(s.x).score }); }
  const ens = r => Math.max(r.rules, Math.min(r.ml, r.rules >= 15 ? 95 : 69), Math.min(r.tac, 75));
  const at = fn => { const neg = rows.filter(r => !r.pos).map(fn).sort((a, b) => a - b); const thr = neg[Math.floor(neg.length * .99)] + 1e-9; const pos = rows.filter(r => r.pos); const rec = pos.filter(r => fn(r) > thr).length / pos.length; const acc = rows.filter(r => (fn(r) >= 50) === r.pos).length / rows.length; return { rec, thr, acc }; };
  const out = {}; for (const [k, fn] of [['rules', r => r.rules], ['tactics', r => r.tac], ['model', r => r.ml], ['ensemble', ens]]) out[k] = at(fn);
  console.log(name.padEnd(34), Object.entries(out).map(([k, v]) => `${k} recall@1%FPR ${(v.rec * 100).toFixed(1)}% (acc ${(v.acc * 100).toFixed(1)}%)`).join(' | '));
  return out;
}
console.log('\nRecall of scams when at most 1% of legitimate messages may be wrongly flagged:');
evalSet('(a) seen stories, seen phrasing', { stories: seen, part: 'train' });
evalSet('(b) seen stories, UNSEEN phrasing', { stories: seen, part: 'test' });
evalSet('(c) UNSEEN stories, UNSEEN phrasing', { stories: unseen, part: 'test' });
