'use strict';
/* Fraud Research & Evaluation Lab runner.  node --no-warnings tools/lab/run.js --model v1|unified|utfi [--limit 4000] [--tag name] [--sets a,b]
   Writes data/lab/reports/<ts>_<model>[_tag].json. Never trains, tunes or edits anything; evaluation data comes only through the licence-gated store. */
const fs = require('fs'), path = require('path'), crypto = require('crypto'); const root = path.join(__dirname, '../..');
const M = require('./metrics'), { SETS, load } = require('./sets'), { MODELS } = require('./models'), { select } = require('../data/store'), { findWeaknesses } = require('./weaknesses');
function runModel(modelId, { limit = 4000, only, tag } = {}) {
  const spec = MODELS[modelId]; if (!spec) throw new Error('unknown model ' + modelId); const rss0 = process.memoryUsage().rss; const predict = spec.load(); predict('warm up'); const rss1 = process.memoryUsage().rss;
  const rep = { lab_version: 'lab-0.1.0', generated: new Date().toISOString(), model: { id: modelId, version: spec.version, description: spec.desc }, sampling: `deterministic stride sample, max ${limit} rows per set (set --limit 0 for all)`, sets: {}, rules: ['synthetic/authored sets are reported separately and never feed any headline number', 'score columns are NOT calibrated probabilities unless the calibration section says otherwise', 'labels are source-original and not verified by HoldOn'], memory: {}, tag: tag || null };
  const lat = [];
  for (const set of SETS) {
    if (only && !only.includes(set.id)) continue; let rows; try { rows = load(set, select, { limit: limit || undefined }); } catch (e) { rep.sets[set.id] = { error: e.message }; continue; }
    if (!rows.length) { rep.sets[set.id] = { n: 0, evidence: set.evidence, note: set.optional ? 'not in store' : 'no rows (source absent or filtered by licence/leakage)' }; continue; }
    const scored = []; for (const r of rows) { const t0 = process.hrtime.bigint(); let p; try { p = predict(r.text); } catch (e) { p = { s: 0, a: false, err: true }; } const ms = Number(process.hrtime.bigint() - t0) / 1e6; lat.push(ms); scored.push({ ...r, ...p, ms }); }
    const dim = k => { const o = {}; for (const key of [...new Set(scored.map(r => r[k]))].sort()) { const sub = scored.filter(r => r[k] === key); o[key] = M.basic(sub); } return o; };
    const overall = { ...M.basic(scored), pr_auc: M.prAuc(scored), roc_auc: M.rocAuc(scored), pr_auc_ci95: M.bootstrap(scored, M.prAuc, 200), calibration: M.calibration(scored) };
    const failures = { false_negatives: scored.filter(r => r.y && !r.a).slice(0, 15).map(f), false_positives: scored.filter(r => !r.y && r.a).slice(0, 15).map(f) };
    function f(r) { return { id: r.id, lang: r.lang, len: r.len, label: r.label, snippet: r.text.slice(0, 110).replace(/\s+/g, ' '), score: +r.s.toFixed(3) }; }
    rep.sets[set.id] = { evidence: set.evidence, partition: set.partition, source: set.sources || set.source, note: set.note, n: scored.length, overall, by_language: dim('lang'), by_length: dim('len'), by_category: dim('cat'), latency: M.latency(scored.map(r => r.ms)), failures, counts_as_real_world: ['real_automated', 'real_source', 'assumed_neg'].includes(set.evidence) };
  }
  rep.latency_overall = M.latency(lat); rep.memory = { rss_after_load_mb: +(rss1 / 1048576).toFixed(0), rss_growth_from_model_mb: +((rss1 - rss0) / 1048576).toFixed(0), rss_peak_mb: +(process.memoryUsage().rss / 1048576).toFixed(0) };
  rep.weaknesses = findWeaknesses(rep);
  rep.dataset_info = datasetInfo(); rep.report_sha256 = crypto.createHash('sha256').update(JSON.stringify({ ...rep, generated: 0 })).digest('hex').slice(0, 16);
  return rep;
}
function datasetInfo() { try { const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(require('../data/store').DEFAULT_DB, { readOnly: true }); const o = db.prepare("SELECT source, licence_class, count(*) n FROM records WHERE leakage_flag=0 GROUP BY 1,2 ORDER BY 3 DESC").all(); db.close(); return { store: 'data/store/holdon_data.sqlite', sources: o, note: 'NC-licensed sources are not in the store (owner decision 2026-12-26)' }; } catch (e) { return { error: e.message }; } }
function save(rep) { const dir = path.join(root, 'data/lab/reports'); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, rep.generated.replace(/[:.]/g, '-') + '_' + rep.model.id + (rep.tag ? '_' + rep.tag : '') + '.json'); fs.writeFileSync(f, JSON.stringify(rep, null, 1)); return f; }
module.exports = { runModel, save };
if (require.main === module) {
  const a = process.argv.slice(2), g = k => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : undefined; };
  const rep = runModel(g('model') || 'v1', { limit: g('limit') != null ? +g('limit') : 4000, only: g('sets') && g('sets').split(','), tag: g('tag') }); const f = save(rep);
  for (const [id, s] of Object.entries(rep.sets)) { if (!s.overall) { console.log(id, s.note || s.error); continue; } const o = s.overall; console.log(id.padEnd(26), s.evidence.padEnd(14), 'n=' + s.n, 'rec=' + o.recall, 'fpr=' + o.false_positive_rate, 'prec=' + o.precision, 'prauc=' + o.pr_auc, 'ece=' + (o.calibration && o.calibration.ece)); }
  console.log('latency', JSON.stringify(rep.latency_overall), 'mem', JSON.stringify(rep.memory)); console.log('weaknesses:', rep.weaknesses.length); console.log('saved', f);
}
