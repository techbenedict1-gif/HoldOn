# NEXT_SESSION (updated 2026-12-28) — D26
Built: cases/evidence/dossier/ZIP/reporter, Watchtower + web push, threat network facade, installable PWA + install button, install analytics, Kotlin foundation (uncompiled). See docs/D26_STATUS.md.
NEXT: (1) compile Kotlin in a real Gradle project and test on a device; (2) cases UI + Permission Centre + push-subscribe UI; (3) model routing, audio/video analysis, Response engine; (4) verify official reporting channels; (5) live push test.

---
# NEXT_SESSION (updated 2026-12-26 evening) — D21 UTFI directive
Built: lang/intent.js, utfi.js, orchestrator shadow 'intent' module (enforceIntent default OFF), cloud POST /v1/utfi, tests (lang 142 pass, cloud 65, UI 50), tools/utfi/eval_intent.js, docs/UTFI_STATUS.md (audit + 12-system status + measured results). V1 unchanged (P0.97 R0.90, 3/98; net md5 e0e883b1).
Decision for the owner: /v1/scan and the app still use the V1-compatible verdict. Enabling intent there (`config.enforceIntent=true`) measured +0 false alarms on all tested sets, but the evidence for the new phrasings is design examples only.
NEXT (in order): (1) build an independent indirect-intent benchmark (hand-reviewed, not written by the intent author); (2) confidence calibration (needs real labelled legit+scam; measure ECE); (3) entity relationship graph (phones/emails/domains/wallets, expiry, appeal); (4) conversation store with retention/deletion; (5) real licensed legitimate SMS + long emails (blocked hosts, see D20 section below); (6) UI: render the UTFI report in the app.

---
# NEXT_SESSION (updated 2026-12-26) — authoritative hand-off

## After D25
1. Build a labelled real screenshot/document set (licence-checked, consent-respecting) and add it to the evaluation lab; until then report no accuracy.
2. Live-verify vision + search providers with real keys (`VISION_*`/`ANTHROPIC_API_KEY`, `BRAVE_API_KEY`/`SEARXNG_URL`).
3. Persistent job queue; HEI/investigate evidence persistence (`HEI_DB`); Nigerian-language OCR models; production browser sandbox.
4. Owner decision pending: enforce the open-context veto (needs named approver in lab registry).

## D24 HEI progress
Done: HEI core + research + crawl + reviewer + API (docs/HEI_STATUS.md). Next: validate search adapters with real keys, intake of documents/EML/images into HEI, persistent job queue, evaluate HEI on labelled data via the lab (add HEI model to tools/lab), semantic entailment check, HEI UI, per-category detectors.

## D23 (Stage 2) progress
Done: audit (docs/D23_AUDIT.md) and evaluation lab (docs/LAB_STATUS.md). NOT started: Sections 3 (DeepLink calibration/persistence/prod browser), 4 (documents/email/image), 5 (24 modules), 6 (multilingual), 7 (graph), 8, 10, 11, 12. Suggested order: owner decision on enforcing the open-context veto -> document/email intake (EML first) -> per-category modules with lab evaluation -> labelled URL set for DeepLink calibration.

## D22 DEEPLINK (done this session)
Engine, API, dashboard and 30 tests built; see docs/DEEPLINK_STATUS.md. Next: labelled URL eval set + calibration, CT/ASN/WHOIS-history providers, PDF/email attachment investigation, persistent job store, individual scam-type modules, browser in a disposable container, run owner-chosen provider keys through licence review.

