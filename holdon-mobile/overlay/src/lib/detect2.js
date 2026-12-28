'use strict';
/* HoldOn V2 entry point: runs the unchanged V1 detector and attaches the language/pattern intelligence as EVIDENCE.
   The alarm decision is V1's, by design: on the sealed blind set the pattern layer would have rescued 5 V1 misses at the cost of 4 new false alarms
   (precision 0.895 vs 1.0 on the data it was tuned on), so it failed the promotion gate (docs/CHECKPOINT.md). Outcomes are indicator-level, never proof. */
const D = require('./detect'), H = require('./lang'), TI = require('./intel/threat');
const OUTCOMES = { likely_harmful: 'Likely harmful - do not act on it; verify through an official channel', suspicious: 'Suspicious - further verification needed', inconclusive: 'Inconclusive - not enough evidence either way', likely_legitimate: 'Likely legitimate - no fraud indicators found' };
function assessV2(text, opts = {}) {
  const v1 = D.assess(text); const alarm = !!(v1.alarm || v1.state === 'scam' || v1.state === 'warn');
  let intel = null; try { intel = H.analyzeMessage(text, opts); } catch (e) { intel = null; }
  const pm = intel && intel.patterns ? intel.patterns : { matches: [], legitSignals: [], top: null };
  const strong = pm.matches.filter(m => m.score >= 0.6), any = pm.matches.filter(m => m.score >= 0.4);
  let feed = []; try { feed = TI.scanText(text, opts.now); } catch (e) { feed = []; }
  let outcome;
  if (alarm && (v1.state === 'scam' || strong.length || feed.some(f => f.status === 'active-snapshot'))) outcome = 'likely_harmful'; else if (alarm) outcome = 'suspicious';
  else if (any.length || feed.length) outcome = 'inconclusive'; else if (pm.legitSignals && pm.legitSignals.length) outcome = 'likely_legitimate'; else outcome = (v1.prob != null && v1.prob > 0.2) ? 'inconclusive' : 'likely_legitimate';
  return { alarm, outcome, outcomeText: OUTCOMES[outcome], v1, evidence: { patterns: any.map(m => ({ id: m.id, family: m.family, score: m.score, status: m.status, mechanism: m.mechanism, evidence: m.evidence })), legitSignals: pm.legitSignals || [], threatFeed: feed, note: 'Indicators only; none of this is proof of a crime. Names, language and location are never evidence.' } };
}
module.exports = { assessV2, OUTCOMES };
