# MODEL_SOURCES (machine-readable twin: data/lang/registry/models.json)
- Trained here: UPOS tagger (EWT, 94.2% test), context model (shadow), 48-d vectors (non-neural).
- Not available: any pretrained neural model (encoders, sentence embeddings, NER, parsers, coreference). Model hosts are blocked in this session. To add one later: obtain it from its official publisher, verify licence permits commercial redistribution, record sha256 in models.json, and implement the same function contract as pos_ml.js (`tag(words)`), then re-run tools/pos/eval_js.js.
