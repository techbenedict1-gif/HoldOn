/* Which messages should a human label next?   node tools/active_learning.js messages.txt [n]
   Reads one message per line (for example the cloud review queue or consented samples), scores them, and prints the ones where the system is least sure
   or where its signals disagree. Labelling these first improves the model fastest and finds new scam types. */
const fs = require('fs'), path = require('path');
const LIB = fs.existsSync(path.join(__dirname, '../src/lib/ml.js')) ? '../src/lib' : '../overlay/src/lib';
const model = require(LIB + '/model.json'), D = require(LIB + '/detect');
const f = process.argv[2]; if (!f) { console.log('usage: node tools/active_learning.js messages.txt [n]'); process.exit(1); }
const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/).filter(x => x.length > 12); const rank = [];
for (const x of lines) { const r = D.assess(x, model); const disagree = Math.abs(r.rulesScore - Math.round(r.ml.scam * 100)); const unsure = 1 - Math.abs((r.confidence ? r.confidence.p : r.ml.scam) - 0.5) * 2; rank.push({ x, score: r.score, state: r.state, priority: +(unsure * 0.6 + disagree / 100 * 0.4).toFixed(3) }); }
rank.sort((a, b) => b.priority - a.priority); for (const r of rank.slice(0, +(process.argv[3] || 25))) console.log(r.priority, r.state.padEnd(7), String(r.score).padStart(3), '|', r.x.slice(0, 110));
