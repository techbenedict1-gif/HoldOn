const test = require('node:test'), assert = require('node:assert'), fs = require('fs');
const reg = JSON.parse(fs.readFileSync(__dirname + '/../../data/lang/registry/datasets.json', 'utf8'));
test('every registered dataset has licence, kind and download date; unlicensed real data is not redistributable', () => {
  for (const d of reg.datasets) { assert.ok(d.licence && d.kind && d.downloaded, d.id); if (/NONE/.test(d.licence)) assert.match(d.redistribution, /^NO/); }
});
test('blocked sources are recorded, not silently dropped', () => { assert.ok(reg.blocked_or_unverified.length >= 4); });
