'use strict';
/* Context model: a hashed word/char n-gram logistic regression (int8 weights, ~175 KB) giving P(scam | wording) learned from authored scams plus REAL ordinary Nigerian SMS
   and real scam reports. It is a statistical model, not a rule list. Used by the orchestrator only as a VETO on V1 alarms (it can lower alarms, never raise them).
   Features must stay byte-identical to tools/context/feat.py (tested in tests/lang/context.test.js). No fs/Buffer: static require, mobile-safe. */
const MODELS = { legacy: require('./context_model.json'), open: require('./context_model_open.json') }; const D = require('../lang/data');
let MODEL = MODELS.legacy, W = null;
function use(name) { if (!MODELS[name]) throw new Error('unknown context model ' + name); MODEL = MODELS[name]; W = null; module.exports.threshold = MODEL.threshold; module.exports.meta = { name, version: MODEL.version, type: MODEL.type, trained_on: MODEL.trained_on, licence_status: MODEL.licence_status }; return name; }
const stripMarks = t => String(t).normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
function weights() { if (!W) { const u = D.b64(MODEL.w); W = new Int8Array(u.length); for (let i = 0; i < u.length; i++) W[i] = (u[i] << 24) >> 24; } return W; }
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ (s.charCodeAt(i) & 0xff), 0x01000193) >>> 0; } return h; }
function feats(text) {
  const ws = (MODEL.strip ? stripMarks(text) : String(text)).toLowerCase().match(/[a-z0-9]+/g) || [], f = new Map(); const add = k => { const i = fnv(k) % MODEL.nb; f.set(i, (f.get(i) || 0) + 1); };
  for (let i = 0; i < ws.length; i++) { const w = ws[i]; add('w:' + w); if (i) add('b:' + ws[i - 1] + ' ' + w); const p = ' ' + w + ' '; for (let n = 3; n <= 5; n++) for (let j = 0; j + n <= p.length; j++) add('c:' + p.slice(j, j + n)); }
  let nr = 0; const v = new Map(); for (const [i, c] of f) { const x = 1 + Math.log(c); v.set(i, x); nr += x * x; } nr = Math.sqrt(nr) || 1; for (const [i, x] of v) v.set(i, x / nr); return v;
}
/** P(scam) in [0,1] from wording alone. */
function score(text) { const w = weights(); let z = MODEL.bias; for (const [i, x] of feats(text)) z += w[i] * MODEL.scale * x; return 1 / (1 + Math.exp(-z)); }
module.exports = { score, feats, use, models: Object.keys(MODELS), threshold: MODEL.threshold, meta: { name: 'legacy', version: MODEL.version, type: MODEL.type, trained_on: MODEL.trained_on, licence_status: MODEL.licence_status } };
