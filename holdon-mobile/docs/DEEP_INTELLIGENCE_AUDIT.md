# Deep intelligence audit (2026-12-22) — baseline BEFORE this slice
Probe: `tools/lang/acceptance_baseline.js` (kept for reproduction), run against engine v1.1.0.
| Capability | Finding (measured) |
|---|---|
| Sentence similarity | `similarity()` = 0.7*cosine(PPMI+SVD bag) + 0.3*Jaccard. "purchased a car"/"bought an automobile" = 0.651; "purchased a car"/"sold her car" = 0.774 (higher!); "approved"/"did not approve" = 1.0. It cannot express negation, direction or contradiction. |
| Negation / quantifiers | Not represented in any sentence-level comparison. |
| Coreference | None (discourse module only finds contradictions/causal/conditionals/chain). |
| Knowledge graph | `graph.js` = lexical neighbours/paths over WordNet; no triple store, no provenance, no multi-hop facts. |
| Reported speech vs advice | "Never share your password." and "Someone told me never to share my password." both yield `{WARN_SECURITY:0.8}`. |
| WSD | Extended Lesk; authored smoke set 0.65 dev / 0.625 test (n=36); weak. |
| Duplicate/disconnected | `detect2.js` duplicates orchestrator entry; pattern layer is explanatory only (failed gate). |
Root weaknesses: (1) one cosine score answers every semantic question; (2) no structured event/fact representation; (3) no persistent typed facts. Everything here is rule-based or small-statistical except the UD-EWT POS tagger.
