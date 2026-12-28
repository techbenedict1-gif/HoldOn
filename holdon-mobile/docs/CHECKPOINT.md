# CHECKPOINT 2026-12-28
D26 delivered except Android compile/device tests, UIs, routing, audio/video, Response engine.

## CHECKPOINT 2026-12-26 evening: UTFI layer done and tested; see docs/UTFI_STATUS.md and NEXT_SESSION top.


## D25 checkpoint (2026-12-28)
Multimodal intake built on top of UTFI/DeepLink/HEI (no duplicate verdict engine). Tested offline on synthetic fixtures only. Vision providers implemented but NOT live-verified (no key/network). No accuracy figures exist for real screenshots/documents. See docs/MULTIMODAL_STATUS.md.

## D24 checkpoint
HEI built and tested on fixtures (docs/HEI_STATUS.md). No accuracy figures exist for HEI.

## D23 checkpoint
Lab built and run on held-out partitions; key finding: V1 12% false alarms on casual Nigerian text, open-context veto fixes it per lab gate (awaiting owner approval).

## D22 checkpoint
DeepLink complete at first-version level (docs/DEEPLINK_STATUS.md). Regression: tests/lang 142 pass, tests/run.sh 50, cloud 72 + deeplink 30, V1 eval unchanged.

## CHECKPOINT 2026-12-26: see docs/NEXT_SESSION.md top section (D20). All tests green; V1 unchanged.

# HoldOn checkpoint - 2026-12-21 (after Directive 4 start)
## Completed (verified)
- Language engine (OEWN lexicon, morphology, spelling, abbreviations, local-language lists, POS/chunk/clauses, semantics, discourse, graph, fusion), mobile-safe data adapter, pattern layer (35 families + 9 hard-negative classes), registry/data tools.
- NEW: `tools/lang/eval_pos_ud.js` + `syntax.toUPOS`. POS tagger accuracy on UD-EWT dev (human gold): raw 78.1% -> 83.3% after UD-convention mapping (MODAL/AUX, possessives, PROPN, be/have/do). Weak: PROPN/NOUN, VERB/NOUN, ADJ. Rule-based, so a gold-trained tagger is the next lever.
- NEW: `overlay/src/lib/detect2.js` `assessV2()` = V1 alarm unchanged + evidence + four outcomes (likely harmful / suspicious / inconclusive / likely legitimate). Tests: `tests/lang/detect2.test.js`.
- NEW: `data/geo_africa.json` gazetteer; `data/lang/SOURCES.md`.
## Measured, honest results
- Pattern layer on train+dev: P 1.00, R 0.245, FPR 0 (tuned on this data, optimistic).
- Pattern layer on SEALED blind set (read once): P 0.895, R 0.374, FPR 4.4% (4 FP). Versus V1 it rescues 5 missed scams but adds 4 new false alarms => FAILED promotion gate. So patterns do NOT drive the alarm; they explain.
- Non-English (ig/ha/yo) pattern recall ~0: patterns are English/Pidgin only.
- V1 unchanged: eval ensemble P .97/R .90; cloud 57 pass; RN UI 50 pass; lang tests 41 pass.
## Files modified/created this session
tools/lang/eval_pos_ud.js, overlay/src/lib/lang/syntax.js (toUPOS), overlay/src/lib/detect2.js, tests/lang/detect2.test.js, data/geo_africa.json, data/lang/SOURCES.md, docs/CHECKPOINT.md (earlier: data.js, pattern.js, pattern_lib.js, eval_patterns.js, mobile_adapter test).
## Outstanding
- Reasoning engine, deception module, conversation state model (speaker/claim/promise), knowledge graph with provenance, taxonomy/ontology JSON, gold sets, label-verification + monitoring in registry.
- No pretrained model or real labelled scam corpus is reachable; training data is still ~2k AI-written rows. No claim of improved detection is made.
## Exact next task
1. Train a tagger on UD-EWT train (pure Node/numpy, averaged perceptron), measure on test, compare speed/size. 2. Try add_repo for Wiktionary/phishing-corpus GitHub mirrors and record outcomes in SOURCES.md. 3. Build conversation state model, then reasoning + taxonomy/ontology JSON. 4. Widen pattern evaluation with new hard negatives to close the dev->sealed precision gap.

