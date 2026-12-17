/* Who gets wrongly flagged?  node tools/fairness.js
   For every group of honest people, measures how often their LEGITIMATE messages are warned (score >= 50) or blocked (score >= 70),
   using wording the model was never trained on. A system that is only accurate on average can still be unfair to one group. */
const fs = require('fs'), path = require('path');
const LIB = fs.existsSync(path.join(__dirname, '../src/lib/ml.js')) ? '../src/lib' : '../overlay/src/lib';
const model = require(LIB + '/model.json'), D = require(LIB + '/detect');
const core = require('./make_corpus.js'), SL = require('./slices.js'), v2 = require('./corpus_v2.js');
core.setSeed(4242); const N = 160;
const rows = []; let worstWarn = 0, worstBlock = 0;
for (const s of SL) {
  let w = 0, b = 0, v = 0; for (let i = 0; i < N; i++) { const t = core.noise(core.fill(core.pick(s.audit))); const r = D.assess(t, model); if (r.alarm) w++; if (r.state === 'scam') b++; if (r.state === 'verify') v++; }
  rows.push([s.label, w / N, b / N, v / N]); worstWarn = Math.max(worstWarn, w / N); worstBlock = Math.max(worstBlock, b / N);
}
console.log('Honest messages wrongly flagged, by group (' + N + ' messages each, unseen wording)\n'); console.log('Group'.padEnd(44), 'alarmed'.padEnd(9), 'blocked'.padEnd(9), 'gentle check');
for (const [l, w, b, v] of rows) console.log(l.padEnd(44), (w * 100).toFixed(1).padStart(5) + '%   ', (b * 100).toFixed(1).padStart(5) + '%   ', (v * 100).toFixed(1).padStart(5) + '%');
const avg = i => rows.reduce((a, r) => a + r[i], 0) / rows.length;
console.log('\naverage'.padEnd(45), (avg(1) * 100).toFixed(1).padStart(5) + '%   ', (avg(2) * 100).toFixed(1).padStart(5) + '%');
console.log('worst group'.padEnd(44), (worstWarn * 100).toFixed(1).padStart(5) + '%   ', (worstBlock * 100).toFixed(1).padStart(5) + '%');
// scams in other languages must still be caught (otherwise "fair" just means "ignored")
let hit = 0, tot = 0; for (const k of Object.keys(v2.FOREIGN)) for (let i = 0; i < 40; i++) { tot++; if (D.assess(core.fill(core.pick(v2.FOREIGN[k])), model).alarm) hit++; }
console.log('\nscam recall on non-English / Pidgin scams (alarm level):', (hit / tot * 100).toFixed(1) + '%');
if (process.argv.includes('--json')) fs.writeFileSync(path.join(__dirname, '../data/fairness_report.json'), JSON.stringify({ n: N, rows, worstWarn, worstBlock, foreignRecall: hit / tot, date: new Date().toISOString().slice(0, 10) }, null, 1));
