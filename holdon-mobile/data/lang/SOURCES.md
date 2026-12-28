# Source and dataset register (updated 2026-12-21)
| Source | Status | Licence | Records | Use / limits |
|---|---|---|---|---|
| Open English WordNet 2024 (GitHub release asset) | acquired | CC BY 4.0 | 161,705 entries / 120,630 synsets | lexicon, senses, relations; English only |
| Universal Dependencies English-EWT (github.com/UniversalDependencies/UD_English-EWT, via add_repo) | acquired | CC BY-SA 4.0 | 16,622 sent. (train 12.5k/dev 2k/test 2k) | POS gold. Used to MEASURE the tagger (dev: see CHECKPOINT). Not yet used for training; a model trained on it would inherit share-alike. Web text, not SMS/scam text |
| dr5hn/countries-states-cities-database | acquired | ODbL 1.0 | NG: 37 states, 1,104 cities; African countries | `data/geo_africa.json`, entity recognition only. Place is never evidence |
| Phishing.Database (github.com/mitchellkrogza/phishing.database via add_repo, commit 8220afb2) | acquired 2026-12-22 | MIT (commercial+redistribution OK, attribution) | 393,419 active domains + 60,665 active links -> 395,169 unique hosts | Time-sensitive threat intel, bundled as 48-bit hashed index (3.1 MB), 14-day expiry then 'stale'. Community feed, liveness-tested not human-verified; aggregates other feeds (PhishTank/OpenPhish upstream terms not independently verified here). No legit negatives |
| URLhaus (abuse.ch), PhishTank, OpenPhish, UCI SMS Spam (archive.ics.uci.edu) | BLOCKED by session network policy (HTTP 403 on official hosts, probed once 2026-12-22) | URLhaus CC0, UCI CC BY 4.0, PhishTank/OpenPhish need terms/registration (not verified) | - | Cannot acquire without the person allowing the hosts (paid plan: Settings > Capabilities) or supplying the files |
| AfriScam, ScamBench | NOT FOUND/UNREACHABLE | unknown | - | no repository could be located (GitHub search needs a linked account); exact repo URLs or files from the user needed |
| HuggingFace datasets/models | BLOCKED (proxy) | - | - | no pretrained models or HF corpora reachable |
| raw.githubusercontent.com, codeload | BLOCKED | - | - | only git clone via add_repo works, for public repos |
| Wiktionary, Wikidata, GeoNames, OSM, name datasets, phishing/spam corpora | NOT YET TRIED | - | - | next: try via add_repo (GitHub-hosted mirrors only) |
| HoldOn authored data (train/dev/sealed, ~2k rows) | authored by AI | project | 1.6k train, 178 dev, 182 sealed | synthetic, template-like; no real labelled traffic exists; labels are unverified by humans |
Rule: names, nationality, language and location are never criminal evidence. Official domains stay `verified:false` until checked against an authoritative source.

## Added 2026-12-22 (Directive 5) - see data/lang/registry/datasets.json (authoritative)
- ExAIS/FUNAAB Nigerian SMS (real, 5,240 -> 3,789 after dedup): acquired, NO licence stated -> local evaluation only, never bundled.
- PsyScam D2 (real victim scam reports, 730): acquired, NO licence stated -> local evaluation only.
- Blocked by network: PhishTank, URLhaus, OpenPhish, UCI SMS Spam, arXiv, HuggingFace. ScamBench (HF) is CC-BY-SA but self-tagged synthetic. AfriScam: no public source found.
