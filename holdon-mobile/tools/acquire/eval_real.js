'use strict';
// Evaluates V1 (and the pattern layer, explanatory only) on ingested REAL data. usage: node --no-warnings tools/acquire/eval_real.js [--json out]
const fs = require('fs'), D = require('../../overlay/src/lib/detect'), H = require('../../overlay/src/lib/lang');
const rd = f => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse);
const run = rows => rows.map(r => { const a = D.assess(r.x), al = !!(a.alarm || a.state === 'scam' || a.state === 'warn'); let pat = false; try { pat = H.analyzeMessage(r.x).patterns.matches.some(m => m.score >= 0.4); } catch (e) {} return { r, al, pat, len: r.x.length }; });
const out = {};
const ex = rd('data/real_local/exais.jsonl').filter(r => r.direction === 'receive' && !r.label_conflict);
const e = run(ex), P = e.filter(x => x.r.orig_label === 'SPAM'), N = e.filter(x => x.r.orig_label === 'HAM');
const f = (a, k) => +(a.filter(x => x[k]).length / Math.max(1, a.length)).toFixed(3);
out.exais_inbound = { n: e.length, spam: P.length, ham: N.length, v1_spam_alarm_rate: f(P, 'al'), v1_ham_alarm_rate: f(N, 'al'), pat_spam_rate: f(P, 'pat'), pat_ham_rate: f(N, 'pat'), caveat: 'SPAM label = unsolicited/promo spam, not fraud; many telecom promos are legitimate-but-unwanted' };
const ps = run(rd('data/real_local/psyscam.jsonl')); out.psyscam_scam_reports = { n: ps.length, v1_recall: f(ps, 'al'), pattern_recall: f(ps, 'pat'), caveat: 'reports can be narrative, only positives' };
const byType = {}; for (const x of ps) { const t = (x.r.scam_type || 'unknown').slice(0, 30); (byType[t] = byType[t] || []).push(x); }
out.psyscam_by_type = Object.fromEntries(Object.entries(byType).filter(([, v]) => v.length >= 15).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => [k, { n: v.length, v1_recall: f(v, 'al') }]));
const bl = (a, lo, hi) => a.filter(x => x.len >= lo && x.len < hi); out.psyscam_by_length = Object.fromEntries([[0, 200], [200, 600], [600, 1e9]].map(([lo, hi]) => [lo + '-' + hi, { n: bl(ps, lo, hi).length, v1_recall: f(bl(ps, lo, hi), 'al') }]));
console.log(JSON.stringify(out, null, 1)); const i = process.argv.indexOf('--json'); if (i > 0) fs.writeFileSync(process.argv[i + 1], JSON.stringify(out, null, 1));
