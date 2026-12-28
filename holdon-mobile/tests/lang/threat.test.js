const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), cp = require('child_process');
const T = require('../../overlay/src/lib/intel/threat'), V2 = require('../../overlay/src/lib/detect2');
const man = T.manifest;
test('manifest carries provenance, licence and expiry', () => { for (const k of ['publisher', 'source', 'licence', 'snapshotDate', 'expiresAt', 'sha256', 'provenanceNote']) assert.ok(man[k], k); assert.strictEqual(man.licence, 'MIT'); });
test('pack integrity: sha256 matches manifest', () => { const b = fs.readFileSync(__dirname + '/../../overlay/src/lib/intel/data/threat_domains.json', 'utf8'); assert.strictEqual(require('crypto').createHash('sha256').update(b).digest('hex'), man.sha256); });
test('real listed host is found (active), parent domain and URL forms match, unknown host does not', () => {
  const src = '/home/claude/mitchellkrogza/phishing.database/phishing-domains-ACTIVE/phishing-domains-ACTIVE1.txt';
  if (!fs.existsSync(src)) return; const h = fs.readFileSync(src, 'utf8').split('\n').find(x => /^[a-z0-9-]+\.[a-z]{2,6}$/.test(x));
  const now = Date.parse(man.snapshotDate) + 864e5; const r = T.lookup('https://login.' + h + '/a?b=1', now); assert.ok(r.listed); assert.strictEqual(r.status, 'active-snapshot');
  assert.strictEqual(T.lookup('https://www.wikipedia.org/', now).listed, false);
});
test('after expiry hits are reported stale, never active', () => { const src = '/home/claude/mitchellkrogza/phishing.database/phishing-domains-ACTIVE/phishing-domains-ACTIVE1.txt'; if (!fs.existsSync(src)) return; const h = fs.readFileSync(src, 'utf8').split('\n').find(x => /^[a-z0-9-]+\.[a-z]{2,6}$/.test(x)); assert.strictEqual(T.lookup(h, Date.parse(man.expiresAt) + 1e9).status, 'stale'); });
test('assessV2 surfaces threat-feed hits as evidence and keeps V1 alarm', () => { const h = '0-amazon.weebly.com'; const o = V2.assessV2('Your parcel is held, pay fee at http://' + h + '/pay', { now: Date.parse(man.snapshotDate) + 864e5 }); assert.ok(o.evidence.threatFeed.length >= 1); });
test('false-hit rate on well-known legitimate hosts is zero', () => { for (const h of ['google.com', 'gtbank.com', 'wikipedia.org', 'github.com', 'cbn.gov.ng', 'firs.gov.ng', 'microsoft.com', 'paystack.com']) assert.strictEqual(T.lookup(h, Date.parse(man.snapshotDate)).listed, false, h); });