## Update 2026-12-22 (Directive 5: real-world data)
- Official dataset hosts (URLhaus, PhishTank, OpenPhish, UCI) are blocked by network policy; only GitHub clones via add_repo work. AfriScam/ScamBench could not be located. Nothing was fabricated to fill the gap.
- ACQUIRED + INTEGRATED: Phishing.Database (MIT) -> `tools/intel/build_threat_pack.js` -> `overlay/src/lib/intel/data/` (395,169 hosts, 3.1 MB, sha256 in manifest, 14-day expiry) -> `overlay/src/lib/intel/threat.js` offline lookup (parent-domain match, stale-after-expiry) -> evidence in `assessV2` (`evidence.threatFeed`); lookup 2 microseconds, +28 MB RAM on Node (measured). Tests: tests/lang/threat.test.js (47 total pass).
- Still no real SMS/email scam text corpus => no new text model trained; V1 verdicts untouched.
- Next: user to allow hosts or upload UCI SMS Spam, AfriScam, ScamBench, URLhaus csv; then build tools/data/acquire.js (checksums, dedup, registry) and evaluate on a time-split.

---
# Update 2026-12-22 (Directive 5: real-data acquisition)
## Done
- `tools/acquire/ingest.py` (parse, PII redaction, normalise, exact dedup, label-conflict flag, stats) and `tools/acquire/eval_real.js`; registry `data/lang/registry/datasets.json` with archive SHA-256; outputs in `data/real_local/` (git-ignored, NOT in the zip: licences unverified).
- Real data in hand: ExAIS Nigerian SMS 3,789 unique (1,429 SPAM / 2,360 HAM), PsyScam 730 real scam reports.
## First real-world measurements of V1 (`models/real_eval_report.json`)
- Real scam reports (PsyScam, positives only): V1 recall 0.897 (short <200 chars: 0.43, n=14; 200-600: 0.87; >600: 0.94). Pattern layer recall 0.207.
- Real Nigerian inbound SMS labelled HAM (n=1,642 unique, non-conflicting): V1 alarms on 16.1%. Many are telco promos/USSD banking/personal chat. Seen real false alarms: legitimate bank USSD airtime purchase, a loan-settled debit alert, personal apology chat. SPAM-labelled: V1 alarms 34.6% (SPAM here means unwanted promos, so low alarm rate is not a defect by itself).
- Conclusion: V1 trained on AI-written templates over-alarms on informal real Nigerian text. This is the top real defect found.
## Next
1. Quantify FP classes on real HAM (promo vs bank USSD vs chat vs alerts) and test a candidate net trained with a group-split of real HAM as hard negatives; promote ONLY if sealed/dev recall holds and real-HAM FPR drops (needs authors' permission before any bundling of that data).
2. Ask user to allow hosts (PhishTank, URLhaus, UCI) or upload files; pending licence checks.
3. Remaining Directive-5 stages: KB JSON, conversation/knowledge-graph, offline SQLite intel pack with first/last-seen expiry, training comparison.
- FP breakdown of the 264 V1 alarms on real HAM (classes overlap): promo-like 105, telco notice 49, USSD 24, account alert 13, 146 with none of those words. Genuine-looking false alarms include a rent-expiry reminder, a term-paper deadline notice and short "Call 14120 to get airtime" style texts. Note "HAM" here is volunteer-judged and some promo "HAM" would be arguable.

---
# Update 2026-12-22 (Directive 6: unified orchestrator + false-positive fix)
## Production scan path (traced)
Mobile: `lib/analyze.js` -> `detect.assess` (V1). Cloud: `POST /v1/scan` -> `services.scan` -> `engine/detect.assess` (copy synced by `scripts/sync.js`). Previously the language/pattern engines were NOT on this path (explanatory `/v1/language` only).
## Built
- `overlay/src/lib/orchestrator.js` `assessUnified()`: single decision point. Modules: v1, language, patterns, context model, conversation (when `history` given). Each run is observable (`modules[{id,ran,ok,ms,error}]`); a failing module never changes V1 verdict (tested). Output: outcome (4 labels), supporting / contradicting / unknown evidence, shadow block.
- `overlay/src/lib/context/` learned context model (hashed word 1-2 + char 3-5 gram logistic regression, int8, 175 KB, byte-exact JS/Python parity tested). Trained by `tools/context/train_context.py` on authored train + 60% of real data groups; 40% real groups held out.
- Wired: mobile `analyzeUnified` (analyze.js); cloud `/v1/scan` returns additive `unified` field (accepts optional `history`); `scripts/sync.js` copies orchestrator + context.
- Fusion rule: context model may only DOWNGRADE a V1 alarm, never raise one, and never when hard evidence exists (secret/install request, strong pattern, risky link/impersonation, escalating conversation).
## Measured (`models/orchestrator_eval.json`, enforce=on vs V1)
- Real Nigerian SMS, held-out 40% (655 legit): V1 alarms 92 (14.0%) -> 20 (3.1%).
- Real scam reports, held-out (298): recall 270/298 = 0.906 for both (no loss).
- Sealed: recall 0.78 / 1 FA unchanged. Dev: recall 0.719 unchanged, FA 3 -> 2. Mean latency 7 ms/message (all modules, desktop CPU).
- Caveats: held-out split is by message-start groups from the same 20 volunteers (correlated); real scam reports are US-centric long texts, not SMS; the threshold (0.3) was chosen on held-out real data after looking at sealed once, so treat sealed as slightly consumed. Residual 20 alarms are mostly promos/USSD offers volunteers called "ham" plus a few true false alarms (a love-text, a "change the name" chat).
- Misses on real reports are short voicemail/callback lures and brand-spoof texts without secret requests.
## DEFAULT = SHADOW MODE (`config.enforceContext=false`)
Reason: ExAIS and PsyScam have no stated licence. Enable only after authors permit: set `orchestrator.config.enforceContext = true`. Until then `unified.shadow.wouldDowngradeV1` reports what it would do.
## Tests
tests/lang 55 pass; cloud 61 pass (4 new unified-scan checks; one caught a real bug: `analyzeConversation` was not exported); RN UI 50 pass.
## Still not done (honest)
Reasoning/deception engine beyond fusion rules; full taxonomy+ontology JSON; knowledge graph with provenance; trained POS/NER models (UD-EWT tagger at 83.3%); Yoruba/Hausa/Igbo evaluation (no real data found; pattern recall ~0 there); threat-feed pack with expiry (PhishTank/URLhaus blocked); per-category/language real benchmarks; parallel agents not used.
## Exact next task
1. Email/ask authors of ExAIS and PsyScam for permission; if granted set enforce=true by default. 2. Build taxonomy/ontology JSON and wire categories into `unified.evidence`. 3. Train UD-EWT tagger (perceptron) and measure. 4. Intel pack (SQLite + first/last-seen expiry) once feeds are reachable.

---
# Update 2026-12-22 (Directive 7: cognitive architecture, phase 1 of 9 delivered)
## Built (real, tested)
- `overlay/src/lib/reasoning.js`: evidence ledger (observation/claim/inference/model/assumption with reliability), executable checks (warn-then-ask contradiction, claimed identity vs link, windfall+fee, payment-account change and claimed-organisation change across supplied history), competing hypotheses (harmful / legitimate / real-institution-fake-channel / legitimate-but-unusual-payment) with would-strengthen / would-weaken / verify lists, evidence-CLASS scoring (max per class, no double counting), 10-question metacognitive audit, multi-label message typing (rule-based). Weights are authored, NOT calibrated; plausibility is relative, not probability.
- `overlay/src/lib/kb/fraud_kb.json` (built by `tools/kb/build_kb.js`): 20 families x 15 fields + institution rules. AUTHORED knowledge, verified:false, not from real incidents; most families have no test examples yet.
- Orchestrator now runs the reasoning module, returns `reasoning`, `recommendedAction`, and shadow flags; cloud `/v1/scan` returns user-facing `unified` (outcome, action, evidence, hypotheses, uncertainty, messageTypes); internal ledger only when `debug:true`.
## Measured (`models/metacognition_eval.json`; logic only, nothing trained)
- Metacognition downgrade ("alarm rests on model score/weak indicators only") on real held-out SMS: V1 alarms 92 -> 19 of 655 ordinary texts, BUT real scam reports caught 270 -> 164 of 298 and dev recall 64 -> 59 of 89. FAILED the recall gate => NOT enforced (`config.enforceMetacognition=false`). Reason: narrative reports and short lures often show no request act, so they look "model-only". Use it as an uncertainty explanation, not a veto.
- Context-model veto remains the only measured FP reducer (14.0% -> 3.1%), still shadow pending licence permission.
## Tests: tests/lang 64 pass, cloud 61, RN UI 50.
## NOT done from the 16-system mission (honest list)
Trained POS/NER/embedding models; Yoruba/Hausa/Igbo real evaluation; semantic role labelling and figurative/sarcasm handling; knowledge graph with provenance/correction; entity DBs beyond 201 authored orgs; financial-intelligence module beyond acts+entities; threat-feed ingestion with expiry (feeds blocked); anomaly/clustering/temporal discovery; independent per-category benchmark; battery/low-end-device benchmarks; human-review and appeal workflow.
## Exact next task
1. Knowledge graph + evidence-ledger persistence with provenance/retraction (new `graph_store.js`, tests). 2. Threat-intel pack schema with first_seen/last_seen/expiry (feed-agnostic, tested with fixtures labelled synthetic). 3. Improve act detection on short lures to fix the metacognition recall loss, then re-run `tools/context/eval_meta.js` (sealed only once at the end).

---
# Update 2026-12-22 (Directives 8-9: English intelligence ecosystem, slice 1)
## Real, measured
- Trained UPOS tagger `lang/pos_ml.js` (averaged perceptron on UD-EWT train): gold tokens EWT test 94.23% (dev 94.17%), GUM test 93.95% and LinES test 92.35% (both out-of-domain, never trained on); end-to-end with HoldOn's own tokenizer 93.47% (EWT test). Previous rule tagger: 83.0%. 3.0 MB, ~67k tokens/s, 56 ms first load, ~70 MB RSS. Exposed as `analyzeMessage().pos` and `syntax.tagUD`. Largest errors: PROPN<->NOUN, VERB>NOUN, ADJ>NOUN. NOT measured on SMS/scam text.
- WSD (`semantic.wsd`) rebuilt as extended Lesk (gloss + hypernym-chain members, idf-weighted, vector similarity): authored 36-item smoke set dev 0.40 -> 0.65, test 0.625 -> 0.625 (no held-out gain; n=16 is tiny). Bank (river vs finance) works in tests; "The bank approved the loan" and several others still wrong. Using ML POS for sense POS lifted the test set to 0.688 in a side experiment but is NOT wired (risk to V1-adjacent explanations).
- Paraphrase check: 4/4 payment-request paraphrases map to the same act; negation (warning vs request) tested.
- Patterns layer unchanged (P 1.0 / R 0.245 on tuned data). Tests: tests/lang 70 pass.
## Manifests/docs: docs/DATA_SOURCES.md, docs/MODEL_SOURCES.md, data/lang/registry/{datasets,models}.json
## NOT done (be clear)
No dependency parser, NER model, coreference, NLI/paraphrase/sarcasm/idiom/collocation datasets (not reachable), no pretrained neural models, no Wiktionary/pronunciation/etymology, no English knowledge-graph store with provenance, WSD still weak, no human-annotator or strong-baseline comparison. "Outperform humans" is NOT supported by any evidence here.
## Exact next task
1. Train a dependency-head/label model on EWT (arc-standard perceptron) and measure UAS/LAS. 2. Try add_repo for GitHub-hosted idiom/collocation/frequency/NLI resources and verify licences before use. 3. WSD: hold out a larger gold set (SemCor/Raganato if reachable). 4. Persisted knowledge graph with provenance.

---
# Update 2026-12-22 (Directives 10-12: intelligence breakthrough, slice 1)
Built: relations.js, coref.js, kgraph.js, stance; engine 1.2.0; orchestrator `understanding` (explanatory). Docs: DEEP_INTELLIGENCE_AUDIT.md, RELATIONS_AND_KNOWLEDGE.md. Eval: models/relations_eval.json (n=20 authored; 0.80 vs cosine 0.10).
Regression: tests/lang 80 pass; cloud 61; UI 50; V1 ensemble P0.97/R0.90 unchanged (verdict untouched; new output is additive).
Not done: dependency parser, NER, SRL, NLI trained model, WSD fix (acceptance A), unknown-vocab handling (H), security narrative J, research/agents/cyber-intel parts of directive 12, persistence for KG, mobile benchmarks.
Next: 1) acceptance H and J + WSD for "bank approved the loan" using ML POS; 2) dependency parser on EWT (UAS/LAS); 3) wire kgraph into orchestrator for conversation history facts; 4) bigger held-out relation set.

