# HoldOn UTFI — audit and implementation status (2026-12-26, version utfi-0.1.0)

Method: every row below was checked by running code (tests, probes or evaluations), not by filename. "Evidence" names the check. Status words: **Implemented / Partial / Experimental / Not implemented**.

## What was built in this stretch
- `overlay/src/lib/lang/intent.js` — intent engine: who asks whom to do what, with a speech-frame check (directive / protective / reported / question / quoted) and a de-obfuscation pass. Rule-based, English + Nigerian Pidgin. Not trained, not an NLI model.
- `overlay/src/lib/utfi.js` — UTFI report layer: the directive's structured schema, 4 outcomes incl. INCONCLUSIVE, plain-language recommendations, conversation progression (trust/reward/readiness then a strong ask), incremental conversation API.
- Orchestrator: `intent` shadow module (raise a silent message / veto a warning). **Off by default** (`config.enforceIntent=false`); `/v1/scan` and the app are unchanged. Enforced only inside the new UTFI API.
- Cloud: `POST /v1/utfi` ({text} | {messages:[…]} one conversation; nothing stored or logged). Sync script copies utfi.js.
- Tests: `tests/lang/utfi.test.js` (16), cloud +4 checks. Eval: `tools/utfi/eval_intent.js` -> `models/utfi_intent_eval.json`.

## Evidence from the audit probe (directive examples, V1/orchestrator BEFORE this work)
| Example | Before | After (UTFI) |
|---|---|---|
| recruitment, no fee | inconclusive | not flagged |
| recruitment + mandatory verification fee | harmful | harmful |
| "confirm something using the code that just arrived" | inconclusive | flagged |
| "use this alternative account, normal one unavailable" | inconclusive | flagged (suspicious) |
| "Don't contact the bank yet. I will handle everything." | **likely legitimate** | flagged (suspicious) |
| "Na bank I dey work, send your code make I check am" | inconclusive | flagged |
| scam WARNING "someone is telling people to send their OTP, do not share" | **likely harmful (false alarm)** | not flagged |
| real OTP notice "do not share… bank will never ask" | legitimate | legitimate |
| spaced / leet / homoglyph / zero-width OTP requests | V1 caught most | intent engine also reads them; original text kept as evidence |

## Measured effect on labelled sets (`models/utfi_intent_eval.json`, test split, nothing tuned on them)
| Set | n | V1 alarm | with intent | raised | vetoed |
|---|---|---|---|---|---|
| NCSU real smishing (scam) | 2500 | 0.672 | 0.672 | 1 | 0 |
| smishguard smish (scam, authored by third party) | 20 | 0.90 | 0.90 | 0 | 0 |
| smishguard genuine (legit) | 20 | 0.15 | 0.15 | 0 | 0 |
| ExAIS HAM (real legit SMS, unknown licence) | 875 | 0.170 | 0.170 | 0 | 0 |
| ExAIS SPAM (spam, not fraud) | 554 | 0.343 | 0.343 | 0 | 0 |
| NaijaSenti tweets | 3000 | 0.123 | 0.123 | 0 | 0 |
| authored scams (same author as detector: not independent) | 384 | 0.898 | 0.901 | 1 | 0 |
| authored legit (not independent) | 412 | 0.007 | 0.007 | 0 | 0 |
**Honest reading:** on existing corpora the intent module changes almost nothing (V1 already alarms on what these corpora contain) and adds **no** false alarms. Its value is on indirect, no-keyword phrasings that the corpora barely contain; that is shown by the directive examples above and the unit tests, which are *design examples, not an independent benchmark*. No independent benchmark for indirect-intent scams exists yet.
Development note: two defects were found and fixed by this evaluation (ambiguous verbs like "text/bring" and a Pidgin prohibition pattern that vetoed a real secrecy instruction).
Latency (server CPU, utfi.analyse, 3000 mixed messages): mean 9.7 ms, p50 4.0 ms, p95 41 ms; process RSS ~363 MB with all engines loaded (not a mobile figure).

## 12-system status
| # | System | Status | Evidence / gap |
|---|---|---|---|
| 1 | Universal Text Threat Intelligence | Partial | orchestrator + 35 pattern families + utfi.js; extensible via patterns; no format-specific (email header/sender) analysis |
| 2 | Intent & meaning | Partial / new | intent.js rules, EN+Pidgin; no semantic-similarity/NLI model; recall on novel phrasings unmeasured |
| 3 | Social engineering | Partial | tactics.js + patterns + intent acts; taxonomy is partial (romance, guilt, isolation not individually evaluated) |
| 4 | Conversation | Partial | discourse.analyzeConversation + progression(); incremental API; **no persistent conversation store, retention or user deletion implemented**; contradiction/changing-story detection not evaluated |
| 5 | Multilingual / African | Partial | Pidgin/Yoruba/Igbo/Hausa handled for *benign-context* vetoes (NaijaSenti); **no labelled scam data** in those languages; no production-quality claim for any language; French/Swahili/Arabic/Spanish/Portuguese not implemented |
| 6 | Scam relationship graph | Partial | cloud `emerging.js` campaign fingerprints (cloud tests pass); entity graph over phones/emails/wallets with confidence and expiry **not implemented** |
| 7 | Phishing & impersonation | Partial | lookalike-domain generation (`domainTools.lookalikes`), URL risk flags, cloud `intel.js` safe URL fetch, filescan; redirect-chain/certificate analysis not verified here |
| 8 | Financial fraud | Partial | fee / redirect / OTP / secrecy acts; invoice, overpayment, mule recruitment not individually evaluated; screenshot OCR **not implemented** |
| 9 | Adversarial text | Partial | shared normalize.js + intent de-obfuscation (spaced, leet, homoglyph, zero-width) tested on the directive's examples; no systematic adversarial benchmark |
| 10 | Campaign discovery | Partial | cloud emerging.js; campaign dashboard and threat-feed connectors not built |
| 11 | Evidence & reasoning | Partial | structured report + reasoning.js; **confidence is not calibrated; calibration error not measured**; `risk_score` is an ordinal index |
| 12 | Continuous learning | Partial | data store, licence-gated acquisition, leak-free hash-group split, regression tests; no human-review UI, no controlled deployment/rollback automation, user-report quarantine not verified |

## Known limitations (do not hide)
- V1 false alarms remain (e.g. "Please pay N5,000 for registration at the bursar" -> suspicious; "Is it safe to share my OTP…?" was likely_harmful before the intent veto).
- Real legitimate SMS with an open licence is still missing, so replacing/enforcing models beyond the intent layer is undecided.
- Held-out *campaign* evaluation exists only for V1 on NCSU (campaign-level recall 0.665); not run for UTFI.
- No transformer/multilingual encoder, no ONNX export: not built (no network installs; sandbox has no torch).
