'use strict';
// Verifies the JS tagger against UD gold (gold tokens). usage: node --no-warnings tools/pos/eval_js.js <file.conllu> [--json out]
const fs = require('fs'), P = require('../../overlay/src/lib/lang/pos_ml');
const sents = []; let cur = []; for (const ln of fs.readFileSync(process.argv[2], 'utf8').split('\n')) { if (!ln) { if (cur.length) sents.push(cur); cur = []; } else if (ln[0] !== '#') { const f = ln.split('\t'); if (/[-.]/.test(f[0])) continue; cur.push([f[1], f[3]]); } } if (cur.length) sents.push(cur);
let c = 0, n = 0; const per = {}, conf = {}; const t0 = Date.now();
for (const s of sents) { const pr = P.tag(s.map(x => x[0])); s.forEach(([w, t], i) => { n++; per[t] = per[t] || [0, 0]; per[t][1]++; if (pr[i] === t) { c++; per[t][0]++; } else { const k = t + '>' + pr[i]; conf[k] = (conf[k] || 0) + 1; } }); }
const ms = Date.now() - t0, res = { file: process.argv[2].split('/').pop(), tokens: n, accuracy: +(c / n).toFixed(4), tokens_per_sec: Math.round(n / (ms / 1000)), perTag: Object.fromEntries(Object.entries(per).map(([k, v]) => [k, +(v[0] / v[1]).toFixed(3)])), topConfusions: Object.entries(conf).sort((a, b) => b[1] - a[1]).slice(0, 8) };
console.log(JSON.stringify(res)); const i = process.argv.indexOf('--json'); if (i > 0) fs.writeFileSync(process.argv[i + 1], JSON.stringify(res, null, 1));
