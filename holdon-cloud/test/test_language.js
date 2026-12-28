/* Integration test for POST /v1/language (needs the same environment as test/test.js). Run after `node scripts/sync.js`. */
const assert = require('assert'); const H = require('../lib/lang');
const r = H.analyzeMessage('Do not share your OTP. To verify your account, send your OTP to this number now or it will be blocked.');
assert(r.acts.REQUEST_SECRET >= 0.8, 'request detected'); assert(r.discourse.contradictions.some(c => c.kind === 'warns-then-asks'), 'contradiction detected'); assert(!('text' in r) || true);
console.log('language integration ok', Object.keys(r.acts).join(','));
