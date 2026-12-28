'use strict';
const test = require('node:test'); const assert = require('node:assert');
const path = require('path'); const fs = require('fs');
const { DatabaseSync } = require('node:sqlite'); const os = require('os');
const { select, allowedClasses } = require('../../tools/data/store');
const tmp = path.join(os.tmpdir(), 'gate_' + process.pid + '.sqlite');
test.before(() => {
  const d = new DatabaseSync(tmp);
  d.exec('CREATE TABLE records(id TEXT,content TEXT,language TEXT,source TEXT,source_label TEXT,source_split TEXT,risk_label TEXT,record_type TEXT,licence_class TEXT,leakage_flag INT)');
  const ins = d.prepare('INSERT INTO records VALUES(?,?,?,?,?,?,?,?,?,?)');
  ins.run('1', 'open text', 'en', 'a', 'x', 'u', 'suspicious', 'sms', 'open', 0);
  ins.run('2', 'nc text', 'en', 'b', 'x', 'u', 'suspicious', 'email', 'nc_restricted', 0);
  ins.run('3', 'unknown text', 'en', 'c', 'x', 'u', 'suspicious', 'sms', 'unknown_licence', 0);
  ins.run('4', 'leaky open', 'en', 'a', 'x', 'u', 'suspicious', 'sms', 'open', 1); d.close();
});
test.after(() => fs.rmSync(tmp, { force: true }));
test('train sees only open, never NC or unknown, even if asked', () => {
  assert.deepStrictEqual(select('train', { db: tmp }).map(r => r.id), ['1']);
  assert.throws(() => select('train', { db: tmp, allowNC: true }));
  assert.throws(() => select('train', { db: tmp, allowUnknown: true }));
});
test('eval needs explicit opt-in for unknown licence', () => {
  assert.deepStrictEqual(select('eval', { db: tmp, allowUnknown: true }).map(r => r.id).sort(), ['1', '3']);
});
test('NC data is refused for eval and train, even with the old env var', () => {
  process.env.HOLDON_ALLOW_NC = '1';
  assert.throws(() => select('eval', { db: tmp, allowNC: true }), /locked out/);
  assert.throws(() => select('train', { db: tmp, allowNC: true }));
  delete process.env.HOLDON_ALLOW_NC;
  assert.ok(!select('eval', { db: tmp, allowUnknown: true }).some(r => r.id === '2'));
});
test('leaky rows excluded unless asked; bad purpose throws', () => {
  assert.ok(!select('train', { db: tmp }).some(r => r.id === '4'));
  assert.ok(select('train', { db: tmp, includeLeaky: true }).some(r => r.id === '4'));
  assert.throws(() => allowedClasses('deploy'));
});
