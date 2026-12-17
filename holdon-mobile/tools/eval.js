/* Scores every detection variant on every hand-written test set.  node tools/eval.js [-v]
   Sets: tuned (rules were adjusted after seeing it), fresh (never used for tuning), adversarial (obfuscation, new methods, scary-but-legit). */
const fs = require('fs'), path = require('path');
const LIB = fs.existsSync(path.join(__dirname, '../src/lib/ml.js')) ? '../src/lib' : '../overlay/src/lib';
const model = require(LIB + '/model.json'), E = require(LIB + '/engine'), { predict } = require(LIB + '/ml'), { tactics } = require(LIB + '/tactics'), D = require(LIB + '/detect');
const SETS = { tuned: '../data/test_handwritten.js', fresh: '../data/test_fresh.js', adversarial: '../data/test_adversarial.js', blind: '../data/test_blind.js' };
const V = { rules: x => E.analyzeText(x).score, tactics: x => tactics(x).score, model: x => Math.round(predict(model, x).scam * 100), 'rules+model (old)': x => { const r = E.analyzeText(x).score, m = Math.round(predict(model, x).scam * 100); return Math.max(r, Math.min(m, r >= 15 ? 95 : 69)); }, ensemble: x => D.assess(x, model).score, 'ensemble (alarm only)': x => { const r = D.assess(x, model); return r.alarm ? r.score : Math.min(r.score, 39); } };
const THR = +(process.argv.find(a => a.startsWith('--thr='))||'--thr=50').slice(6);
const rows = {}; let verbose = process.argv.includes('-v');
for (const [name, f] of Object.entries(SETS)) { const T = require(path.join(__dirname, f)); rows[name] = T.map(([y, x]) => ({ y, x, s: Object.fromEntries(Object.entries(V).map(([k, fn]) => [k, fn(x)])) })); }
function m(rs, k) { let tp = 0, fp = 0, fn = 0, tn = 0; for (const r of rs) { const p = r.s[k] >= THR, pos = r.y !== 'legit'; if (p && pos) tp++; else if (p) fp++; else if (pos) fn++; else tn++; } const P = tp / (tp + fp || 1), R = tp / (tp + fn || 1); return { P, R, F: 2 * P * R / (P + R || 1), fp, neg: fp + tn, fn, pos: tp + fn }; }
console.log('threshold for "suspicious or worse":', THR);
for (const [name, rs] of [...Object.entries(rows), ['ALL', Object.values(rows).flat()]]) {
  console.log('\n' + name.toUpperCase() + ' (' + rs.length + ' messages)');
  for (const k of Object.keys(V)) { const r = m(rs, k); console.log('  ' + k.padEnd(18), 'precision', r.P.toFixed(2), 'recall', r.R.toFixed(2), 'F1', r.F.toFixed(2), '| false alarms', r.fp + '/' + r.neg, '| missed', r.fn + '/' + r.pos); }
}
if (verbose) for (const [name, rs] of Object.entries(rows)) { console.log('\n[' + name + '] ensemble errors'); for (const r of rs) { const p = r.s.ensemble >= THR, pos = r.y !== 'legit'; if (p !== pos) console.log(' ', pos ? 'MISSED' : 'FALSE ALARM', r.s.ensemble, '|', r.x.slice(0, 110)); } }