## D20 stretch (2026-12-26): "Extreme intelligence expansion" directive + emoji corpus
1. EMOJI CORPUS INTEGRATED: user file saved as data/emoji/holdon-emoji-corpus.css (a CSS custom property; the original was a raw emoji string). tools/emoji/ingest_corpus.js segments it with Intl.Segmenter: 1,782 clusters, 1,692 unique, 90 duplicates; coverage vs emoji KB: singles 1365/1365, flags 257/257, keycaps 12/12, ZWJ 48/58. The 10 gaps (Unicode 15.1 sequences: head shaking, phoenix, lime, brown mushroom, broken chain, 4 family sequences) added by tools/emoji/add_supplement.js (marked s:"supplement", names per Unicode). Now 100% (models/emoji_corpus_coverage.json). Emoji KB 1,880 entries. Meaning is still gemoji names/tags + authored pragmatic readings; the corpus is a LIST, it carries no meanings or labels.
2. NON-COMMERCIAL LOCKOUT (owner decision 2026-12-26; HoldOn may be offered commercially): CC BY-NC data is excluded from training AND evaluation. store.js now refuses nc_restricted always (old HOLDON_ALLOW_NC path removed); pipeline.py ingests NC adapters only with HOLDON_INCLUDE_NC=1 (default off) and the store was rebuilt without them (81,826 unique; licence classes open 77,307 / unknown 4,519); phishing_pot (CC BY-NC, 14k emails, 2 GB) and phishfuzzer clones DELETED (ledger: excluded_noncommercial); GUM/LinES/MasakhaNER marked excluded in the registry; train_pos.py no longer evaluates on GUM/LinES; capabilities.js no longer reports GUM/LinES numbers. WITHDRAWN: earlier out-of-domain figures (POS GUM 0.9395 / LinES 0.9235; parser OOD LAS 0.809/0.806) were measured on NC data and are no longer reported. Only UD-EWT in-domain numbers stand.
3. DISCOVERY: GitHub search API is unusable here (needs a linked GitHub account; tools/acquire/discover.py detects this and stops with an explicit message; `--import` takes web-search finds into data/acquire/candidates.jsonl). Real discovery = WebSearch -> add_repo clone -> acquire.py licence gate.
4. NEW REAL SOURCE USED: ipridem/smishguard (MIT; acquired via acquire.py after reading LICENSE). Its adversarial/corpus.csv = 40 HAND-AUTHORED Zimbabwe mobile-money SMS (20 smish / 20 genuine): evaluation-only, never trained. V1: recall 0.90 on its smish (18/20 per store eval; earlier ad-hoc run 17/20) and 3/20 false alarms on genuine mobile-money/telco/DHL/university SMS (all net-only alarms; both vetoes change nothing). Misses: agent-reversal ('sent money by mistake, send it back'), advance-fee job, Shona code-mixed reversal. Tiny, authored; indicative only. (models/store_eval_smishguard_adversarial.json)
5. BLOCKED (catalogued as manual-upload; need hosts allowed or files uploaded): Mendeley f45bkkt8pr (CC BY 4.0 per landing page), Mendeley znsk27yk3h (English+Bangla consented scam/ham), MOZ-Smishing (HF), Zenodo curated phishing emails (aggregate of old corpora, not independent). Also seen, not acquired: Kaggle Swahili Bongoscam, HF Shade63 (synthetic-looking, licence unclear), DataPhish/PhishingSpamDataSet (probably NC).
6. Tests: tests/lang 126 pass/0 fail; RN UI 50; cloud 61; V1 ensemble P 0.97 R 0.90 (3/98) unchanged; net.json md5 e0e883b1.
## EXACT NEXT TASK
Provide hosts (data.mendeley.com, zenodo.org, huggingface.co, archive.ics.uci.edu) or upload the Mendeley/MOZ-Smishing files; `acquire.py register <id> <path>`; add pipeline adapters; evaluate V1/vetoes on real LEGIT SMS (open licence only). Then consider a shadow rule for 'mistaken transfer, send it back' reversal and advance-fee job-offer patterns (the 2 recurring V1 misses), evaluated on held-out data only.

---
# NEXT_SESSION (updated 2026-12-25 evening) — authoritative hand-off
## D19 summary (this stretch)
1. SPLIT BUG FIXED (docs/SPLIT_BUG.md): tools/lib/split.js exact md5%100 = Python; ~63% of the old JS "held-out" ExAIS/PsyScam sets were in the LEGACY context model's training data. Corrected legacy numbers: ExAIS HAM false alarms 17.0% -> 6.2%, but real-spam alarms 190 -> 87 and (below) real smishing recall collapses. Legacy veto must NEVER be enforced.
2. ACQUISITION ENGINE: tools/acquire/acquire.py (git/http/manual adapters, licence gate with quarantine, resumable HTTP, ETag/commit change detection, safe archive extraction, append-only ledger data/acquire/ledger.jsonl, reports docs/ACQUISITION_REPORT.md, docs/SOURCE_DIVERSITY.md via diversity.py). Catalogue data/acquire/sources.json (18 sources). Tests tests/lang/acquire.test.js.
   Real outcomes: UCI/URLhaus/OpenPhish blocked (403), PhishTank DNS-unresolvable here; 6 GitHub repos cloned to QUARANTINE with NO licence file (smish_dt aggregator, SpamHunter, spstudy Super, Kor-smishing, RevisedIndian, GregaVrbancic URL-features); wspr-ncsu/sms-phishing is MIT => acquired and usable.