---
# Update 2026-12-22 (Directive 13: Intelligence Revolution, slice 1 = dependency parser + capability report)
Built: trained arc-standard dependency parser (EWT test UAS 0.865 / LAS 0.842 gold tags; 0.795 LAS with predicted tags on matching sentences; OOD LAS 0.81), wired into relations.frame (passive handling), `capabilities()` probe report. Engine 1.3.0.
Regression: tests/lang 87 pass, cloud 61, UI 50, V1 ensemble P0.97/R0.90 unchanged.
Not done: SRL, NER model, trained NLI/encoder, WSD fix, persistent KG, memory layers, research/agents/monitoring, mobile benchmarks, parser on scam text.
Next: 1) hold-out relation/WSD sets not written by me; 2) use parse in WSD and stance; 3) NER perceptron if CoNLL-licence data reachable (else UD-EWT has no NER); 4) KG persistence + retraction store.

---
# Update 2026-12-22 (Directive 14: repair/upgrade, slice 1)
Done: factuality-aware sentence relations; persistent evidence graph v2 (provenance, independent-source corroboration, negative/temporal facts, retraction/correction/forget, explicit inference rules, file persistence + migration); SQLite lexicon made an explicit optional asset with a reproducible rebuild script (+source XML now shipped). Tests: tests/lang 96 pass (+1 skipped when sqlite absent), cloud 61, UI 50, V1 unchanged.
NOT done (directive 14): SRL; trained NER; trained NLI/sentence encoder; WSD for "bank approved the loan"; non-projective parser and UD subtype labels (needs a different parser + retrain); memory layers (episodic/procedural/case); investigation agents; threat monitoring pipeline; Android measurements (no device here).
Next: 1) preserve UD subtypes (aux:pass, nsubj:pass, obl:agent) by retraining with full labels and measure; 2) WSD using parse + domain; 3) orchestrator memory layers on top of kgraph; 4) larger independent test sets.

## Checkpoint 2026-12-25 (D17)
All regressions green (lang 111, cloud 61, UI 50, V1 unchanged). See NEXT_SESSION.md for numbers, caveats and exact next task.

## Checkpoint 2026-12-25 pm
All regressions green; see NEXT_SESSION.md (formal-text finding).

## Checkpoint 2026-12-25 evening (D19)
See NEXT_SESSION.md.
