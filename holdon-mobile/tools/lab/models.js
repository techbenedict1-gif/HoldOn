'use strict';
/* Models under test, behind one contract: predict(text) -> { s: score in [0,1], a: alarm boolean }. Adding a candidate = adding an entry here (plus a registry record).
   `s` for V1 is the detector score/100 (NOT a calibrated probability; the calibration section measures exactly how far off it is). */
const path = require('path'), root = path.join(__dirname, '../..');
const lib = f => require(path.join(root, 'overlay/src/lib', f));
const MODELS = {
  v1: { version: 'v1-ensemble', desc: 'V1 detect.assess (rules+tactics+net+MLP+AETHER); alarm = alarm||scam||warn', load() { const d = lib('detect'); return t => { const v = d.assess(t); return { s: Math.min(1, v.score / 100), a: !!(v.alarm || v.state === 'scam' || v.state === 'warn') }; }; } },
  unified: { version: 'orchestrator-default', desc: 'assessUnified defaults (V1 owns the alarm; shadow modules not enforced)', load() { const O = lib('orchestrator'); return t => { const o = O.assessUnified(t, {}); const d = lib('detect').assess(t); return { s: Math.min(1, d.score / 100), a: !!o.alarm }; }; } },
  utfi: { version: 'utfi-0.1.0', desc: 'UTFI analyse (intent enforced); alarm = suspicious|likely_harmful; score = ordinal risk_score/100 (NOT a probability)', load() { const U = lib('utfi'); return t => { const r = U.analyse(t, { enforceIntent: true }); return { s: r.risk_score / 100, a: r.classification === 'likely_harmful' || r.classification === 'suspicious', c: r.classification }; }; } },
};
/* What-if candidates: existing SHADOW modules switched to enforce, to measure (not assume) whether enforcing them helps. */
const cand = (id, version, desc, opts, ctx) => { MODELS[id] = { version, desc, load() { const O = lib('orchestrator'), d = lib('detect'); return t => { if (ctx) O.setContextModel(ctx, ctx === 'open' ? undefined : 0.3); const o = O.assessUnified(t, opts); return { s: Math.min(1, d.assess(t).score / 100), a: !!o.alarm }; }; } }; };
cand('v1_ctx_veto', 'v1+open-context-veto', 'V1 with the open-context veto ENFORCED (candidate)', { enforce: true }, 'open');
cand('v1_formal', 'v1+formal-veto', 'V1 with the formal-text second opinion ENFORCED (candidate)', { enforceFormal: true });
cand('v1_all_vetoes', 'v1+ctx+formal+meta', 'V1 with context, formal and metacognition vetoes ENFORCED (candidate)', { enforce: true, enforceFormal: true, enforceMeta: true }, 'open');
cand('v1_intent', 'v1+intent', 'V1 with the UTFI intent layer enforced (raise + downgrade)', { enforceIntent: true });
module.exports = { MODELS };