3. FIRST REAL SCAM DATA: NCSU public-gateway smishing (MIT): 68,029 raw -> 14,282 unique -> 5,979 campaigns (flagged by VirusTotal/APWG; automated, not human-verified; includes gambling/promo; destination numbers dropped). V1 recall on held-out campaigns (exact group >=60, n=2,255): 0.626 (message-level 0.754; <80 chars only 0.47). Latin script 99%: no African-language content.
4. Open context model v0.3.0 (trained with NCSU positives group<40): real held-out smishing recall unchanged (0.626 -> 0.625), Pidgin tweet false alarms 13.9 -> 2.5%, ExAIS HAM only 17.0 -> 15.0%. Still SHADOW. Earlier v0.2 would have cut real smishing recall to 0.40 - caught only because real scam data now exists.
5. Second-opinion net (overlay/src/lib/net_formal.json v2, candidate net trained with NCSU scams + NaijaSenti tweets + UD-EWT formal text as legit; models/net_candidate_b3.json): orchestrator shadow veto (threshold 0.1, all lengths, net-only alarms, never with hard evidence). When enforced: Pidgin tweets 13.9->3.1%, Yoruba 4.9->1.6, Igbo 3.0->0.7, Hausa 4.2->2.5; Enron ham 600ch 76.6->43.4, ham 160ch 33.8->30.8; ExAIS HAM 17.8->13.5 (test half); authored dev/sealed scam recall unchanged (0.719/0.780); PsyScam 0.915->0.889; Enron "spam"(not fraud) 0.948->0.656. CAVEAT: threshold 0.1 was picked while looking at those test columns (not independent); NOT enforced.
6. Candidate nets REJECTED as a replacement for the shipped net: b3 raises held-out real smishing recall 0.626 -> 0.922 and nearly removes tweet/Enron false alarms, but lowers authored-scam recall 0.78 -> 0.67, PsyScam 0.89 -> 0.55, ExAIS spam 0.34 -> 0.19 (domain-confound risk: it may have learned "gateway-SMS style = scam; tweet/formal = benign"). Union V1 OR b3: NCSU 0.954 but no false-alarm gain. Needs real LEGITIMATE short SMS (licensed) to resolve - none available.
## Tests (2026-12-25): tests/lang 122 pass (check run); cloud 61; RN UI 50; V1 ensemble P 0.97 R 0.90 (3/98) unchanged; shipped net.json unchanged (md5 e0e883b1...).
## EXACT NEXT TASK
1. Obtain licensed REAL LEGITIMATE SMS/notifications (bank alerts, OTP, delivery, telco) and real long phishing/BEC emails: ask the user to allow hosts (Hugging Face MOZ-Smishing / AfricaNLP mobile-money smishing, Mendeley CC BY 4.0 smishing set f45bkkt8pr, Zenodo curated phishing email sets, UCI, URLhaus) or to upload files, then `acquire.py register`.
2. With real legit SMS: decide net b3 / union / veto policies on a genuinely independent test; until then shipped V1 stays.
3. Get licence clarification (email maintainers) for quarantined repos; contact ExAIS/PsyScam authors.
4. Earlier backlog: FrequencyWords lexicon, parser UD subtypes, WSD, memory layers, human-review workflow.

