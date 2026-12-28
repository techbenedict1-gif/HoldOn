// FINAL test of the open context model on data not used for training or threshold selection. Compares V1 alone vs V1 + open veto (enforced).
const { DatabaseSync } = require('node:sqlite'), crypto = require('crypto'), fs = require('fs');
const db = new DatabaseSync('data/store/holdon_data.sqlite', { readOnly: true }); const detect = require('../../overlay/src/lib/detect'), orch = require('../../overlay/src/lib/orchestrator');
const al = v => v.alarm || v.state === 'scam' || v.state === 'warn'; const { grp } = require('../lib/split');
const thr = JSON.parse(fs.readFileSync('overlay/src/lib/context/context_model_open.json')).threshold;
const sel = (q, ...p) => db.prepare(q).all(...p).map(r => r.content);
const sets = {
  'ordinary tweets pcm (NaijaSenti test)': ['neg', sel("SELECT content FROM records WHERE source='naijasenti' AND source_split='test' AND leakage_flag=0 AND duplicate_group IS NULL AND language='pcm'")],
  'ordinary tweets yo': ['neg', sel("SELECT content FROM records WHERE source='naijasenti' AND source_split='test' AND leakage_flag=0 AND duplicate_group IS NULL AND language='yo'")],
  'ordinary tweets ig': ['neg', sel("SELECT content FROM records WHERE source='naijasenti' AND source_split='test' AND leakage_flag=0 AND duplicate_group IS NULL AND language='ig'")],
  'ordinary tweets ha': ['neg', sel("SELECT content FROM records WHERE source='naijasenti' AND source_split='test' AND leakage_flag=0 AND duplicate_group IS NULL AND language='ha'")],
  'real SMS HAM (ExAIS, group>=60)': ['neg', sel("SELECT content FROM records WHERE source='exais_funaab' AND source_label='HAM'").filter(t => grp(t) >= 60)],
  'real SMS SPAM (ExAIS, group>=60)': ['pos', sel("SELECT content FROM records WHERE source='exais_funaab' AND source_label='SPAM'").filter(t => grp(t) >= 60)],
  'real scam reports (PsyScam, group>=60)': ['pos', sel("SELECT content FROM records WHERE source='psyscam_d2'").filter(t => grp(t) >= 60)],
  'authored scams dev (synthetic)': ['pos', sel("SELECT content FROM records WHERE source='authored_dev' AND source_label='scam'")],
  'authored scams sealed (synthetic)': ['pos', sel("SELECT content FROM records WHERE source='authored_sealed' AND source_label='scam'")],
  'authored legit dev+sealed (synthetic)': ['neg', sel("SELECT content FROM records WHERE source IN ('authored_dev','authored_sealed') AND source_label!='scam'")]
};
const run = (name, thr) => { orch.setContextModel(name, thr); const o = {}; for (const [k, [kind, arr]] of Object.entries(sets)) { let a = 0; for (const t of arr) if (orch.assessUnified(t, { enforce: true }).alarm) a++; o[k] = a; } return o; };
orch.setContextModel('legacy'); const v1 = {}; for (const [k, [kind, arr]] of Object.entries(sets)) v1[k] = arr.filter(t => al(detect.assess(t))).length;
const open = run('open', thr), legacy = run('legacy', 0.3);
const rows = Object.entries(sets).map(([k, [kind, arr]]) => ({ set: k, n: arr.length, kind, V1_alarms: v1[k], V1_rate: +(v1[k] / arr.length).toFixed(3), legacy_veto_alarms: legacy[k], open_veto_alarms: open[k], open_rate: +(open[k] / arr.length).toFixed(3) }));
console.table(rows); fs.writeFileSync('models/context_open_eval.json', JSON.stringify({ threshold: thr, note: 'final test; sets were not used for training or threshold selection (real sets: hash-group half not used in tuning). pos sets: alarms = recall numerator; neg sets: alarms = false alarms', rows }, null, 1));
