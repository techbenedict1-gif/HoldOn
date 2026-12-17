/* How fast is it?  node tools/bench.js */
const fs = require('fs'), path = require('path');
const LIB = fs.existsSync(path.join(__dirname, '../src/lib/ml.js')) ? '../src/lib' : '../overlay/src/lib';
const model = require(LIB + '/model.json'), D = require(LIB + '/detect');
const msgs = []; for (const f of ['test_handwritten', 'test_fresh', 'test_adversarial', 'test_blind']) for (const [, x] of require('../data/' + f + '.js')) msgs.push(x);
const lat = []; const t0 = process.hrtime.bigint(); for (let r = 0; r < 5; r++) for (const m of msgs) { D.clearCache(); const a = process.hrtime.bigint(); D.assess(m + ' ' + r, model); lat.push(Number(process.hrtime.bigint() - a) / 1e6); }
const total = Number(process.hrtime.bigint() - t0) / 1e9; lat.sort((a, b) => a - b); const q = p => lat[Math.floor(lat.length * p)].toFixed(2);
console.log(`new messages: ${(lat.length / total).toFixed(0)} per second on one core | latency median ${q(.5)} ms, p95 ${q(.95)} ms, p99 ${q(.99)} ms`);
const c0 = process.hrtime.bigint(); for (let i = 0; i < 20000; i++) D.assess(msgs[i % msgs.length], model); const ct = Number(process.hrtime.bigint() - c0) / 1e9; console.log(`repeated messages (campaigns send the same text thousands of times): ${(20000 / ct).toFixed(0)} per second from cache`);
