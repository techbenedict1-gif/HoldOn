/* Expo / browser readiness of the language engine: no Node-only APIs in runtime modules, and the engine runs with the global Buffer removed. */
const test = require('node:test'), assert = require('node:assert/strict'), { spawnSync } = require('child_process'), path = require('path'), fs = require('fs');
const LANG = path.join(__dirname, '../../overlay/src/lib/lang'), SERVER_ONLY = new Set(['lexicon_full.js']);
test('mobile: runtime modules use no fs / path / Buffer / node: imports', () => {
  for (const f of fs.readdirSync(LANG).filter(f => f.endsWith('.js') && !SERVER_ONLY.has(f))) { const s = fs.readFileSync(path.join(LANG, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    if (f === 'data.js') { assert.ok(!/require\(['"](?:fs|path)['"]\)|node:/.test(s), f); continue; }
    assert.ok(!/require\(['"](?:fs|path|os|child_process|node:[a-z]+)['"]\)/.test(s), f + ' imports a Node-only module'); assert.ok(!/\bBuffer\b/.test(s), f + ' uses Buffer'); assert.ok(!/__dirname/.test(s), f + ' uses __dirname'); }
});
test('mobile: every dynamic require is a static string (Metro requirement)', () => { for (const f of fs.readdirSync(LANG).filter(f => f.endsWith('.js') && !SERVER_ONLY.has(f))) { const s = fs.readFileSync(path.join(LANG, f), 'utf8'); for (const m of s.matchAll(/require\(([^)]*)\)/g)) assert.ok(/^\s*['"][^'"]+['"]\s*$/.test(m[1]), f + ': non-static require(' + m[1] + ')'); } });
test('mobile: engine runs with global Buffer removed', () => {
  const code = `const B = global.Buffer; Object.defineProperty(global, 'Buffer', { value: undefined, configurable: true, writable: true }); global.atob = s => B.from(s, 'base64').toString('binary');
    const H = require('${LANG.replace(/\\/g, '/')}'); const r = H.analyzeMessage('Never share your OTP. Kindly send your OTP to verify your acc0unt now.'); console.log(JSON.stringify({ acts: Object.keys(r.acts), vec: H.semantic.nearest('money', 2).length }));`;
  const r = spawnSync(process.execPath, ['--no-warnings', '-e', code], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); const o = JSON.parse(r.stdout.trim().split('\n').pop()); assert.ok(o.acts.includes('REQUEST_SECRET')); assert.equal(o.vec, 2);
});
