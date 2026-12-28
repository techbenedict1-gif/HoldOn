# DATA_SOURCES (machine-readable twin: data/lang/registry/datasets.json)
| Source | Obtained | Licence | In the distributed package? | Used for |
|---|---|---|---|---|
| Open English WordNet 2024 | yes (GitHub release) | CC BY 4.0 | compact packs yes; 122 MB SQLite no (rebuild: tools/lang/build_lexicon.py) | lexicon, senses, relations, vectors, WSD |
| UD English-EWT | yes (git clone via add_repo) | CC BY-SA 4.0 | model only (pos_model.json); treebank text not bundled | POS training + evaluation |
| UD English-GUM | yes | CC BY-NC-SA 4.0 | NO | out-of-domain POS evaluation, local only |
| UD English-LinES | yes | CC BY-NC-SA 4.0 | NO | out-of-domain POS evaluation, local only |
| dr5hn countries-states-cities | yes | ODbL 1.0 | yes (data/geo_africa.json, attribution required) | place gazetteer |
| ExAIS Nigerian SMS, PsyScam reports | yes | none stated | NO (data); model trained on it is SHADOW only | evaluation / context model |
| Wiktionary, Wikidata, GeoNames, OSM, NLI/paraphrase/coreference/sarcasm/dialogue datasets | NOT obtained | - | - | blocked network or not located on reachable GitHub; nothing was fabricated |
| PhishTank, URLhaus, OpenPhish, UCI SMS, HuggingFace | blocked (HTTP 403 at proxy) | - | - | - |
Everything downloaded was integrity-hashed where it feeds a model (see models.json). Rebuild: tools/lang/*.py|js, tools/pos/train_pos.py (commands in CHECKPOINT.md).

## gemoji (emoji knowledge base)
github/gemoji @ fadaeaf1 `db/emoji.json`, MIT. 1,870 emoji with names, categories and tags -> `data/emoji_kb.json`. Not used for training. The pragmatic layer (valence/functions for ~45 emoji) is AUTHORED in `emoji.js` and is not derived from this data.