---
# NEXT_SESSION (updated 2026-12-25 pm) — authoritative hand-off
## Added after D17: long-formal-text false alarms (D18 start)
Acquired (local eval only): Enron-Spam CSV mirror (33,716 emails; 29,846 unique; GPL-3 mirror, corpus terms unclear => not bundled, not trained on). Other repo names I tried were guesses and unreachable (recorded in registry). Phishing-Dataset (GregaVrbancic) is URL features, not text.
FINDING: V1's alarm on real corporate email grows with length, almost always from the text net alone (evidence=['model']): ham alarm rate 20% @80ch, 28% @160, 49% @300, 78% @600. Cause: net training data has no formal legitimate English (formal = scam in its training distribution). V1 itself is UNCHANGED.
Tried: retraining the net with 2,279 formal-English legit messages (UD-EWT non-email genres, train split, CC BY-SA) - tools/net/build_formal_negatives.py, HOLDON_EXTRA env hook in make_dataset.js, HOLDON_BUILD/HOLDON_NET_OUT in train_net.py. REJECTED as a replacement: any weight (0.25..10) cut authored scam recall (sealed 0.78 -> 0.63-0.66) and real-scam-text recall collapsed. Baseline retrain is byte-identical to shipped net.json (reproducible).
SHIPPED AS SHADOW: overlay/src/lib/net_formal.json (weight 0.25) as a veto-only second opinion in orchestrator (`config.enforceFormalText=false`, threshold 0.3, only texts >160 chars, only when V1's sole evidence is the net, never with hard evidence, never raises). Measured (models/formal_text_eval.json): Enron ham 600ch alarms 76.6% -> 12.6%; ham 160ch unchanged (gate); sealed authored scam recall 0.780 -> 0.769 (-1/91); tweets pcm 13.9 -> 10.8%; ExAIS HAM 14.7 -> 12.4%; BUT Enron 'spam' 600ch 94.8 -> 31.4%, PsyScam reports 91 -> 61% (spam != fraud and PsyScam are long victim narratives, so unclear how much is true recall loss; no real long fraud-message corpus exists locally to decide). Therefore NOT enforced.
Known bug to fix: tools/context/*.js `grp()` uses parseInt of a 32-hex md5 -> float, always even; the grp>=50 filters keep only even groups (still a deterministic held-out subset, halves parity splits are invalid). eval_formal.js uses an md5-tail hash instead.
Tests: tests/lang 115 pass/0 fail; cloud 61; RN UI 50; V1 ensemble P 0.97 R 0.90 unchanged. Cloud sync now copies net_formal.json.
## EXACT NEXT TASK (revised)
1. Find a real, licensed LONG fraud-message corpus (BEC/phishing emails: e.g. public phishing-email repos with stated licence) to decide whether the formal veto can be enforced; until then keep shadow.
2. Fix grp() everywhere; rerun context evals.
3. Then the earlier list below (adapters for licensed SMS corpora, FrequencyWords lexicon, parser subtypes, WSD, memory layers).

---
# NEXT_SESSION (updated 2026-12-25) — authoritative hand-off; details in docs/CHECKPOINT.md
## D17 milestone DONE (tested)
Data ecosystem: tools/data/{pipeline.py,dashboard.py,probe_fp.js,probe_veto.js} build data/store/holdon_data.sqlite (67,504 unique records; gitignored, rebuild with `python3 -I tools/data/pipeline.py`, needs clones of hausanlp/naijasenti, ExAIS, PsyScam). docs/DATA_DASHBOARD.md is generated from the store. NaijaSenti (CC BY 4.0, 61,017 tweets pcm/yo/ig/ha) = real ORDINARY text with sentiment labels only; no human-verified fraud label exists anywhere locally.
Finding: V1 false-alarm rate on ordinary Nigerian-language tweets (test, leakage excluded): Pidgin 13.9%, Yoruba 4.9%, Hausa 4.2%, Igbo 3.0%.
Open (licence-clean) context model `context_model_open.json` (threshold 0.1, chosen on validation only): Pidgin 13.9->2.3%, Yoruba 4.9->2.0%, Igbo 3.0->1.9%, Hausa 4.2->3.8%. Weak on real SMS HAM (15.2->13.1% vs legacy 4.5%); real SPAM alarms 217->204; PsyScam recall 313->312. STILL SHADOW/OPT-IN (`setContextModel('open',0.1)`): positives are synthetic, negatives are tweets (domain gap), no real Nigerian-language scam data.
## Tests (last run 2026-12-25): tests/lang 111 pass / 0 fail (new data_store.test.js); cloud 61 pass; RN UI 50 pass; V1 ensemble P 0.97 R 0.90 (3/98 false alarms) unchanged.
## Blockers
Blocked hosts (403): HuggingFace, raw.githubusercontent, unicode.org, PhishTank, URLhaus, OpenPhish, UCI, arXiv. Public GitHub repos clone via add_repo. No Android device. ExAIS/PsyScam have no licence: author permission needed before enforceContext with the legacy model; never bundle them.
## NOT done (do not claim)
20M-record corpus (have 67.5k unique, mostly tweets); real Nigerian-language scam/legit SMS; SRL; trained NER/NLI/sentence encoder; WSD ("The bank approved the loan"); parser UD subtypes and non-projective arcs; memory layers; investigation agents; threat feeds; Android measurements; human-review workflow; resumable download adapters; FrequencyWords (cloned, unused) and MasakhaNER (cloned, CC BY-NC, eval-only, unused).
## EXACT NEXT TASK
1. Search public GitHub repos (via add_repo) for real, licensed SMS/phishing/scam corpora (esp. Pidgin/African) and add adapters to tools/data/pipeline.py; record every outcome in data/lang/registry/datasets.json.
2. Use FrequencyWords top-N lists for ha/yo/ig to build a licence-clean vocabulary/lexicon feature (CC BY-SA: keep derived list separate).
3. Re-evaluate the open model on any new real short-message data before any enforcement decision.
4. Then: parser UD subtypes, WSD, memory layers (see prior list).

---
## Previous hand-off (2026-12-24)
# NEXT_SESSION (updated 2026-12-24) — authoritative hand-off; details in docs/CHECKPOINT.md
## Completed (verified by running tests this session)
Language engine 1.4.0: trained UD-EWT POS tagger (94.2% test) and arc-standard dependency parser (EWT test UAS .865/LAS .842 gold tags; OOD LAS ~.81); factuality-aware sentence relations (purchase/sold/passive/negated/might/claims); persistent evidence graph v2 (kgraph.js) with source-independent corroboration and per-relation inference rules; coreference with explicit ambiguity; message stance; emoji intelligence (cluster segmentation verified vs Intl.Segmenter, gemoji KB, authored pragmatic readings); capability report `lang.capabilities()`; optional SQLite WordNet with reproducible rebuild; context-model veto (SHADOW) and unified orchestrator.
## Tests (last run): tests/lang 105 pass / 0 fail; cloud 61 pass; RN UI 50 pass; V1 ensemble P 0.97 R 0.90 unchanged.
## Files touched this stretch
New: lang/{relations,coref,kgraph,dep,emoji,capabilities}.js, data/{dep_model,emoji_kb}.json, tools/{dep,emoji,kg}/*, tools/lang/{eval_relations,setup_lexicon.sh,acceptance_baseline}, tests/lang/{relations,kgraph,dep,emoji}.test.js, docs/{DEEP_INTELLIGENCE_AUDIT,RELATIONS_AND_KNOWLEDGE,NEXT_SESSION}.md. Modified: lang/index.js, lang/data.js, orchestrator.js.
## Blockers
Network: HuggingFace, unicode.org, raw.githubusercontent, PhishTank, URLhaus, OpenPhish, UCI, arXiv blocked (HTTP 403) => no pretrained encoders/NLI/NER data, no threat feeds. Public GitHub repos can be cloned via add_repo. No Android device => no Android measurements. Dataset authors' permission still needed before enabling `enforceContext`.
## NOT done (do not claim)
SRL; trained NER; trained NLI/sentence encoder; WSD ("The bank approved the loan" still wrong); UD label subtypes and non-projective arcs in the parser; Nigerian Pidgin evaluation data; memory layers (episodic/procedural/case); investigation agents; threat monitoring; 20M-record foundation (only OEWN 161,705 entries + 3.8k real SMS + 730 reports exist locally); Android/battery measurements; human-review/appeal workflow.
## EXACT NEXT TASK
1. Retrain parser keeping UD subtypes (aux:pass, nsubj:pass, obl:agent); re-measure; use in relations passive detection.
2. WSD using parse + domain; build a held-out set NOT written by me (try add_repo for a WSD/STS repo with a clear licence).
3. Orchestrator memory layers on kgraph (short-term, episodic, case) with deletion.
4. Try add_repo for Nigerian Pidgin / NLI / NER datasets (record every failure in data/lang/registry/datasets.json).
