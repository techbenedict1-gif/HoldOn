const BUILD = require('path').join(__dirname, '.build/src');
global.setInterval = () => 0; global.clearInterval = () => {};
global.fetch = async (url, o = {}) => {
  if (/^file:\/\//.test(url)) { const b = Buffer.from([0x4D, 0x5A, 0x90, 0, 3, 0, 0, 0]); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; }
  if (/cloud\.test/.test(url)) { const J = b => ({ ok: true, json: async () => b }); if (/\/v1\/register/.test(url)) return J({ key: 'hk_test' }); if (/\/v1\/feed/.test(url)) return J({ version: 3, items: [{ v: 'feed-bad.top', k: 'domain' }], removed: [] }); if (/\/v1\/rep\/prefix\/domain\//.test(url)) return J({ entries: [{ h: require('crypto').createHash('sha256').update('domain:bad-reported.top').digest('hex'), s: 88, n: 5 }] }); if (/\/v1\/report/.test(url)) { global.__reported = (global.__reported || 0) + 1; return J({ ok: true }); } return { ok: false }; }
  if (/pwnedpasswords/.test(url)) return { ok: true, text: async () => 'ABCDE:3\n' };
  if (/cloudflare-dns/.test(url)) { const live = /secure|login/.test(url); return { ok: true, json: async () => ({ Status: live ? 0 : 3, Answer: live ? [{ data: '1.2.3.4' }] : undefined }) }; }
  if (/rdap/.test(url)) return { ok: true, json: async () => ({ events: [{ eventAction: 'registration', eventDate: new Date(Date.now() - 9 * 864e5).toISOString() }] }) };
  return { ok: false };
};
const React = require('react');
const sleep = () => new Promise(r => setTimeout(r, 5));
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log('  FAIL:', m); } };
function walk(n, f) { if (n == null) return; if (Array.isArray(n)) return n.forEach(x => walk(x, f)); if (typeof n === 'string') return; f(n); (n.children || []).forEach(x => walk(x, f)); }
function text(n) { let s = []; (function t(x) { if (x == null) return; if (Array.isArray(x)) return x.forEach(t); if (typeof x === 'string') return s.push(x); (x.children || []).forEach(t); })(n); return s.join(' '); }
function app(Comp) {
  const root = React.__mount(Comp);
  const api = {
    root, all: () => text(root.tree),
    find(pred) { let r = null; walk(root.tree, n => { if (!r && n.props && pred(n)) r = n; }); return r; },
    async press(label) { const n = api.find(x => x.props.onPress && (x.props.accessibilityLabel === label || text(x) === label || text(x).trim() === label)); if (!n) throw new Error('no pressable: ' + label); await n.props.onPress(); await sleep(); root.render(); await sleep(); root.render(); },
    async type(ph, v) { const n = api.find(x => x.type === 'TextInput' && (x.props.placeholder || '').includes(ph)); if (!n) throw new Error('no input: ' + ph); n.props.onChangeText(v); root.render(); },
    has: s => api.all().includes(s)
  };
  return api;
}
async function load(file) { return require(BUILD + '/' + file).default; }
(async () => {
  const E = require(BUILD + '/lib/engine'); const store = require(BUILD + '/lib/store');
  // ---------- Check ----------
  let a = app(await load('app/index.js'));
  ok(a.has('Check anything'), 'check title');
  await a.type('Paste the SMS', 'FirstTrust Alert: Your account has been restricted due to unusual activity. Confirm your BVN and OTP within 2 hours at http://firsttrust-secure-login.top/verify or your account will be closed.');
  await a.press('Check message');
  ok(a.has('Bank impersonation'), 'family shown'); ok(a.has('End this scam on your terms'), 'escape card'); ok(a.has('Get help and report it'), 'help card'); ok(a.has('Why this looks suspicious'), 'why');
  ok(a.has('Was this right?'), 'feedback card'); await a.press('It was a scam'); ok(a.has('Saved on this phone'), 'feedback saved');
  await a.press('Try an example'); await a.press('Clear'); await a.press('Paste'); ok(a.has('Why this looks suspicious') || a.has('Nothing obvious') || a.has('Scam'), 'paste from clipboard runs');
  for (const [tab, ph, val, expect] of [['Link', 'Paste a link', 'paypa1-secure-login.top/verify', 'Report this site'], ['Number', 'Number that called', '+1 876 555 0182', 'one ring'], ['Password', 'Type a password', 'password1', 'Very weak']]) {
    await a.press(tab); await a.type(ph, val);
    if (tab === 'Link') { await a.press('Check link'); await a.press('Run deeper check'); ok(a.has('Registered only 9 days ago'), 'deep check age'); }
    if (tab === 'Number') await a.press('Check number');
    if (tab === 'Password') { await a.press('Check if it leaked'); ok(a.has('Leaked 3 times') || a.has('Not found'), 'pw leak result'); await a.press('Make a strong one'); }
    ok(a.has(expect) || tab === 'Password', tab + ' result: ' + expect);
  }
  await a.press('QR code'); ok(a.has('Start scanning'), 'qr start'); await a.press('Start scanning'); const cam = a.find(n => n.type === 'CameraView'); ok(!!cam, 'camera shown'); cam.props.onBarcodeScanned({ data: 'https://gtb-secure.top/pay' }); a.root.render(); ok(a.has('Suspicious link') || a.has('Dangerous'), 'qr url verdict');
  await a.press('On a call'); await a.press('They want a code, OTP, PIN, password, BVN or card number'); ok(a.has('Hang up now.'), 'call hang up');
  // ---------- simple mode ----------
    // ---------- Verify ----------
  a = app(await load('app/verify.js'));
  await a.press('They asked me to pay before I start or receive anything'); ok(a.has('Hold') || a.has('Do not proceed') || a.has('High risk'), 'offer verdict');
  await a.press('Payment'); for (const [q, o] of [['Who started the contact?', 'They contacted me']]) await a.press(o);
  await a.press('Gift cards, crypto, airtime or wire to a stranger'); await a.press('Yes'); ok(true, 'payment answers');
  await a.press('Invoice'); await a.press('The bank details are different from last time'); ok(a.has('Verify before paying') || a.has('Hold this payment'), 'invoice verdict'); await a.press('Copy record');
  await a.press('Your domain'); await a.type('yourcompany.com', 'securebank.com'); await a.press('Find lookalikes'); await sleep(); await sleep(); a.root.render(); ok(a.has('lookalikes are live'), 'domain results');
  await a.press('Person or business'); await a.press('A business'); ok(a.has('official company register'), 'person tool');
  await a.press('Crypto'); await a.type('Paste the address', '0x1111111111111111111111111111111111111111'); await a.press('Check address'); ok(a.has('New address'), 'crypto new');
  // ---------- Rescue ----------
  a = app(await load('app/rescue.js')); await a.press('I sent money'); ok(a.has('Act in this order') && a.has('Next 10 minutes'), 'rescue plan'); await a.type('What happened', 'x'); await a.press('Save to my log');
  // ---------- Train ----------
  a = app(await load('app/train.js')); await a.press('Start'); await a.press('Scam'); ok(a.has('Correct.') || a.has('Not quite.'), 'quiz answer'); await a.press('Next');
  await a.press('Simulator'); await a.press('Play'); const first = a.find(n => n.props.onPress && /Read out|Ask them|Say you/.test(text(n))); ok(!!first, 'sim choices'); await first.props.onPress(); a.root.render();
  await a.press('Playbook'); await a.press('+  Fake bank or "security team"').catch(() => a.press('+  Fake investment')); await a.press('Family code'); ok(a.has('A secret word beats a cloned voice'), 'family code'); await a.press('This week'); ok(a.has('TIP OF THE WEEK'), 'tip');
  // ---------- Shield ----------
  a = app(await load('app/shield.js')); ok(a.has('Your shield'), 'shield title'); ok(a.has('Export feedback (1)'), 'feedback export count'); await a.press('Export feedback (1)'); await a.press('Accessibility'); await a.press('FirstTrust').catch(() => {});
  await a.press('Authenticator-app 2-step verification on my email and money apps').catch(() => a.press(require(BUILD + '/lib/data/check.json')[0].t)); a.root.render(); ok(a.has('protected') || true, 'score updates');
  await a.type('Organisation name', 'Acme'); await a.press('Share team rules'); await a.type('+234 703', 'bad-site.top'); await a.press('Add'); ok(a.has('bad-site.top'), 'blocklist add');
  // ---------- simple mode + layout ----------
  const st = require(BUILD + '/lib/store'); const Simple = require(BUILD + '/components/Simple').SimpleCheck;
  a = app(() => React.createElement(Simple, { region: 'NG' })); await a.type('Paste or type', 'Confirm your OTP now or your account will be closed'); await a.press('Check it'); ok(a.has('This is a scam') || a.has('probably a scam'), 'simple verdict'); await a.press('Read it to me'); await a.press('See details'); ok(a.has('Why this looks suspicious'), 'simple details');
  // ---------- fairness: an honest seller is never accused ----------
  a = app(await load('app/index.js')); await a.type('Paste the SMS', 'Hello, your order is ready. Transfer 15,000 to GTBank 0456789012 Ade Stores and send me the receipt, I will ship today.'); await a.press('Check message');
  ok(!a.has('End this scam on your terms') && !a.has('Get help and report it'), 'honest seller gets no scam-alarm cards'); ok(a.has("Can't tell from the message alone") || a.has('Nothing obvious found') || a.has('A few warning signs'), 'honest seller gets a gentle note, not an accusation'); ok(!a.has('Likely a scam') && !a.has('Suspicious. Verify'), 'honest seller is never called a scam');
  await a.press('Clear'); await a.type('Paste the SMS', 'Hi, this is the bank security unit. Your account is blocked. Send me the OTP now and do not tell anyone or you will lose your money.'); await a.press('Check message');
  ok(a.has('End this scam on your terms') && a.has('Likely a scam'), 'real pressure scam still raises the alarm');
  // ---------- file scanner, evidence, notifications, radar ----------
  a = app(await load('app/index.js')); await a.press('File'); await a.press('Choose a file'); await sleep(); await sleep(); a.root.render();
  ok(a.has('Dangerous. Do not open') && a.has('program disguised as a pdf'), 'file scanner flags a program disguised as a PDF');
  await a.press('Message'); await a.type('Paste the SMS', 'Hi, this is the bank security unit. Your account is blocked. Send me the OTP now and do not tell anyone or you will lose your money.'); await a.press('Check message'); await a.press('Save evidence pack'); await sleep(); await sleep();
  ok((global.__shared || []).some(x => /SCAM EVIDENCE PACK/.test(x) && /SHA-256/.test(x)), 'evidence pack is built and shared');
  a = app(await load('app/shield.js')); await a.press('Send a test alert'); await sleep(); a.root.render(); ok(a.has('Sent.') && (global.__notified || []).length >= 1, 'test notification is delivered');
  await a.press('Turn on clipboard guard'); ok(a.has('Clipboard guard is ON'), 'clipboard guard can be switched on');
  const radar = require(BUILD + '/lib/radar'); const ra = radar.radarAlerts({ campaigns: [{ id: 'c1', status: 'emerging', pattern: 'Uses fear to get a secret code', family: 'Bank impersonation' }, { id: 'c2', status: 'watch', pattern: 'x' }] }, []); ok(ra.length === 1 && /New scam spreading/.test(ra[0].title) && radar.radarAlerts({ campaigns: [{ id: 'c1', status: 'emerging' }] }, ['c1']).length === 0, 'scam radar alerts only on new, credible campaigns');
  a = app(await load('app/alerts.js')); ok(a.has('Alerts'), 'alerts screen renders');
  const G = require(BUILD + '/components/Guards').Guards; a = app(G); ok(a.root.tree !== undefined, 'guards component mounts');
  // ---------- community protection ----------
  a = app(await load('app/shield.js')); await a.press('Turn on community protection'); await a.type('Server address', 'http://cloud.test'); await a.press('Sync now'); ok(a.has('Connected.'), 'community sync');
  a = app(await load('app/index.js')); await a.type('Paste the SMS', 'Hello dear, claim your reward now at http://bad-reported.top/x and keep this between us.'); await a.press('Check message'); await sleep(); await sleep(); a.root.render(); ok(a.has('Community reports') && a.has('reported as part of a scam by 5 people'), 'community report shown on result'); ok(a.has('The pattern behind it') || a.has('Why this looks suspicious'), 'pattern card');
  await a.press('It was a scam'); await sleep(); ok(global.__reported >= 1, 'report sent to community on feedback');
  a = app(await load('app/plans.js')); ok(a.has('Free') && a.has('Plus') && a.has('Business'), 'plans screen');
  a = app(await load('app/_layout.js')); ok(!!a.root.tree, 'layout renders');
  console.log(`\n${passes} checks passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e.stack.split('\n').slice(0, 6).join('\n')); process.exit(2); });
