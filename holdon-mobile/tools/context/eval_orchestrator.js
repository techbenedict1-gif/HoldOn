'use strict';
// Evaluates assessUnified (enforced vs V1) on all sets with the SAME 60/40 real-group split used for training. usage: node --no-warnings tools/context/eval_orchestrator.js [--json out]
const fs = require('fs'), crypto = require('crypto'), O = require('../../overlay/src/lib/orchestrator'), D = require('../../overlay/src/lib/detect');
const rd = f => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse);
const { grp } = require('../lib/split');
const S = { sealed: rd('data/sealed.jsonl'), dev: rd('data/dev.jsonl'),
  real_ham_heldout: rd('data/real_local/exais.jsonl').filter(r => r.direction === 'receive' && !r.label_conflict && r.orig_label === 'HAM' && grp(r.x) >= 60).map(r => ({ x: r.x, y: 'legit' })),
  real_scam_heldout: rd('data/real_local/psyscam.jsonl').filter(r => grp(r.x) >= 60).map(r => ({ x: r.x, y: 'scam' })) };
const res = {}; let lat = 0, n = 0;
for (const [k, rows] of Object.entries(S)) { let v1a = 0, ena = 0, sh = 0, pos = 0; for (const r of rows) { const t = Date.now(); const u = O.assessUnified(r.x, { enforce: true }); lat += Date.now() - t; n++; const a = D.assess(r.x); const al = !!(a.alarm || a.state === 'scam' || a.state === 'warn'); v1a += al; ena += u.alarm; if (u.shadow.wouldDowngradeV1) sh++; if (r.y === 'scam') pos++; }
  res[k] = { n: rows.length, truth: rows[0].y === undefined ? '' : (k.includes('scam') ? 'all scam' : k.includes('ham') ? 'all legit' : pos + ' scam'), v1_alarms: v1a, unified_alarms: ena, downgraded: sh }; }
const sc = r => r; const ev = (k, y) => { const rows = S[k], a = rows.map(r => { const u = O.assessUnified(r.x, { enforce: true }), v = D.assess(r.x); return { y: r.y, v1: !!(v.alarm || v.state === 'scam' || v.state === 'warn'), un: u.alarm }; }); const P = a.filter(x => x.y === 'scam'), N = a.filter(x => x.y === 'legit'); return { recall_v1: +(P.filter(x => x.v1).length / P.length).toFixed(3), recall_unified: +(P.filter(x => x.un).length / P.length).toFixed(3), fa_v1: N.filter(x => x.v1).length, fa_unified: N.filter(x => x.un).length, legit: N.length }; };
res.sealed_detail = ev('sealed'); res.dev_detail = ev('dev'); res.mean_ms_per_message = +(lat / n).toFixed(2);
console.log(JSON.stringify(res, null, 1)); const i = process.argv.indexOf('--json'); if (i > 0) fs.writeFileSync(process.argv[i + 1], JSON.stringify(res, null, 1));
