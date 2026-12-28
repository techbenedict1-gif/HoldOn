# HoldOn Language Engine

Entry point: `overlay/src/lib/lang/index.js` (Node, offline, deterministic, never logs or stores message text).
`analyzeMessage(raw)` returns repaired text, language mix, acts with evidence, discourse findings (contradictions, causal chains), entities and look-alike-link checks, grammar and temporal data.
The existing detector (`detect.js`, `net.json`, rules, tactics, AETHER) is **unchanged**: verdicts are exactly as before. The engine adds explanation and evidence beside it.

## Layers (file -> what it really does)
| Layer | File | Method | Honest limits |
|---|---|---|---|
| Lexicon | `lexicon.js`, `lexicon_full.js` | OEWN 2024: core pack on device (86,401 words, 6,808 core lemmas with senses), full SQLite on server | no Wiktionary/ConceptNet; idioms and phrasal verbs only as far as WordNet multiword entries (73,309) |
| Morphology | `morph.js` | irregular tables + rules + WordNet derivation families, gated prefix/suffix analysis | `dismissed` is still split as dis+miss (flagged `derivationConfirmed:false`) |
| Tokenizer | `tokenize.js` | words, numbers, money, time, phone, url, email, emoji | `3.5pm` quirk |
| Abbreviations | `abbrev.js` | 369 abbreviations / 405 readings incl. Nigerian shorthand; context cues choose the reading | authored list, not exhaustive |
| Spelling/obfuscation | `spell.js` | Unicode folding, homoglyphs, leet, spaced letters, defang, Damerau-Levenshtein with keyboard adjacency; typo repair only toward fraud vocabulary; never applied to Pidgin/Hausa/Yoruba/Igbo text | general-vocabulary typo repair is off by default |
| Local languages | `local.js` | word lists: pcm 291, ha 161, yo 107, ig 103 | small; Hausa/Yoruba/Igbo need native review |
| Entities | `entities.js` | 201 authored entities, 229 authored official domains, domain look-alike analysis, Luhn, redaction | official domains are authored, not verified; a mismatch is evidence, not a verdict |
| Grammar | `syntax.js` | Viterbi POS tagger over lexicon candidates with hand-set transitions; chunks, clauses, voice, tense, negation, mood, conditionals, temporal expressions, grammar checks | **not trained on a treebank; accuracy not measured against gold**; weak on long nested sentences |
| Semantics | `semantic.js` | PPMI+SVD vectors (48-d, 20,286 words) trained by HoldOn on OEWN glosses plus training text, retrofitted to WordNet links, SIF weighting; knowledge-based WSD; 23 concepts; speech-act frames | vectors are small, not a transformer; similarity is soft relatedness and ignores negation |
| Discourse | `discourse.js` | warns-then-asks, free-but-pay, reward-before-fee, causal and conditional markers, conversation escalation | rule-based |
| Knowledge graph | `graph.js` | word -> sense -> concept -> domain edges, lexical relations, BFS path | built lazily from the packs |
| Domains | `data/domains.json` | 44 WordNet topic domains + 10 lexicographer-file domains | thin in WordNet: education 6, engineering 7, economics 17, politics 29, government 27, finance 34 words |
| Fusion | `fusion.js` | 69-feature vector + logistic model (`data/fusion_model.json`) | **not used for verdicts** (see results) |

## Measured results (reproducible; all numbers from this checkout)
* Existing detector, unchanged: sealed 182 msgs alarm-recall 0.78, false alarms 1/91; dev 178: recall 0.73, 3/89; `tools/eval.js` ensemble P 1.00 R 0.92 on its 89-message set; cloud tests 57/57; RN harness 50/50.
* Language tests: `node --test tests/lang/lang.test.js` -> 36 pass, 0 fail.
* Fusion logistic model (trained on 1,609 train rows only; threshold and C chosen on dev; sealed touched once for reporting): dev AUC 0.910, sealed AUC 0.915 versus the existing net 0.972 / 0.981. Stacking both gave no gain (sealed AUC 0.981 vs 0.981). Lowering the threshold to catch the net's misses costs ~10% false alarms. Hence fusion is exposed for explanation only.
* Obfuscation robustness (`tools/lang/eval_robustness.js`, sealed scams perturbed): the existing detector already holds recall under leet/spacing/homoglyph/zero-width/typo/defang (0.75-0.79 vs 0.78 clean); the repair step leaves recall unchanged (never lower) and changes 4 of 91 clean scam texts.
* Similarity (`tools/lang/eval_similarity.js`, 32 authored pairs): AUC 0.714, accuracy 0.688. Modest.
* Act coverage: on English train+dev, 23% of scams still show no request/claim/threat act (down from 26%); precision of REQUEST_SECRET 32 scam / 0 legit, REQUEST_INSTALL_ACCESS 13/0, REQUEST_FEE_FIRST 53/4. Payment and link requests are inherently ambiguous in legitimate commerce.
* Speed: mean analysis ~5-15 ms/message in Node; repair < 6 ms.

## Data infrastructure
`tools/lang/data_tools.js` (validate, MinHash/LSH near-duplicate detection, group-aware split, leakage check, content-hash manifest). Verified: no near-duplicates between train, dev and sealed.
`tools/lang/registry.js`: quarantine (consent, schema, injection patterns, duplicates of protected sets, source flooding, label conflicts), regression gate (dev+sealed AUC and false-alarm veto), versioned promote, rollback. Feedback is never ground truth.

## Run / test
```
node --test tests/lang/lang.test.js                       # language engine tests
node tools/eval.js && node ../holdon-cloud/test/test.js && bash tests/run.sh   # existing suites
node tools/lang/eval_robustness.js; node tools/lang/eval_similarity.js -v
# rebuild data (needs the OEWN xml.gz in data/lang/source/)
python3 tools/lang/build_lexicon.py && node tools/lang/build_concepts.js --words && node tools/lang/build_packs.js --k 6000 && node tools/lang/build_concepts.js
python3 tools/lang/build_domains.py && python3 tools/lang/train_vectors.py 48 20000
for s in train/ng train/en_pcm train/round2 train/round3 dev sealed; do node tools/lang/extract_features.js data/$s.jsonl data/lang/build/feat_$(basename $s).jsonl; done
node -e "console.log(JSON.stringify(require('./overlay/src/lib/lang/fusion').NAMES))" > /tmp/fusion_names.json && python3 tools/lang/train_fusion.py
node ../holdon-cloud/scripts/sync.js      # copies engine + language engine to the cloud service (POST /v1/language)
```
Cloud: `POST /v1/language {text}` (authenticated like /v1/scan; text analysed in memory only). Set `HOLDON_LEXICON_DB` to use the full SQLite lexicon.

## Not done / known limits
* On-device (Expo) use: modules read JSON with `fs`; a bundler adapter is needed. The web bundle does not include the engine (size ~6.7 MB).
* Wiktionary, ConceptNet, Wikidata, treebank, pretrained embeddings: blocked offline; not integrated.
* Idioms, slang, sarcasm and indirect requests: only the authored phrase lists; no sarcasm model.
* Hausa/Yoruba/Igbo: word lists only, no grammar; needs native review. Pidgin: light rules.
* Real labelled data and a held-out real-traffic test are still required before any accuracy claim beyond these synthetic sets.
