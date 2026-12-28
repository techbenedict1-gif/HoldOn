'use strict';
/* Evaluation-laboratory metrics. Pure functions. y: 1 = fraud, 0 = not; s: score in [0,1] (higher = more fraud); a: alarm boolean. */
const wilson = (k, n, z = 1.96) => { if (!n) return [null, null]; const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [+((c - m) / d).toFixed(4), +((c + m) / d).toFixed(4)]; };
function confusion(rows) { let tp = 0, fp = 0, tn = 0, fn = 0; for (const r of rows) { if (r.y) r.a ? tp++ : fn++; else r.a ? fp++ : tn++; } return { tp, fp, tn, fn }; }
const r4 = x => x == null || Number.isNaN(x) ? null : +x.toFixed(4);
function basic(rows) {
  const c = confusion(rows), P = c.tp + c.fn, N = c.fp + c.tn; const prec = c.tp + c.fp ? c.tp / (c.tp + c.fp) : null, rec = P ? c.tp / P : null, f1 = prec != null && rec != null && prec + rec ? 2 * prec * rec / (prec + rec) : null;
  return { n: rows.length, positives: P, negatives: N, ...c, precision: r4(prec), recall: r4(rec), f1: r4(f1), false_positive_rate: N ? r4(c.fp / N) : null, false_negative_rate: P ? r4(c.fn / P) : null,
    recall_ci95: P ? wilson(c.tp, P) : null, fpr_ci95: N ? wilson(c.fp, N) : null, note: !P ? 'no positives: recall/precision/F1/PR-AUC undefined' : !N ? 'no negatives: FPR/precision/PR-AUC not meaningful (precision here would be 1 by construction)' : undefined };
}
/* Average precision (area under the PR curve, step-wise; ties handled as one block). Needs both classes. */
function prAuc(rows) { const P = rows.filter(r => r.y).length; if (!P || P === rows.length) return null; const s = [...rows].sort((a, b) => b.s - a.s); let tp = 0, fp = 0, ap = 0, i = 0; while (i < s.length) { let j = i, dtp = 0, dfp = 0; while (j < s.length && s[j].s === s[i].s) { s[j].y ? dtp++ : dfp++; j++; } tp += dtp; fp += dfp; if (dtp) ap += (dtp / P) * (tp / (tp + fp)); i = j; } return r4(ap); }
function rocAuc(rows) { const pos = rows.filter(r => r.y), neg = rows.filter(r => !r.y); if (!pos.length || !neg.length) return null; const s = [...rows].sort((a, b) => a.s - b.s); let rk = 0, i = 0, sum = 0; while (i < s.length) { let j = i; while (j < s.length && s[j].s === s[i].s) j++; const avg = (i + 1 + j) / 2; for (let k = i; k < j; k++) if (s[k].y) sum += avg; i = j; } return r4((sum - pos.length * (pos.length + 1) / 2) / (pos.length * neg.length)); }
/* Expected calibration error + Brier over equal-width bins. Only meaningful if s is meant to be a probability; reported with that caveat. */
function calibration(rows, bins = 10) {
  if (!rows.some(r => r.y) || !rows.some(r => !r.y)) return null; const B = Array.from({ length: bins }, () => ({ n: 0, sp: 0, sy: 0 })); let brier = 0;
  for (const r of rows) { const b = B[Math.min(bins - 1, Math.floor(r.s * bins))]; b.n++; b.sp += r.s; b.sy += r.y; brier += (r.s - r.y) ** 2; }
  let ece = 0; const table = []; B.forEach((b, i) => { if (b.n) { ece += b.n / rows.length * Math.abs(b.sp / b.n - b.sy / b.n); table.push({ bin: `${(i / bins).toFixed(1)}-${((i + 1) / bins).toFixed(1)}`, n: b.n, mean_score: r4(b.sp / b.n), observed_fraud_rate: r4(b.sy / b.n) }); } });
  return { ece: r4(ece), brier: r4(brier / rows.length), table };
}
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
function latency(ms) { return { n: ms.length, mean_ms: ms.length ? r4(ms.reduce((a, b) => a + b, 0) / ms.length) : null, p50_ms: r4(pct(ms, .5)), p95_ms: r4(pct(ms, .95)), max_ms: r4(Math.max(...ms, 0)) }; }
/* seeded bootstrap CI for a metric function (deterministic) */
function bootstrap(rows, fn, B = 300, seed = 7) { if (rows.length < 10) return null; let x = seed; const rnd = () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296; const v = []; for (let b = 0; b < B; b++) { const s = []; for (let i = 0; i < rows.length; i++) s.push(rows[Math.floor(rnd() * rows.length)]); const m = fn(s); if (m != null) v.push(m); } v.sort((a, b) => a - b); return v.length ? [r4(v[Math.floor(.025 * v.length)]), r4(v[Math.floor(.975 * v.length)])] : null; }
module.exports = { wilson, basic, prAuc, rocAuc, calibration, latency, bootstrap, confusion };
