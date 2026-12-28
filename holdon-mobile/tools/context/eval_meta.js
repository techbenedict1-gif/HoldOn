'use strict';
// Effect of the metacognition downgrade (logic only; no training). Reports V1 vs metacognition-enforced vs context+metacognition on each set. usage: node --no-warnings tools/context/eval_meta.js [--json out]
const fs = require('fs'), c = require('crypto'), O = require('../../overlay/src/lib/orchestrator');
const rd = f => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse);
const { grp: g } = require('../lib/split');
const S = { dev: rd('data/dev.jsonl'), real_ham_heldout: rd('data/real_local/exais.jsonl').filter(r => r.direction === 'receive' && !r.label_conflict && r.orig_label === 'HAM' && g(r.x) >= 60).map(r => ({ x: r.x, y: 'legit' })),
  real_scam_heldout: rd('data/real_local/psyscam.jsonl').filter(r => g(r.x) >= 60).map(r => ({ x: r.x, y: 'scam' })) };
if (process.argv.includes('--sealed')) S.sealed = rd('data/sealed.jsonl');
const res = {};
for (const [k, rows] of Object.entries(S)) { const m = { n: rows.length, pos: rows.filter(r => r.y === 'scam').length, v1: [0, 0], meta: [0, 0], ctx_meta: [0, 0] };
  for (const r of rows) { const u = O.assessUnified(r.x, { enforce: false, enforceMeta: false }), sh = u.shadow, v1 = !!(u.v1.alarm || u.v1.state === 'scam' || u.v1.state === 'warn'), pos = r.y === 'scam' ? 0 : 1;
    const meta = v1 && !sh.metacognitionWouldDowngrade, both = v1 && !sh.metacognitionWouldDowngrade && !sh.wouldDowngradeV1; m.v1[pos] += v1; m.meta[pos] += meta; m.ctx_meta[pos] += both; }
  res[k] = m; }
console.log(JSON.stringify(res)); const i = process.argv.indexOf('--json'); if (i > 0) fs.writeFileSync(process.argv[i + 1], JSON.stringify(res, null, 1));
