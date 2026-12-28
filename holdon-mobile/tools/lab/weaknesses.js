'use strict';
/* Weakness discovery: finds slices where the model is measurably worse than its own overall level on REAL-evidence sets, with a statistical test (Wilson interval must exclude the
   overall rate) and a minimum sample size, so small noisy slices are not reported as findings. Each finding carries a concrete, evidence-linked recommendation. Synthetic sets are skipped. */
const MIN_N = 30;
function findWeaknesses(rep) {
  const out = [];
  for (const [sid, s] of Object.entries(rep.sets)) {
    if (!s.overall || !s.counts_as_real_world) continue; const o = s.overall;
    for (const dim of ['by_language', 'by_length', 'by_category']) for (const [k, m] of Object.entries(s[dim] || {})) {
      if (m.positives >= MIN_N && o.recall != null && m.recall_ci95 && m.recall_ci95[1] < o.recall) out.push(f(sid, dim, k, 'recall', m.recall, o.recall, m.positives, m.recall_ci95, 'misses more fraud than average here'));
      if (m.negatives >= MIN_N && m.fpr_ci95 && (o.false_positive_rate == null ? m.fpr_ci95[0] > 0.01 : m.fpr_ci95[0] > o.false_positive_rate)) out.push(f(sid, dim, k, 'false_positive_rate', m.false_positive_rate, o.false_positive_rate, m.negatives, m.fpr_ci95, 'raises more false alarms than average here'));
    }
    if (o.recall != null && o.positives >= MIN_N && o.recall < .8) out.push(f(sid, 'overall', 'all', 'recall', o.recall, null, o.positives, o.recall_ci95, 'overall recall below 0.80 on a real-evidence set (noisy labels may explain part of this: see the set note)'));
    if (o.calibration && o.calibration.ece > .1) out.push(f(sid, 'calibration', 'all', 'ece', o.calibration.ece, null, o.n, null, 'scores are poorly calibrated: do not present them as probabilities'));
  }
  return out.sort((a, b) => b.n - a.n);
  function f(set, dim, slice, metric, value, baseline, n, ci, why) { return { set, dimension: dim, slice, metric, value, baseline, n, ci95: ci, finding: why, recommendation: rec(dim, slice, metric) }; }
}
function rec(dim, slice, metric) {
  if (metric === 'ece') return 'Fit an isotonic/Platt calibrator on a held-out TUNING partition (hash-group 40-59) and re-measure on TEST; until then show ordinal levels, not percentages.';
  if (dim === 'by_language') return metric === 'recall' ? `Collect licensed, human-labelled scam examples in "${slice}" (none are available in-repo); add them to training only through the acquisition engine, then re-run the lab.` : `Add verified ordinary-text negatives in "${slice}" to the tuning set and inspect the listed false positives for a shared pattern (e.g. exclamation-heavy or financial vocabulary in everyday speech).`;
  if (dim === 'by_length') return metric === 'recall' ? `Messages of length ${slice} need slice-specific features (short: intent act + target; long: paragraph-level evidence); inspect failures.false_negatives for this slice.` : `Review long/short-text priors for ${slice}: formal or promotional text is a known source of false alarms; consider the formal-text second opinion in shadow mode and evaluate before enforcing.`;
  if (dim === 'by_category') return `Category "${slice}" underperforms: add category-specific labelled data or a specialised module, then compare in the lab before release.`;
  return 'Inspect the listed failures and add targeted labelled data.';
}
module.exports = { findWeaknesses, MIN_N };
