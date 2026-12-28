'use strict';
/* Evaluation set manifest. Every set declares its EVIDENCE CLASS so synthetic/authored data can never be counted as real-world performance:
   real_automated  = real messages, labels from an automated pipeline (noisy: includes spam/promos), positives only
   real_source     = real messages, labels from the source dataset's own annotators (not re-verified by HoldOn)
   assumed_neg     = real ordinary text assumed non-fraud (false-alarm probe only; labels NOT verified)
   authored_adv    = hand-written adversarial cases from a third party (MIT), never counted as real-world evidence
   synthetic       = written by HoldOn developers; may overlap with training; never headline evidence
   Sets marked unknown:true have no stated licence: used LOCALLY for evaluation only, never redistributed or trained on. Licence gating is enforced by tools/data/store.js (NC locked out). Split: hash-group >=60 = held-out TEST partition (never trained on); 'all' is used only for sets that were never trained on. */
const { grp } = require('../lib/split');
const SETS = [
  { id: 'exais_funaab_test', unknown: true, source: 'exais_funaab', evidence: 'real_source', partition: 'test', y: r => /SPAM/.test(r.source_label) ? 1 : 0, note: 'Volunteer-labelled SPAM/HAM. SPAM includes promos, so a "miss" may be a non-fraud promo (spam is not fraud). The only real set with both classes.' },
  { id: 'ncsu_smishing_test', source: 'ncsu_sms_gateways', evidence: 'real_automated', partition: 'test', y: () => 1, note: 'Positives only (automated VirusTotal/APWG-flagged; unverified). Gives recall only. Language undetermined.' },
  { id: 'psyscam_reports_test', unknown: true, source: 'psyscam_d2', evidence: 'real_source', partition: 'test', y: () => 1, note: 'Victim-reported scam narratives (long). Positives only.' },
  { id: 'naijasenti_ordinary_test', source: 'naijasenti', evidence: 'assumed_neg', partition: 'test', y: () => 0, note: 'Ordinary tweets in ha/ig/yo/pcm assumed non-fraud (unverified). False-alarm probe by language only.' },
  { id: 'smishguard_adversarial', source: 'smishguard_adversarial', evidence: 'authored_adv', partition: 'all', y: r => /^smish/.test(r.source_label) ? 1 : 0, note: '40 hand-authored Zimbabwe mobile-money SMS (MIT). NOT real-world evidence.' },
  { id: 'authored_synthetic', sources: ['authored_ng', 'authored_en_pcm', 'authored_sealed', 'authored_dev', 'authored_round2', 'authored_round3'], evidence: 'synthetic', partition: 'all', y: r => /scam|synthetic_scam|smish|fraud|phish/i.test(r.risk_label + ' ' + r.source_label) ? 1 : 0, note: 'Developer-authored; may overlap training. Regression canary only.', optional: true },
];
const catOf = r => r.record_type && r.record_type !== 'None' ? r.record_type : 'unspecified';
const lenBucket = n => n < 80 ? 'xs(<80)' : n < 160 ? 's(80-159)' : n < 600 ? 'm(160-599)' : n < 1500 ? 'l(600-1499)' : 'xl(>=1500)';
function load(set, selectFn, { limit } = {}) {
  const sources = set.sources || [set.source]; let rows = selectFn('eval', { sources, allowUnknown: !!set.unknown });
  if (set.partition === 'test') rows = rows.filter(r => grp(r.content) >= 60);
  rows = rows.map(r => ({ id: r.id, text: r.content, y: set.y(r), lang: r.language || 'und', len: lenBucket(r.content.length), cat: catOf(r), source: r.source, label: r.source_label }));
  if (limit && rows.length > limit) { const step = rows.length / limit; rows = Array.from({ length: limit }, (_, i) => rows[Math.floor(i * step)]); }
  return rows;
}
module.exports = { SETS, load, lenBucket };
