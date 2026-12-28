// Would the (shadow) context veto remove false alarms on ordinary Nigerian-language text, and does it keep recall on the authored scam sets?
const { DatabaseSync } = require('node:sqlite'), fs = require('fs');
const db = new DatabaseSync('data/store/holdon_data.sqlite', { readOnly: true }); const orch = require('../../overlay/src/lib/orchestrator'), detect = require('../../overlay/src/lib/detect');
const al = v => v.alarm || v.state === 'scam' || v.state === 'warn';
const probe = db.prepare("SELECT content,language FROM records WHERE source='naijasenti' AND source_split='test' AND leakage_flag=0 AND duplicate_group IS NULL").all();
const by = {}; for (const r of probe) { const b = by[r.language] || (by[r.language] = { n: 0, v1: 0, kept: 0 }); b.n++; const v = detect.assess(r.content); if (al(v)) { b.v1++; const u = orch.assessUnified(r.content, { enforce: true }); if (u.alarm) b.kept++; } }
const rec = {}; for (const src of ['authored_dev', 'authored_sealed']) { const rows = db.prepare("SELECT content,source_label FROM records WHERE source=? AND source_label='scam'").all(src); let v1 = 0, kept = 0; for (const r of rows) { if (al(detect.assess(r.content))) { v1++; if (orch.assessUnified(r.content, { enforce: true }).alarm) kept++; } } rec[src] = { scams: rows.length, v1_caught: v1, still_caught_with_veto: kept }; }
const out = { ordinary_text_alarms: Object.fromEntries(Object.entries(by).map(([l, b]) => [l, { n: b.n, v1_alarms: b.v1, after_veto: b.kept, rate_before: +(b.v1 / b.n).toFixed(4), rate_after: +(b.kept / b.n).toFixed(4) }])), authored_scam_recall: rec };
fs.writeFileSync('models/veto_on_nigerian_text.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
