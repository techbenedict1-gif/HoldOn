const React = (require('react').default || require('react')); const { useState } = require('react');
const { View, Text, Platform } = require('react-native');
const Clipboard = require('expo-clipboard');
const Crypto = require('expo-crypto');
const DocumentPicker = require('expo-document-picker');
const { scanFile } = require('../lib/filescan');
const Haptics = require('expo-haptics');
const { CameraView, useCameraPermissions } = require('expo-camera');
const { useRouter } = require('expo-router');
const { Card, T, Btn, Row, Chip, Field, Verdict, Tick, Bullets, Steps, LinkRow, shareText } = require('./ui');
const { ResultView } = require('./ResultView');
const { analyze, analyzeURL, analyzePhone, pwScore } = require('../lib/analyze');
const { HOMES } = require('../lib/region');
const { LINKS } = require('../lib/help');
const { resolves, ageDays } = require('../lib/domainTools');
const { lvOf, useTheme } = require('../lib/theme');
const { useStore } = require('../lib/store');
const { enrich } = require('../lib/cloud');

const h = React.createElement;
const EXAMPLES = [
  'FirstTrust Alert: Your account has been restricted due to unusual activity. Confirm your BVN and OTP within 2 hours at http://firsttrust-secure-login.top/verify or your account will be closed.',
  'Hi Mum, I lost my phone and this is my new number. Please don\'t call yet. I need you to pay a bill for me urgently, I\'ll pay you back tonight. Keep this between us please.',
  'Congratulations! You have been selected to earn $150 daily from home. Just like videos and complete simple tasks. Message our HR manager on WhatsApp +44 7700 900123 to start. Registration fee: $20.',
  'Your parcel is out for delivery today between 2pm and 5pm. You can follow it in the app. We will never ask you to share your account password with anyone.'
];
const buzz = lvl => { try { if (lvl >= 2) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); } catch (e) {} };

function MessageTool({ region }) {
  const [text, setText] = useState(''); const [res, setRes] = useState(null); const [ex, setEx] = useState(0); const [cloud] = useStore('cloud', { on: false, base: '', key: '' });
  const run = t => { const v = (t !== undefined ? t : text).trim(); if (v.length < 12) { setRes(null); return; } const r = analyze(v); setRes(r); buzz(r.lvl); if (cloud && cloud.on) enrich(cloud, r).then(e => { if (e !== r) { setRes(e); buzz(e.lvl); } }).catch(() => {}); };
  return h(View, null,
    h(Field, { value: text, onChangeText: setText, multiline: true, placeholder: 'Paste the SMS, WhatsApp, email or DM here', accessibilityLabel: 'Message to check' }),
    h(Row, null,
      h(Btn, { label: 'Check message', onPress: () => run() }),
      h(Btn, { label: 'Paste', kind: 'ghost', onPress: async () => { try { const t = await Clipboard.getStringAsync(); if (t) { setText(t); run(t); } } catch (e) {} } }),
      h(Btn, { label: 'Try an example', kind: 'ghost', onPress: () => { const t = EXAMPLES[ex % EXAMPLES.length]; setEx(ex + 1); setText(t); run(t); } }),
      h(Btn, { label: 'Clear', kind: 'ghost', onPress: () => { setText(''); setRes(null); } })),
    res ? h(ResultView, { r: res, region }) : null);
}

