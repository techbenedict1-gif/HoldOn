'use strict';
// Word-sense accuracy on the authored gold smoke set (dev/test split reported separately). usage: node --no-warnings tools/lang/eval_wsd.js [--json out]
const fs = require('fs'), S = require('../../overlay/src/lib/lang/semantic'), Sy = require('../../overlay/src/lib/lang/syntax');
const G = JSON.parse(fs.readFileSync(__dirname + '/../../data/lang/eval/wsd_gold.json', 'utf8')); const res = { d: [0, 0], t: [0, 0] }, errs = [];
for (const [sp, sent, w, rx] of G.items) { const tk = Sy.tagSentence(sent), i = tk.findIndex(x => x.t.toLowerCase() === w); const r = i >= 0 ? S.wsd(tk, i) : null; const ok = !!(r && new RegExp(rx, 'i').test(r.sense.gloss || '')); res[sp][1]++; if (ok) res[sp][0]++; else errs.push({ sent, picked: r && r.sense.gloss.slice(0, 60) }); }
const out = { dev: res.d, test: res.t, accuracy_dev: +(res.d[0] / res.d[1]).toFixed(3), accuracy_test: +(res.t[0] / res.t[1]).toFixed(3), errors: errs, note: 'authored smoke set, tiny; not a benchmark' };
console.log(JSON.stringify(out, null, 1)); const j = process.argv.indexOf('--json'); if (j > 0) fs.writeFileSync(process.argv[j + 1], JSON.stringify(out, null, 1));
