// Licence-gated evaluation of V1 and the SHADOW vetoes on any store source with usable labels.
// Usage: node --no-warnings tools/data/eval_store.js <source>[,<source>...] [--nc] [--unknown] [--list]
// Nothing here trains or tunes anything. NC sources are locked out entirely (store.js enforces it; --nc now errors).
const path = require('path'), fs = require('fs'); const root = path.join(__dirname, '../..');
const { select } = require('./store'); const detect = require(path.join(root, 'overlay/src/lib/detect')), O = require(path.join(root, 'overlay/src/lib/orchestrator'));
const argv = process.argv.slice(2); const flags = new Set(argv.filter(a => a.startsWith('--'))); const sources = (argv.find(a => !a.startsWith('--')) || '').split(',').filter(Boolean);
if (!sources.length) { console.error('usage: eval_store.js <source>[,..] [--nc] [--unknown] [--list]'); process.exit(2); }
const al = v => v.alarm || v.state === 'scam' || v.state === 'warn';
// positive/negative by source. 'null' = excluded (spam is not fraud; unlabeled).
const polarity = {
  smishguard_adversarial: r => r.source_label.startsWith('smish') ? 1 : 0,
  phishfuzzer_seed: r => r.source_label.startsWith('Phishing|') ? 1 : r.source_label.startsWith('Valid|') ? 0 : null,
  phishing_pot: () => 1, ncsu_sms_gateways: () => 1, exais_funaab: r => /SPAM/.test(r.source_label) ? 1 : 0,
};
const lenb = n => n < 160 ? '<160' : n < 600 ? '160-599' : n < 1500 ? '600-1499' : '>=1500';
const modes = {
  'V1': t => al(detect.assess(t)),
  'V1+formal veto': t => O.assessUnified(t, { enforceFormal: true }).alarm,
  'V1+open ctx veto': t => { O.setContextModel('open'); return O.assessUnified(t, { enforce: true }).alarm; },
};
const out = { generated: new Date().toISOString(), flags: [...flags], note: 'evaluation only; no training or tuning on this data; labels are source-original and not verified by HoldOn', sources: {} };
for (const s of sources) {
  const rows = select('eval', { sources: [s], allowNC: flags.has('--nc'), allowUnknown: flags.has('--unknown') }).filter(r => polarity[s] ? polarity[s](r) !== null : false);
  if (!rows.length) { out.sources[s] = { n: 0, note: 'no rows (source absent, or filtered by licence/leakage)' }; continue; }
  const res = { n: rows.length, licence_class: rows[0].licence_class, modes: {} };
  for (const [mn, f] of Object.entries(modes)) {
    const t0 = Date.now(); const c = { pos: [0, 0], neg: [0, 0], byLen: {}, miss: [], fp: [] };
    for (const r of rows) {
      const y = polarity[s](r), h = !!f(r.content); const k = c[y ? 'pos' : 'neg']; k[1]++; if (h) k[0]++;
      const b = (c.byLen[lenb(r.content.length)] ||= { pos: [0, 0], neg: [0, 0] })[y ? 'pos' : 'neg']; b[1]++; if (h) b[0]++;
      if (rows.length <= 60) { if (y && !h) c.miss.push(r.source_label + ' :: ' + r.content.slice(0, 110)); if (!y && h) c.fp.push(r.source_label + ' :: ' + r.content.slice(0, 110)); }
    }
    const rate = a => a[1] ? +(a[0] / a[1]).toFixed(3) : null;
    res.modes[mn] = { recall_on_positives: rate(c.pos), positives: c.pos[1], false_alarm_rate_on_negatives: rate(c.neg), negatives: c.neg[1], precision: (c.pos[0] + c.neg[0]) ? +(c.pos[0] / (c.pos[0] + c.neg[0])).toFixed(3) : null, by_length: Object.fromEntries(Object.entries(c.byLen).map(([k, v]) => [k, { recall: rate(v.pos), n_pos: v.pos[1], false_alarm: rate(v.neg), n_neg: v.neg[1] }])), ms_per_msg: +((Date.now() - t0) / rows.length).toFixed(2), ...(c.miss.length || c.fp.length ? { missed: c.miss, false_alarms: c.fp } : {}) };
  }
  out.sources[s] = res;
}
O.setContextModel('legacy', 0.3);
const f = path.join(root, 'models/store_eval_' + sources.join('+') + '.json'); fs.writeFileSync(f, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