function DeepCheck({ host }) {
  const [st, setSt] = useState(null);
  const go = async () => { setSt({ busy: true }); const [live, age] = await Promise.all([resolves(host), ageDays(host)]); setSt({ live, age }); };
  return h(Card, null, h(T, { k: 'b' }, 'Deeper check (uses the internet)'),
    h(T, { k: 'hint', style: { marginTop: 4 } }, 'Looks up whether the site exists and how new it is. Only the domain name is sent, never your message.'),
    h(Row, null, h(Btn, { label: 'Run deeper check', kind: 'ghost', onPress: go })),
    st && st.busy ? h(T, { k: 'hint', style: { marginTop: 8 } }, 'Checking\u2026') : null,
    st && !st.busy ? h(Bullets, { items: [st.live === null ? 'Could not check if the site exists (offline?).' : st.live ? 'The site is live.' : 'The domain does not currently point to a website.', st.age === null ? 'Registration date not available for this ending.' : st.age < 30 ? 'Registered only ' + st.age + ' days ago. Very new sites are a common scam sign.' : st.age < 180 ? 'Registered ' + st.age + ' days ago. Fairly new.' : 'Registered ' + Math.floor(st.age / 365 * 10) / 10 + ' years ago.'] }) : null);
}
function linkVerdict(l) {
  const lvl = lvOf(l.score);
  return h(View, null,
    h(Verdict, { lvl, score: l.score, title: ['No red flags in the address', 'Be careful', 'Suspicious link', 'Dangerous. Do not open'][lvl], sub: (l.sub || '') + (l.reg || l.host) }),
    h(Card, null, l.flags.length ? h(Bullets, { items: l.flags.map(f => f.text) }) : h(T, { k: 'p' }, 'Nothing odd in the address. Still, only enter passwords on sites you reached by typing the address or using the official app.')),
    h(DeepCheck, { host: l.reg || l.host }),
    lvl >= 2 ? h(Card, null, h(T, { k: 'h2' }, 'Report this site'), h(LinkRow, { title: LINKS.gsb.t, url: LINKS.gsb.u }), h(LinkRow, { title: LINKS.netcraft.t, url: LINKS.netcraft.u }),
      h(T, { k: 'hint', style: { marginTop: 8 } }, 'Reporting gets the page blocked in browsers and taken down, which ends the scam for everyone.')) : null);
}
function LinkTool() {
  const [v, setV] = useState(''); const [res, setRes] = useState(null); const [i, setI] = useState(0);
  const EX = ['paypa1-secure-login.top/verify', 'https://accounts.google.com.session-check.xyz/signin', 'https://www.paypal.com/signin'];
  const run = x => { const val = (x !== undefined ? x : v).trim(); if (!val) { setRes(null); return; } const l = analyzeURL(val); setRes(l); buzz(lvOf(l.score)); };
  return h(View, null,
    h(Field, { value: v, onChangeText: setV, placeholder: 'Paste a link', autoCapitalize: 'none', keyboardType: 'url', onSubmitEditing: () => run() }),
    h(Row, null, h(Btn, { label: 'Check link', onPress: () => run() }), h(Btn, { label: 'Try an example', kind: 'ghost', onPress: () => { const x = EX[i % EX.length]; setI(i + 1); setV(x); run(x); } })),
    h(T, { k: 'hint', style: { marginTop: 8 } }, 'HoldOn reads the address only. It never opens the page.'),
    res ? linkVerdict(res) : null);
}
function NumberTool({ region }) {
  const [v, setV] = useState(''); const [who, setWho] = useState(''); const [res, setRes] = useState(null);
  const run = () => { if (v.replace(/\D/g, '').length < 3) return; const p = analyzePhone(v, HOMES[region] || null, who); setRes(p); buzz(lvOf(p.score)); };
  const lvl = res ? lvOf(res.score) : 0;
  return h(View, null,
    h(Field, { value: v, onChangeText: setV, placeholder: 'Number that called or texted, e.g. +234 703 000 0000', keyboardType: 'phone-pad' }),
    h(T, { k: 'hint', style: { marginTop: 10 } }, 'They say they are from'),
    h(Row, null, ...[['', 'Not sure'], ['bank', 'My bank'], ['gov', 'Police or tax'], ['courier', 'A courier'], ['family', 'Someone I know']].map(([k, l]) => h(Chip, { key: k, label: l, on: who === k, onPress: () => setWho(k) }))),
    h(Row, null, h(Btn, { label: 'Check number', onPress: run })),
    h(T, { k: 'hint', style: { marginTop: 8 } }, 'Caller ID can be faked, so treat this as a clue and not as proof.'),
    res ? h(View, null, h(Verdict, { lvl, score: res.score, title: ['No red flags in the number', 'Be careful', 'Suspicious number', 'Dangerous number'][lvl], sub: res.country ? 'Looks like a number from ' + res.country + '.' : 'Country unknown.' }), h(Card, null, h(Bullets, { items: res.flags.map(f => f.text) }))) : null);
}

