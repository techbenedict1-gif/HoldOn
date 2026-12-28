# Sentence relations, coreference, fact graph (engine v1.2.0)
Status: IMPLEMENTED + INTEGRATED (analyzeMessage.stance/.coref, orchestrator `understanding`, explanatory only) + TESTED (tests/lang/relations.test.js). NOT trained models; NOT PRODUCTION_READY.
- `lang/relations.js`: `frame()` (predicate, polarity, quantifier, subject/object), `relate(a,b)` -> equivalent | near_equivalent | entails | entailed_by | contradiction | converse | different_event | unrelated | undetermined, with evidence and unknowns (same time/scope is ASSUMED, stated as unknown). `stance()` -> request | warning | report | explain_question | statement. Uses WordNet synonyms/antonyms/hypernyms (first two senses) plus a small authored converse list (buy/sell etc.).
- `lang/coref.js`: gender/animacy/recency/subject agreement; returns `ambiguous` with candidates and a clarifying question when the top two are close. Authored name-gender list (small; names are never evidence of anything else).
- `lang/kgraph.js`: typed triples with status stated|inferred, confidence, source, timestamp, verified:false, retraction. Regex extractor for simple declaratives only. Transitive IS_A/PART_OF/OWNS/... closure gives inferred facts with the stated chain. Ownership never implies operation.
## Measured (authored smoke sets, NOT benchmarks)
- Acceptance tests B, C, D, E, F, G, I pass (tests/lang/relations.test.js). A (WSD "bank approved the loan") and H, J are NOT solved here.
- `data/lang/eval/relations_gold.json` (n=20, written after the module): relations 0.80 vs cosine-threshold baseline 0.10. Misses: company/firm, house/home, phone/mobile synonymy gaps; "The firm approved the loan" parse failure; "repaired" vs "broke" labelled diff by me but contradiction is arguably right.
## Limits
Single main verb per sentence; no passive role swap; no semantic role labelling; no dependency parser yet; coref cannot use world knowledge (ambiguity is reported, not resolved); KG extraction misses anything outside ~10 patterns; no negated-fact storage.

## Update: trained dependency parser (engine v1.3.0)
`lang/dep.js` + `data/dep_model.json` (4.8 MB). Arc-standard transitions, averaged perceptron, 5 epochs, trained by `tools/dep/train_dep.py` on UD English-EWT TRAIN only (projective sentences; non-projective skipped). Model licence CC BY-SA 4.0 (attribution + share-alike). Weight pruning threshold (|w|>=1.5) was chosen on EWT dev; test was scored once afterwards.
| set | tags | UAS | LAS |
|---|---|---|---|
| EWT dev | gold | 0.8635 | 0.8406 |
| EWT test | gold | 0.8651 | 0.8420 |
| EWT test (only the 17,434/25,094 tokens in sentences where HoldOn's tokenizer matches UD) | predicted by HoldOn tagger | 0.8326 | 0.7948 |
| GUM test (OOD, eval only) | gold | 0.8359 | 0.8091 |
| LinES test (OOD, eval only) | gold | 0.8475 | 0.8060 |
Punctuation included. Speed ~0.9 ms per sentence (desktop). NOT measured on SMS/scam text or on a phone. Known limits: UD subtypes dropped (aux:pass), no non-projective arcs, no pretrained embeddings (so far below transformer parsers at ~95 UAS).
Integration: `relations.frame()` now takes subject/object/negation/quantifier/passive from the parse (heuristic fallback if parse fails). Passive "The bank was paid by the agent" is no longer equal to the active form. `lang.capabilities()` probes every capability at call time and lists SRL, neural encoder and trained NLI as UNAVAILABLE.

## Update (engine 1.3.x): factuality + persistent evidence graph
- Sentence relations now carry factuality: asserted / hedged (might, may, possibly) / attributed (X claims that ...). A hedged or attributed statement is never "equivalent" to an asserted one: labels `possible_not_established` and `unverified_claim`, with the core relation kept in `coreLabel`. Tested on the 6 difficult sentences from the directive.
- `kgraph.js` v2 (schema 2): pluggable storage (MemoryStore; node `tools/kg/filestore.js` with atomic write; mobile should pass an AsyncStorage adapter), v1->v2 migration, negative facts, temporal validity, conditions, status unverified | corroborated | verified | disputed | retracted. Repeated claims from ONE source add observations, not corroboration; extracted text is never verified (verify() needs verifier + evidence); contradictions mark both facts disputed; correct(), retract(), forget(source) (user-controlled deletion), explicit alias() (no automatic name merging).
- Inference is a per-relation table (`RULES`): IS_A/PART_OF/LOCATED_IN compose; OWNS and SUBSIDIARY_OF chains yield only OWNS_INDIRECTLY / INDIRECT_SUBSIDIARY_OF (never "owns"/"operates"); CAUSES, WORKS_FOR, OPERATES, CREATED_BY, USED_FOR are never chained.
- NOT done: SQLite/indexed storage for large graphs (JSON snapshot is rewritten on each change; fine for thousands of facts only), entity linking to external IDs, confidence calibration (confidence = 0.9*(1-0.5^distinct_sources) is a heuristic, not calibrated), graph not yet fed by conversation history in the orchestrator.
## Optional SQLite WordNet
`data/lang/lexicon/holdon_lexicon.sqlite` (~122 MB) is an optional asset, excluded from the zip. `tools/lang/setup_lexicon.sh` rebuilds it from the bundled OEWN 2024 source in ~7 s (verified: counts test passes after rebuild). When absent, the lexicon_full test is reported SKIPPED with the reason, not passed.
