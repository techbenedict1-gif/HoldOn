const test = require('node:test'), assert = require('node:assert'), fs = require('fs');
const D = require('../../overlay/src/lib/detect'), V2 = require('../../overlay/src/lib/detect2');
test('assessV2 never changes the V1 alarm decision (dev set)', () => {
  const rows = fs.readFileSync(__dirname + '/../../data/dev.jsonl', 'utf8').split('\n').filter(Boolean).map(JSON.parse).slice(0, 80);
  for (const r of rows) { const a = D.assess(r.x); assert.strictEqual(V2.assessV2(r.x).alarm, !!(a.alarm || a.state === 'scam' || a.state === 'warn')); }
});
test('outcomes are one of the four defined labels and carry the indicator disclaimer', () => {
  const o = V2.assessV2('Dear customer, your account is blocked. Send your OTP and BVN now to reactivate.');
  assert.ok(Object.keys(V2.OUTCOMES).includes(o.outcome)); assert.match(o.evidence.note, /never evidence/);
  assert.strictEqual(V2.assessV2('See you at lunch tomorrow, bringing the notes.').alarm, false);
});
