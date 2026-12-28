'use strict';
/* Independent reviewer. Receives the RAW artefacts (evidence records, comparisons, deeplink reports, contradictions) plus the proposal, re-derives what it can from the evidence itself, and may REJECT or DOWNGRADE.
   It does not read the proposer's reasoning as evidence. Deterministic rule battery (no LLM here). Agreement is never counted as evidence. */
const { freshness } = require('./evidence');
function review(a, p, { store } = {}) {
  const out = { challenges: [], adjustments: [], final_outcome: p.outcome, status: 'agreed' }; const ch = (rule, msg, to) => { out.challenges.push({ rule, message: msg }); if (to && rank(to) < rank(out.final_outcome)) { out.adjustments.push({ rule, from: out.final_outcome, to, because: msg }); out.final_outcome = to; out.status = 'overruled'; } };
  const ev = a.research ? a.research.evidence : []; const byId = Object.fromEntries(ev.map(e => [e.id, e]));
  // R1: every evidence id cited by the proposal must exist, hash-verify and have a retrieval timestamp
  const cited = new Set(Object.values(p.dimensions).flatMap(d => (d.per_claim || []).flatMap(x => x.evidence_ids)).concat(p.dimensions.fraud_indicators.indicators.map(i => i.evidence_id).filter(Boolean)));
  for (const id of cited) { const e = byId[id]; if (!e) ch('R1_unretrieved_source', `cited evidence ${id} does not exist among retrieved records`, 'inconclusive'); else if (store && !store.verify(e)) ch('R1_hash_mismatch', `evidence ${id} no longer matches its content hash`, 'inconclusive'); else if (!e.retrieved_at || !e.content_sha256) ch('R1_incomplete_record', `evidence ${id} lacks retrieval metadata`, 'inconclusive'); }
  if (p.outcome === 'verified_against_authoritative_sources') {
    const sup = ev.filter(e => e.relation === 'supports' && e.authentication.official || e.relation === 'supports' && ['institutional_publication', 'fact_checker'].includes(e.source_class));
    if (!sup.length) ch('R2_no_authoritative_support', 'no official/institutional source with a matching passage was actually retrieved', 'inconclusive');
    if (sup.length && sup.every(e => e.freshness === 'undated' || e.freshness === 'older_than_year') && a.claims.claims.some(c => c.time_sensitive)) ch('R4_outdated_support', 'support comes from undated/old pages while claims are time-sensitive', 'inconclusive');
    if (p.dimensions.fraud_indicators.status === 'indicators_found') ch('R3_genuine_text_malicious_link', 'fraud indicators exist: a genuine announcement can still carry a malicious link', 'highly_suspicious');
    if (a.contradictions && a.contradictions.unresolved) ch('R9_unresolved_contradiction', `${a.contradictions.unresolved} contradiction(s) remain unresolved`, 'inconclusive');
    const lin = a.lineage; if (lin && lin.independent_count < 1) ch('R2b_no_lineage', 'no independent lineage', 'inconclusive');
    if (['unverified_domain', 'impersonation_suspected'].includes(p.dimensions.source_authenticity.status)) ch('R3b_link_not_official', 'a linked domain is not an official domain of the claimed organisation', 'inconclusive');
  }
  if (p.outcome === 'contradicted_by_reliable_evidence') {
    const con = ev.filter(e => e.relation === 'contradicts'); if (!con.length) ch('R6_absence_not_falsity', 'contradiction rests on no retrieved contradicting source: absence of results is not falsity', 'inconclusive');
    else if (con.every(e => e.authority_rank < 3)) ch('R4_weak_authority', 'contradicting sources are low-authority', 'inconclusive'); else if (con.every(e => e.freshness === 'older_than_year' || e.freshness === 'undated')) ch('R4_outdated', 'contradicting sources are old or undated and may be superseded', 'inconclusive');
    const sup = ev.filter(e => e.relation === 'supports' && e.authority_rank >= 4 && e.freshness !== 'older_than_year'); if (sup.length && con.every(e => e.authority_rank < 4)) ch('R4_newer_authoritative_support', 'a higher-authority current source supports the claim', 'inconclusive');
  }
  if (p.outcome === 'confirmed_malicious') { const dl = (a.deeplinks || []).filter(d => d.status === 'done'); const listed = dl.some(d => d.factors.some(f => f.id === 'verified_listing')); const classes = Math.max(0, ...dl.map(d => d.independent_classes || 0)); if (!listed && classes < 2) ch('R5_insufficient_observed_classes', 'confirmation requires a verified listing or >=2 independent observed evidence classes', 'highly_suspicious'); }
  if (p.outcome === 'highly_suspicious') { const strong = p.dimensions.fraud_indicators.indicators.filter(i => i.basis === 'directly_observed').length; const inferred = p.dimensions.fraud_indicators.indicators.length; if (!inferred) ch('R5b_no_indicators', 'no concrete indicator is attached to the suspicion', 'inconclusive'); }
  if (p.outcome === 'misleading_or_manipulated') { const c = (a.research ? a.research.comparisons : []).filter(x => x.copied_from_source && x.high_significance); if (!c.length && p.dimensions.payment_legitimacy.status !== 'differs_from_official_accounts') ch('R5c_no_comparison', 'manipulation claim has no supporting comparison', 'inconclusive'); const s = c.map(x => byId[x.evidence_id]).filter(Boolean); if (s.length && s.every(e => e.authority_rank < 3)) ch('R4c_source_not_authoritative', 'the "original" is not an authoritative source, so differences cannot establish alteration', 'highly_suspicious'); }
  const cov = a.coverage; if (cov && cov.level === 'low' && ['verified_against_authoritative_sources', 'contradicted_by_reliable_evidence', 'confirmed_malicious'].includes(out.final_outcome)) ch('R7_low_coverage', 'coverage is low: strong conclusions are not permitted', out.final_outcome === 'confirmed_malicious' ? 'highly_suspicious' : 'inconclusive');
  if (a.research && a.research.provider_states.every(s => ['unavailable', 'not_configured', 'error'].includes(s.state)) && out.final_outcome === 'verified_against_authoritative_sources') ch('R8_provider_outage', 'research providers were unavailable: verification cannot be claimed', 'inconclusive');
  out.independent = true; out.note = 'reviewer re-checks evidence records; it may reject the proposal and its agreement is not evidence'; return out;
}
// strength ordering for "downgrade": lower rank = more conservative
const ORDER = ['unable_to_investigate', 'inconclusive', 'highly_suspicious', 'misleading_or_manipulated', 'contradicted_by_reliable_evidence', 'verified_against_authoritative_sources', 'confirmed_malicious'];
const rank = o => ORDER.indexOf(o);
module.exports = { review, ORDER };
