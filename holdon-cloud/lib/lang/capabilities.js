/* Capability report: each entry is PROBED at call time (runs a tiny real call). A capability whose model/data is missing or whose probe fails is reported UNAVAILABLE, never operational.
   kind: trained | knowledge-based | rule-based. eval: measured numbers with provenance (see docs); null when none exists. */
const probes = [
  ['pos_tagging', 'trained (averaged perceptron, UD-EWT train)', L => L.syntax.tagUD('The bank approved the loan.').length === 6, { metric: 'UPOS acc', EWT_test: 0.9423 }, 'not measured on SMS/scam text'],
  ['dependency_parsing', 'trained (arc-standard perceptron, UD-EWT train, projective only)', L => { const t = L.syntax.tagUD('The firm approved the loan.'); const p = require('./dep').parse(t.map(x => x.t), t.map(x => x.ud)); return p.filter(x => x.head === 0).length === 1; }, { metric: 'gold tags EWT test', UAS: 0.8651, LAS: 0.842, predicted_tags_LAS: 0.7948 }, 'labels lose UD subtypes (aux:pass etc.); non-projective trees impossible; not measured on SMS'],
  ['word_sense_disambiguation', 'knowledge-based (extended Lesk over OEWN + 48-d retrofitted vectors)', L => Array.isArray(L.lexicon.senses('bank', 'n')) && L.lexicon.senses('bank', 'n').length > 1, { metric: 'acc, authored 36-item smoke set', dev: 0.65, test: 0.625 }, 'weak; "The bank approved the loan" still wrong; no standard WSD benchmark reachable'],
  ['sentence_relations', 'rule-based + WordNet (NOT a trained NLI model); uses the trained dependency parse', L => L.relate('She bought a car.', 'She did not buy a car.').label === 'contradiction', { metric: 'acc, authored 20-pair set (written after the module)', relations: 0.8, cosine_baseline: 0.1 }, 'single main verb; synonym gaps; no SNLI/MNLI evaluation'],
  ['message_stance', 'rule-based', L => L.stance('Never share your password.').kind === 'warning', null, 'regex patterns; not evaluated on a held-out set'],
  ['coreference', 'rule-based (agreement + recency + subject preference); reports ambiguity', L => L.coref.resolve('Daniel called Peter because he needed help.').pronouns[0].resolution === 'ambiguous', null, 'no benchmark; authored name-gender list; no world knowledge'],
  ['fact_graph', 'rule-based extraction + typed triple store with provenance (in-memory, not persisted)', L => { const g = new L.kgraph.KG(); g.ingest('A dog is an animal.'); return g.ask('Is a dog an animal?').answer === 'yes'; }, null, '~10 sentence patterns; no persistence; no entity linking'],
  ['semantic_similarity', 'statistical (PPMI+SVD 48-d vectors; NOT a transformer)', L => typeof L.similarity('a car', 'a vehicle').score === 'number', { metric: 'AUC on 32 authored pairs', auc: 0.714 }, 'cannot express negation/direction; use sentence_relations for that'],
  ['named_entity_recognition', 'rule/gazetteer (201 authored organisations, patterns)', L => Array.isArray(L.analyzeMessage('Call GTBank on 08012345678').entities), null, 'no trained NER; no CoNLL evaluation'],
  ['emoji_intelligence', 'segmentation: hand-written scanner verified against Intl.Segmenter; names/tags: gemoji (MIT) lookup; pragmatic readings: AUTHORED table (not trained)', L => L.emoji.segment('👍🏾🇳🇬').length === 2 && L.emoji.interpret('Okay 🙄').readings.length >= 2, { metric: 'cluster boundary agreement with Intl.Segmenter on 1,870 gemoji entries + 267 concatenations', agreement: '1870/1870 standalone; >=99% concatenated (see tests/lang/emoji.test.js)' }, 'pragmatic table covers ~45 emoji; no benchmark for emoji sentiment/sarcasm was reachable; meanings vary by community and are returned as alternatives'],
  ['semantic_role_labelling', null, null, null, 'NOT IMPLEMENTED (dependency labels only)'],
  ['neural_sentence_encoder', null, null, null, 'NOT AVAILABLE: model hosts unreachable from the build environment; nothing bundled'],
  ['trained_nli', null, null, null, 'NOT AVAILABLE: no NLI data or model obtainable here']
];
function report(L) {
  return probes.map(([id, kind, probe, ev, limits]) => {
    if (!probe) return { id, status: 'UNAVAILABLE', kind: null, eval: null, limitations: limits };
    let ok = false, err = null; const t0 = Date.now(); try { ok = !!probe(L); } catch (e) { err = String(e.message || e).slice(0, 120); }
    return { id, status: ok ? 'OPERATIONAL' : 'FAILED', kind, probeMs: Date.now() - t0, eval: ev, limitations: limits, error: err };
  });
}
module.exports = { report };
