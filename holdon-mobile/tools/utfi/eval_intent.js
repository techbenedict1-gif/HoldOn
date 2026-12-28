// Measures the SHADOW intent engine against labelled sets. Nothing is trained or tuned here. Reports, per set, V1 alarm rate and what the
// intent module WOULD change (raise a silent message / veto an alarmed protective message). Test split only (hash group >= 60) where the set is large.
const path = require('path'), fs = require('fs'); const root = path.join(__dirname, '../..');
const { select } = require('../data/store'); const { grp } = require('../lib/split');
const O = require(path.join(root, 'overlay/src/lib/orchestrator'));
const SETS = [
  // [name, source filter, polarity fn, extra select opts, cap, note]
  ['NCSU real smishing (scam)', ['ncsu_sms_gateways'], () => 1, {}, 2500, 'real, automated labels; test split'],
  ['smishguard smish (scam)', ['smishguard_adversarial'], r => r.source_label.startsWith('smish') ? 1 : null, {}, 99, 'authored by third party, n=20'],
  ['smishguard genuine (legit)', ['smishguard_adversarial'], r => r.source_label.startsWith('genuine') ? 0 : null, {}, 99, 'authored by third party, n=20, includes a fraud-warning message'],
  ['ExAIS HAM (legit, unknown licence)', ['exais_funaab'], r => r.source_label === 'HAM' ? 0 : null, { allowUnknown: true }, 2500, 'real Nigerian SMS; test split'],
  ['ExAIS SPAM (spam, not fraud)', ['exais_funaab'], r => r.source_label === 'SPAM' ? 1 : null, { allowUnknown: true }, 2500, 'spam is NOT confirmed fraud: recall proxy only'],
  ['NaijaSenti tweets (ordinary text)', ['naijasenti'], () => 0, {}, 3000, 'ordinary tweets, 4 languages; test split'],
  ['authored scams (HoldOn-authored)', ['authored_dev', 'authored_sealed', 'authored_ng', 'authored_en_pcm', 'authored_round2'], r => r.risk_label === 'synthetic_scam' ? 1 : null, {}, 3000, 'synthetic, same author as detector rules: NOT independent'],
  ['authored legit (HoldOn-authored)', ['authored_dev', 'authored_sealed', 'authored_ng', 'authored_en_pcm', 'authored_round2', 'authored_round3'], r => r.risk_label === 'synthetic_legitimate' ? 0 : null, {}, 3000, 'synthetic: NOT independent'],
];
const al = v => v.alarm; const out = { generated: new Date().toISOString(), note: 'indicative; labels are source-original; the intent module was written from the directive examples, not tuned on these sets', sets: {} };
for (const [name, src, pol, opts, cap, note] of SETS) {
  let rows = select('eval', { sources: src, ...opts }).filter(r => pol(r) !== null);
  if (rows.length > 120) rows = rows.filter(r => grp(r.content) >= 60);
  rows = rows.slice(0, cap); const y = pol(rows[0] || { source_label: '', risk_label: '' });
  let n = 0, v1 = 0, raise = 0, down = 0, after = 0; const ex = { raise: [], down: [] }; const t0 = Date.now();
  for (const r of rows) {
    const a = O.assessUnified(r.content); n++; const A = al(a), R = a.shadow.intentWouldRaise, D = a.shadow.intentWouldDowngrade;
    if (A) v1++; if (R) { raise++; if (ex.raise.length < 4) ex.raise.push(r.content.slice(0, 110)); } if (D) { down++; if (ex.down.length < 4) ex.down.push(r.content.slice(0, 110)); }
    if (((A || R) && !D)) after++;
  }
  const f = x => +(x / n).toFixed(3);
  out.sets[name] = { n, polarity: y ? 'scam/spam' : 'legit', note, alarm_V1: f(v1), alarm_with_intent: f(after), would_raise: raise, would_veto: down, ms_per_msg: +((Date.now() - t0) / n).toFixed(2), examples_raised: ex.raise, examples_vetoed: ex.down };
}
fs.writeFileSync(path.join(root, 'models/utfi_intent_eval.json'), JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(out.sets)) console.log(k.padEnd(38), 'n=' + v.n, 'V1', v.alarm_V1, '-> +intent', v.alarm_with_intent, '| raise', v.would_raise, 'veto', v.would_veto, '|', v.ms_per_msg + 'ms');