function qrReport(val) {
  if (/^(?:https?:\/\/|www\.)/i.test(val) || /^[a-z0-9.-]+\.[a-z]{2,}(?:\/|$)/i.test(val)) return { kind: 'url', l: analyzeURL(val) };
  if (/^upi:|^(?:bitcoin|ethereum|litecoin):/i.test(val)) return { kind: 'pay' };
  if (/^wifi:/i.test(val)) return { kind: 'wifi' };
  return { kind: 'text', r: analyze(val) };
}
function QRTool({ region }) {
  const [perm, req] = useCameraPermissions(); const [on, setOn] = useState(false); const [val, setVal] = useState(null);
  const rep = val ? qrReport(val) : null;
  return h(View, null,
    h(T, { k: 'p' }, 'Scan a QR code from a poster, parking meter or "payment" sticker. HoldOn reads it and checks where it leads without opening it.'),
    !perm ? h(T, { k: 'hint' }, 'Checking camera permission\u2026')
      : !perm.granted ? h(Row, null, h(Btn, { label: 'Allow camera', onPress: req }))
      : on ? h(View, null, h(CameraView, { style: { height: 300, borderRadius: 16, overflow: 'hidden', marginTop: 12 }, facing: 'back', barcodeScannerSettings: { barcodeTypes: ['qr'] }, onBarcodeScanned: ({ data }) => { setVal(String(data)); setOn(false); } }), h(Row, null, h(Btn, { label: 'Stop', kind: 'ghost', onPress: () => setOn(false) })))
      : h(Row, null, h(Btn, { label: val ? 'Scan another' : 'Start scanning', onPress: () => { setVal(null); setOn(true); } })),
    val ? h(Card, null, h(T, { k: 'hint' }, 'This QR code contains'), h(T, { k: 'b', style: { marginTop: 4 } }, val.slice(0, 300))) : null,
    rep && rep.kind === 'url' ? linkVerdict(rep.l) : null,
    rep && rep.kind === 'pay' ? h(Verdict, { lvl: 2, title: 'This QR code sends money', sub: 'Scan to pay only when you know exactly who you are paying. You never scan a code to receive money.' }) : null,
    rep && rep.kind === 'wifi' ? h(Verdict, { lvl: 1, title: 'This QR code joins a Wi-Fi network', sub: 'Only join networks you trust.' }) : null,
    rep && rep.kind === 'text' ? h(ResultView, { r: rep.r, region }) : null,
    rep && rep.kind === 'url' ? h(T, { k: 'hint', style: { marginTop: 8 } }, 'Criminals stick fake QR codes over real ones. In public places, check that the code is not a sticker.') : null);
}

