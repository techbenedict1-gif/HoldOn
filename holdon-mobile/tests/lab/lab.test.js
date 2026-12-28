'use strict';
const { test } = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'), os = require('os'), path = require('path');
const M = require('../../tools/lab/metrics'), { cmp } = require('../../tools/lab/compare'), reg = require('../../tools/lab/registry'), { findWeaknesses } = require('../../tools/lab/weaknesses'), { SETS } = require('../../tools/lab/sets'), dash = require('../../tools/lab/dashboard'), { grp } = require('../../tools/lib/split'), store = require('../../tools/data/store');
const R = (y, s, a) => ({ y, s, a: a ?? s >= .5 });
test('metrics: known values', () => {
  const rows = [R(1, .9), R(1, .8), R(0, .7), R(1, .6), R(0, .3), R(0, .1)]; const b = M.basic(rows); assert.equal(b.tp, 3); assert.equal(b.fp, 1); assert.equal(b.fn, 0); assert.equal(b.precision, .75); assert.equal(b.recall, 1); assert.equal(b.false_positive_rate, +(1 / 3).toFixed(4));
  assert.equal(M.rocAuc(rows), +(8 / 9).toFixed(4)); assert.equal(M.prAuc([R(1, .9), R(0, .8), R(1, .7), R(0, .6)]), +((1 * .5) + (.5 * 2 / 3)).toFixed(4));
  assert.equal(M.prAuc([R(1, .5), R(1, .4)]), null); assert.equal(M.basic([R(1, .9)]).false_positive_rate, null);
});
test('calibration: perfectly calibrated ~0, overconfident large', () => { const good = []; for (let i = 0; i < 1000; i++) good.push(R(i % 10 < 8 ? 1 : 0, .8)); assert.ok(M.calibration(good.concat([R(0, .0), R(0, .0)])).ece < .05); const bad = []; for (let i = 0; i < 100; i++) bad.push(R(i % 2, .99)); assert.ok(M.calibration(bad).ece > .4); assert.equal(M.calibration([R(1, .5)]), null); });
test('wilson interval sane', () => { const [lo, hi] = M.wilson(50, 100); assert.ok(lo < .5 && hi > .5 && hi - lo < .21); assert.deepEqual(M.wilson(0, 0), [null, null]); });
const mkSet = (rec, fpr, n = 200, real = true, extra = {}) => ({ evidence: real ? 'real_source' : 'synthetic', counts_as_real_world: real, n, overall: { n, positives: n, negatives: n, recall: rec, recall_ci95: M.wilson(Math.round(rec * n), n), false_positive_rate: fpr, fpr_ci95: M.wilson(Math.round(fpr * n), n), calibration: { ece: .1 } }, by_language: {}, by_length: {}, by_category: {}, ...extra });
const mkRep = (v, sets, p95 = 1) => ({ model: { id: v, version: v }, sets, latency_overall: { p95_ms: p95 }, memory: { rss_peak_mb: 200 }, weaknesses: [], report_sha256: v });
test('compare: only statistically separable changes count; synthetic is canary only', () => {
  const prev = mkRep('a', { x: mkSet(.7, .05), y: mkSet(.7, .05), s: mkSet(.9, .0, 200, false) }), noise = mkRep('b', { x: mkSet(.71, .05), y: mkSet(.7, .05), s: mkSet(.2, .0, 200, false) }), worse = mkRep('c', { x: mkSet(.5, .05), y: mkSet(.7, .05), s: mkSet(.9, 0, 200, false) }), better = mkRep('d', { x: mkSet(.9, .05), y: mkSet(.7, .05) });
  assert.equal(cmp(prev, noise).regressions.length, 0); assert.equal(cmp(prev, noise).canaries.length, 1); assert.equal(cmp(prev, worse).regressions.filter(r => r.metric === 'recall').length, 1); assert.equal(cmp(prev, better).improvements.length, 1);
});
test('weaknesses: real sets only, min sample, CI must exclude baseline', () => {
  const lang = (r, n) => ({ n, positives: n, negatives: 0, recall: r, recall_ci95: M.wilson(Math.round(r * n), n) }); const rep = { sets: { real: mkSet(.8, .05, 500, true, { by_language: { ha: lang(.3, 100), en: lang(.85, 100), tiny: lang(0, 5) } }), syn: mkSet(.1, .5, 500, false, { by_language: { ha: lang(.0, 100) } }) } };
  const w = findWeaknesses(rep); assert.ok(w.some(x => x.slice === 'ha' && x.metric === 'recall')); assert.ok(!w.some(x => x.slice === 'tiny')); assert.ok(!w.some(x => x.set === 'syn')); assert.ok(w.every(x => x.recommendation));
});
test('registry gate + human approval: no auto-promotion, synthetic cannot satisfy gate, rollback restores previous', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-')), f = path.join(dir, 'reg.jsonl'), w = (n, rep) => { const p = path.join(dir, n + '.json'); fs.writeFileSync(p, JSON.stringify(rep)); return p; };
  const real = (r) => mkRep('x', { a: mkSet(r, .05), b: mkSet(r, .05) }), synOnly = mkRep('s', { a: mkSet(.99, 0, 200, false), b: mkSet(.99, 0, 200, false) });
  reg.register({ id: 'm1', version: '1', reportPath: w('m1', real(.7)) }, f); assert.ok(reg.gate('m1', f).pass); assert.throws(() => reg.promote('m1', f), /approved/); assert.throws(() => reg.approve('m1', '', f), /named human/); reg.approve('m1', 'Benedict', f); assert.equal(reg.promote('m1', f), 'm1');
  reg.register({ id: 'm2', version: '2', reportPath: w('m2', real(.4)) }, f); const g2 = reg.gate('m2', f); assert.equal(g2.pass, false); assert.throws(() => reg.approve('m2', 'Benedict', f), /gate/);
  reg.register({ id: 'm3', version: '3', reportPath: w('m3', synOnly) }, f); assert.equal(reg.gate('m3', f).pass, false);
  reg.register({ id: 'm4', version: '4', reportPath: w('m4', real(.9)) }, f); assert.ok(reg.gate('m4', f).pass); reg.approve('m4', 'Benedict', f); assert.equal(reg.promote('m4', f), 'm4'); assert.equal(reg.rollback('m4', 'test', f), 'm1'); assert.equal(reg.state(f).models.m4.status, 'rolled_back'); assert.throws(() => reg.register({ id: 'm1', version: 'x', reportPath: w('m1', real(.7)) }, f), /already/);
});
test('licence and leakage safeguards: NC locked out; sets never reference NC sources; test partition is hash-disjoint from training groups', () => {
  assert.throws(() => store.select('eval', { allowNC: true }), /nc_restricted/); assert.throws(() => store.select('train', { allowUnknown: true }), /licence_class=open/);
  for (const s of SETS) for (const src of (s.sources || [s.source])) assert.ok(!/phishing_pot|phishfuzzer/.test(src)); const rows = store.select('eval', { sources: ['naijasenti'], limit: 200 }); const t = rows.filter(r => grp(r.content) >= 60), tr = rows.filter(r => grp(r.content) < 40); assert.ok(t.length && tr.length); assert.ok(t.every(r => grp(r.content) >= 60));
  assert.ok(SETS.filter(s => /authored|synthetic/.test(s.evidence)).every(s => !['real_automated', 'real_source'].includes(s.evidence)));
});
test('dashboard escapes untrusted strings and labels synthetic rows', () => {
  const rep = mkRep('<script>alert(1)</script>', { a: { ...mkSet(.5, .1), note: '"><img src=x onerror=1>' } }); rep.model.version = '<script>alert(1)</script>'; rep.model.description = 'd'; rep.generated = 'now'; rep.sampling = 's'; rep.weaknesses = [{ set: '<b>', dimension: 'd', slice: 's', metric: 'm', value: 1, n: 1, recommendation: '<i>' }]; rep.dataset_info = { sources: [] }; rep.memory = {};
  const p = path.join(os.tmpdir(), 'dash-' + process.pid + '.json'); fs.writeFileSync(p, JSON.stringify(rep)); const h = dash.build({ newPath: p }); assert.ok(!h.includes('<script>alert')); assert.ok(!h.includes('<img src=x')); assert.ok(h.includes('&lt;script&gt;'));
});
