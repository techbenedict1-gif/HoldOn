# HoldOn Fraud Research & Evaluation Lab (D23 Section 2): status

Code: `tools/lab/{metrics,sets,models,run,weaknesses,compare,registry,cli,dashboard}.js`, tests `tests/lab/lab.test.js` (8, green). Reports: `data/lab/reports/*.json`. Dashboards: `docs/lab/*.html` (static, HTML-escaped). Registry: append-only `data/lab/registry.jsonl`.

## How it works
- `node --no-warnings tools/lab/run.js --model <id> --limit 2500 --tag x` evaluates a model through the licence-gated store (NC locked out) on the held-out hash-group partition (>=60, never trained on). Sets carry an **evidence class**; synthetic/authored sets are reported as canaries and never feed weakness findings or the release gate.
- Reports contain precision, recall, F1, FPR, FNR with Wilson 95% intervals, PR-AUC (bootstrap CI), ROC-AUC, ECE + Brier + reliability table, latency (mean/p50/p95), memory, slices by language / length / category, failure examples, and automatically discovered weaknesses (slice must have n>=30 and a CI that excludes the baseline) with a concrete recommendation each.
- `compare.js` flags only statistically separable differences (non-overlapping 95% intervals). `registry.js` gate: no significant regression on real-evidence slices, latency/memory within ratio or budget, >=2 real-evidence sets; **promotion needs the gate AND a named human approver; there is no auto-promote**; rollback restores the previous production model. Thresholds are in `GATE` and are owner-adjustable.
- Models under test: `v1`, `unified`, `utfi`, and what-if candidates that switch existing shadow modules to enforce (`v1_ctx_veto`, `v1_formal`, `v1_all_vetoes`, `v1_intent`).

## Measured results (held-out test partition, 2,500-row deterministic stride sample per set; V1 = current production behaviour)
| Set (evidence) | n | V1 recall | V1 false-alarm rate | note |
|---|---|---|---|---|
| ExAIS FUNAAB SPAM/HAM (real_source) | 1,429 | 0.343 | 0.170 | PR-AUC 0.488, ECE 0.236. Label noise: "SPAM" includes birthday posts, balance alerts and promos (not fraud), so low recall here is partly a labelling-definition mismatch |
| NCSU gateway smishing (real_automated, positives only) | 2,500 | 0.660 | n/a | automated labels, include promos |
| PsyScam victim reports (real_source, positives only) | 295 | 0.888 | n/a | long narratives |
| NaijaSenti ordinary tweets (assumed negatives) | 2,500 | n/a | **0.122** | by language: ha 0.056, ig 0.139, yo 0.157, **pcm 0.198** |
| SmishGuard adversarial (authored, not real) | 40 | 0.90 | 0.15 | canary |
| HoldOn authored (synthetic) | 1,968 | 0.90 | 0.006 | canary only |

Latency V1 p95 0.24 ms (RSS peak ~200 MB); unified/UTFI p95 22/44 ms (peak ~360-395 MB).

## What the lab found (real-evidence sets)
1. **V1 over-alarms on casual Nigerian-language text** (12% overall, 20% Pidgin) and on mid-length (160-599 chars) text (33%). V1 scores are badly calibrated on ExAIS (ECE 0.236): they must not be shown as probabilities.
2. **Enforcing the open-context veto** (`v1_ctx_veto`): tweet false-alarm rate 0.122 -> 0.010; ExAIS FPR 0.170 -> 0.150; recall unchanged on NCSU (0.660 -> 0.660) and PsyScam (0.888 -> 0.888), ExAIS 0.343 -> 0.336. Gate: PASS (0 regressions). Caveat: the context model learned from ordinary open text, so the tweet improvement is partly in-distribution, and the real-scam recall check is on automated-label data. It is a **strong candidate for the owner to approve, not an approved change**.
3. **Enforcing all vetoes** (`v1_all_vetoes`): NCSU recall 0.660 -> 0.021 and PsyScam 0.888 -> 0.546. Gate FAIL (15 regressions). The lab confirms the earlier decision not to enforce metacognition.
4. `v1_formal` lowers FPR (0.170 -> 0.126 on ExAIS) but costs PsyScam recall (0.888 -> 0.854); `v1_intent` and `utfi` change nothing statistically on these sets (the intent layer targets directive-style requests the sets rarely contain).

Registry state: `v1-base` and five candidates are registered; none is approved or in production (needs a named human approver).

## Not done in this lab (honest)
- Per-scam-category evaluation: store records carry no reliable scam-category labels (only record type), so the category slice is mostly "unspecified".
- Campaign-level separation is by hash-group of the first four words, not true campaign clustering. Unseen-campaign performance beyond that is NOT measured.
- No licensed real legitimate-SMS negatives exist in the store (ExAIS HAM only); tweets are assumed negatives. FPR on real legitimate bank/telco SMS is therefore unmeasured.
- Calibration is measured, not yet corrected (no calibrator fitted; needs a tuning partition with verified labels).
- Human-annotation queue, feedback intake and training pipeline are not built here.