async function pwned(pw) {
  const hex = (await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA1, pw)).toUpperCase();
  const pre = hex.slice(0, 5), suf = hex.slice(5);
  const r = await fetch('https://api.pwnedpasswords.com/range/' + pre, { headers: { 'Add-Padding': 'true' } });
  if (!r.ok) throw new Error('lookup failed');
  for (const line of (await r.text()).split('\n')) { const [s, n] = line.trim().split(':'); if (s === suf) return +n || 0; }
  return 0;
}
function genPassword(n = 18) {
  const cs = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*-_?'; const lim = Math.floor(256 / cs.length) * cs.length; let out = '';
  while (out.length < n) { const b = Crypto.getRandomBytes(n * 2); for (let i = 0; i < b.length && out.length < n; i++) if (b[i] < lim) out += cs[b[i] % cs.length]; }
  return out;
}
function PasswordTool() {
  const c = useTheme(); const [pw, setPw] = useState(''); const [show, setShow] = useState(false); const [out, setOut] = useState(null);
  const s = pwScore(pw);
  const color = [c.ok, c.amber, c.warn, c.siren][s.lvl];
  return h(View, null,
    h(Field, { value: pw, onChangeText: t => { setPw(t); setOut(null); }, secureTextEntry: !show, autoCapitalize: 'none', placeholder: 'Type a password to test (use an old one, not your current one)' }),
    h(View, { style: { height: 10, backgroundColor: c.line, borderRadius: 6, marginTop: 12, overflow: 'hidden' } }, h(View, { style: { height: 10, width: s.pct + '%', backgroundColor: color } })),
    h(T, { k: 'hint', style: { marginTop: 6 } }, s.label ? s.label + (s.tips.length ? '. ' + s.tips[0] : '') : 'Strength shows as you type.'),
    h(Row, null,
      h(Btn, { label: 'Check if it leaked', onPress: async () => { if (!pw) return; setOut({ busy: true }); try { setOut({ n: await pwned(pw) }); } catch (e) { setOut({ err: true }); } } }),
      h(Btn, { label: show ? 'Hide' : 'Show', kind: 'ghost', onPress: () => setShow(!show) }),
      h(Btn, { label: 'Make a strong one', kind: 'ghost', onPress: async () => { const p = genPassword(18); setPw(p); setShow(true); setOut(null); try { await Clipboard.setStringAsync(p); } catch (e) {} } })),
    h(T, { k: 'hint', style: { marginTop: 8 } }, 'The leak check sends only the first 5 characters of a one-way fingerprint to the free Pwned Passwords service. Your password never leaves this phone.'),
    out && out.busy ? h(T, { k: 'hint', style: { marginTop: 8 } }, 'Checking\u2026') : null,
    out && out.err ? h(T, { k: 'hint', style: { marginTop: 8 } }, 'Could not reach the leak database (offline?). Strength checking still works.') : null,
    out && out.n > 0 ? h(Verdict, { lvl: 3, title: 'Leaked ' + out.n.toLocaleString('en-US') + ' times', sub: 'This password appears in known data breaches. Never use it again, and change it anywhere you did.' }) : null,
    out && out.n === 0 ? h(Verdict, { lvl: 0, title: 'Not found in known leaks', sub: 'Good sign, not a guarantee. Use a different password for every account and add 2-step verification with an authenticator app.' }) : null);
}

const CALL = [
  ['They contacted me first. I did not ask for this call or message', 1],
  ['They say they are my bank, the police, tax office, a courier, tech support or my boss', 1],
  ['They want a code, OTP, PIN, password, BVN or card number', 3],
  ['They want me to install an app or share my screen', 3],
  ['They want me to move money to a "safe" account', 3],
  ['They want payment in gift cards, crypto or airtime', 3],
  ['They threaten arrest, a fine or closing my account', 2],
  ['They say hurry, or stay on the line', 2],
  ['They told me not to tell anyone, not even my bank or family', 2],
  ['It sounds like someone I love asking for money urgently', 2]
];
function CallTool() {
  const router = useRouter(); const [on, setOn] = useState([]);
  const flags = on.map(i => CALL[i]); const crit = flags.some(f => f[1] === 3); const lvl = !flags.length ? -1 : crit ? 3 : flags.length >= 2 ? 2 : 1;
  const toggle = i => { const n = on.includes(i) ? on.filter(x => x !== i) : [...on, i]; setOn(n); if (n.some(k => CALL[k][1] === 3)) buzz(3); };
  return h(View, null,
    h(T, { k: 'p' }, 'On a call or chat right now? Tap everything that is happening. Caller ID and names on screen can be faked, so judge by what they ask, not who they say they are.'),
    ...CALL.map((x, i) => h(Tick, { key: i, label: x[0], on: on.includes(i), onPress: () => toggle(i) })),
    lvl >= 0 ? h(View, null,
      h(Verdict, { lvl, title: crit ? 'Hang up now.' : lvl === 2 ? 'This is very likely a scam.' : 'One warning sign. Verify before anything else.', sub: crit ? 'No real bank, police officer, tax office or company does this. Hanging up costs you nothing and you can always call back.' : lvl === 2 ? 'Several scam tricks together. End the call and contact the organisation yourself.' : 'Ask to call back on the official number. A real caller will agree.' }),
      h(Card, null, h(T, { k: 'b' }, 'Say this, then end the call'), h(T, { k: 'p', style: { marginTop: 6 } }, '\u201CI will hang up and call the number on the back of my card.\u201D'), h(T, { k: 'p', style: { marginTop: 6 } }, '\u201CI do not share codes, install apps or move money on a call.\u201D'),
        h(T, { k: 'hint', style: { marginTop: 8 } }, 'Wait a few minutes or use another phone to call back, because scammers can keep the line open. Do not threaten or argue with them.')),
      h(Row, null, h(Btn, { label: 'Warn my family', kind: 'ghost', onPress: () => shareText('Scam alert: criminals are calling pretending to be banks, police and family. If anyone asks for a code, an app install or money, hang up and call back on a number you look up yourself.') }), h(Btn, { label: 'I already did something', kind: 'danger', onPress: () => router.push('/rescue') }), h(Btn, { label: 'Reset', kind: 'ghost', onPress: () => setOn([]) }))) : null);
}

