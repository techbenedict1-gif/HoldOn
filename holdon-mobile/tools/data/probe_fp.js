// False-alarm probe: runs the production detector (V1 assess + unified orchestrator) over ordinary-social-text records in the store, per language.
// These are tweets labelled for sentiment, NOT verified-legitimate SMS: they are an "ordinary text" probe. Some alarms may be genuine promos/spam. Alarm samples are written for manual review.
const { DatabaseSync } = require('node:sqlite'), fs = require('fs');
const db = new DatabaseSync('data/store/holdon_data.sqlite', { readOnly: true });
const detect = require('../../overlay/src/lib/detect'), orch = require('../../overlay/src/lib/orchestrator');
const rows = db.prepare("SELECT content,language,source_label FROM records WHERE source='naijasenti' AND source_split='test' AND leakage_flag=0 AND duplicate_group IS NULL").all();
const by = {}; const samples = {};
for (const r of rows) {
  const b = by[r.language] || (by[r.language] = { n: 0, v1: 0, unified_likely: 0, unified_susp: 0, ms: 0 });
  const t0 = Date.now(); const v = detect.assess(r.content); const u = orch.assessUnified(r.content); b.ms += Date.now() - t0; b.n++;
  const alarm = v.alarm || v.state === 'scam' || v.state === 'warn'; if (alarm) { b.v1++; (samples[r.language] = samples[r.language] || []).push(r.content.slice(0, 140)); }
  if (u.outcome === 'likely_harmful') b.unified_likely++; if (u.outcome === 'suspicious') b.unified_susp++;
}
const out = { note: 'ordinary social-media text probe (NaijaSenti test split, leakage-flagged and near-duplicate records excluded); NOT verified-legitimate SMS', per_language: {} };
for (const [l, b] of Object.entries(by)) out.per_language[l] = { n: b.n, v1_alarm_rate: +(b.v1 / b.n).toFixed(4), v1_alarms: b.v1, unified_likely_harmful: b.unified_likely, unified_suspicious: b.unified_susp, ms_per_msg: +(b.ms / b.n).toFixed(2) };
out.samples = Object.fromEntries(Object.entries(samples).map(([l, a]) => [l, a.slice(0, 8)]));
fs.writeFileSync('models/ordinary_text_probe.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
