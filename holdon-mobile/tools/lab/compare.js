'use strict';
/* Regression detection: compares two lab reports (previous vs new) on REAL-evidence sets only. A slice counts as a regression/improvement only when the
   difference exceeds the combined Wilson-interval overlap (statistically distinguishable), so noise is not reported as change. Synthetic sets are reported separately as canaries. */
function cmp(prev, next) {
  const res = { previous: prev.model.version, new: next.model.version, improvements: [], regressions: [], unchanged: 0, canaries: [], failed_categories: [] };
  const check = (set, scope, metric, a, b, better) => {
    if (!a || !b || a.value == null || b.value == null) return; const [alo, ahi] = a.ci, [blo, bhi] = b.ci; const dir = better === 'higher' ? b.value - a.value : a.value - b.value; const sep = better === 'higher' ? blo > ahi : bhi < alo, sepWorse = better === 'higher' ? bhi < alo : blo > ahi;
    const row = { set, scope, metric, previous: a.value, new: b.value, n_prev: a.n, n_new: b.n }; if (dir > 0 && sep) res.improvements.push(row); else if (dir < 0 && sepWorse) res.regressions.push(row); else res.unchanged++;
  };
  for (const [sid, s] of Object.entries(next.sets)) {
    const p = prev.sets[sid]; if (!s.overall || !p || !p.overall) continue; const real = s.counts_as_real_world;
    const views = [['overall', p.overall, s.overall], ...['by_language', 'by_length', 'by_category'].flatMap(d => Object.keys(s[d] || {}).map(k => [d + ':' + k, (p[d] || {})[k], s[d][k]]))];
    for (const [scope, a, b] of views) { if (!a || !b) continue;
      const row = m => ({ value: m.recall, ci: m.recall_ci95, n: m.positives }), rowf = m => ({ value: m.false_positive_rate, ci: m.fpr_ci95, n: m.negatives });
      if (!real) { if (scope === 'overall') res.canaries.push({ set: sid, recall_prev: a.recall, recall_new: b.recall, fpr_prev: a.false_positive_rate, fpr_new: b.false_positive_rate, note: 'synthetic/authored canary: not evidence' }); continue; }
      if (a.positives >= 30 && b.positives >= 30) check(sid, scope, 'recall', row(a), row(b), 'higher'); if (a.negatives >= 30 && b.negatives >= 30) check(sid, scope, 'false_positive_rate', rowf(a), rowf(b), 'lower');
    }
    if (real && s.overall.calibration && p.overall.calibration) { const d = s.overall.calibration.ece - p.overall.calibration.ece; if (Math.abs(d) > .03) (d > 0 ? res.regressions : res.improvements).push({ set: sid, scope: 'overall', metric: 'ece', previous: p.overall.calibration.ece, new: s.overall.calibration.ece, note: 'calibration shift > 0.03' }); }
  }
  const lp = prev.latency_overall.p95_ms, ln = next.latency_overall.p95_ms; res.latency = { p95_prev_ms: lp, p95_new_ms: ln, ratio: lp ? +(ln / lp).toFixed(2) : null }; res.memory = { prev_mb: prev.memory.rss_peak_mb, new_mb: next.memory.rss_peak_mb };
  res.failed_categories = [...new Set(next.weaknesses.filter(w => w.dimension === 'by_category').map(w => w.set + ':' + w.slice))]; res.known_weaknesses = next.weaknesses.length;
  return res;
}
module.exports = { cmp };