const hex = buf => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
function FileTool() {
  const [res, setRes] = useState(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const pick = async () => {
    setErr(''); setRes(null);
    try {
      const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false }); if (r.canceled || !r.assets || !r.assets[0]) return; const a = r.assets[0];
      if (a.size && a.size > 25e6) { setErr('That file is larger than 25 MB. Check smaller files here, or use your phone\'s built-in scan.'); return; }
      setBusy(true); const buf = await (await fetch(a.uri)).arrayBuffer(); const bytes = new Uint8Array(buf); let sha = null; try { sha = hex(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes)); } catch (e) {}
      const out = scanFile(a.name || 'file', bytes, { sha256: sha }); setRes(out); buzz(out.verdict === 'dangerous' ? 3 : out.verdict === 'suspicious' ? 2 : 0);
    } catch (e) { setErr('Could not read that file.'); } finally { setBusy(false); }
  };
  const lvl = res ? (res.verdict === 'dangerous' ? 3 : res.verdict === 'suspicious' ? 2 : 0) : 0;
  return h(View, null,
    h(T, { k: 'p' }, 'Check a file someone sent you before you open it. HoldOn reads what the file really is (not what its name says), looks inside archives and documents for macros, hidden programs and scripts, and never runs it.'),
    h(Row, null, h(Btn, { label: busy ? 'Checking\u2026' : 'Choose a file', onPress: pick, disabled: busy })),
    err ? h(T, { k: 'hint', style: { marginTop: 8 } }, err) : null,
    res ? h(View, null, h(Verdict, { lvl, score: res.score, title: res.verdict === 'dangerous' ? 'Dangerous. Do not open' : res.verdict === 'suspicious' ? 'Suspicious. Do not open it yet' : 'Nothing suspicious found', sub: res.name + ' is really a ' + res.type + ' file (' + Math.round(res.size / 1024) + ' KB). A clean result is not proof a file is safe.' }),
      res.findings.length ? h(Card, null, h(T, { k: 'h2' }, 'What we found'), h(Bullets, { items: res.findings.map(f => f.text) })) : null,
      res.verdict !== 'nothing found' ? h(Card, null, h(T, { k: 'h2' }, 'What to do'), h(Steps, { items: ['Do not open or run it. Delete it, then empty the trash.', 'Ask the sender through another channel whether they really sent it.', 'If you already opened it: turn off Wi-Fi and mobile data, run your phone\'s security scan (Play Protect or your antivirus), and change your important passwords from a clean device.', 'On a work device, tell your IT team now.'] })) : null,
      res.sha256 ? h(T, { k: 'hint', style: { marginTop: 8 } }, 'Fingerprint (SHA-256): ' + res.sha256) : null) : null);
}

module.exports.MessageTool = MessageTool;
module.exports.LinkTool = LinkTool;
module.exports.NumberTool = NumberTool;
module.exports.QRTool = QRTool;
module.exports.genPassword = genPassword;
module.exports.PasswordTool = PasswordTool;
module.exports.CallTool = CallTool;
module.exports.FileTool = FileTool;
module.exports.__esModule = true;
