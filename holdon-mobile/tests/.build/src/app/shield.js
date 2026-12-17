const React = (require('react').default || require('react')); const { useState, useEffect } = require('react');
const { View, Platform, Alert } = require('react-native');
const Clipboard = require('expo-clipboard');
const { Screen, Card, T, Btn, Row, Chip, Field, Tick, Verdict, Bullets, LinkRow, Hit, shareText } = require('../components/ui');
const CHECK = (require('../lib/data/check.json').default || require('../lib/data/check.json'));
const PROF = (require('../lib/data/prof.json').default || require('../lib/data/prof.json'));
const GUIDES = (require('../lib/data/guides.json').default || require('../lib/data/guides.json'));
const BOOK = (require('../lib/data/book.json').default || require('../lib/data/book.json'));
const { useStore, wipeAll } = require('../lib/store');
const { REGIONS } = require('../lib/region');
const { useRegion } = require('../lib/hooks');
const { hasNative, nativeStatus, nativeCall, openSystem, ANDROID } = require('../lib/native');
const { modelInfo, redact } = require('../lib/analyze');
const { LANGS } = require('../lib/i18n');
const { notify } = require('../lib/notify');
const { lvOf } = require('../lib/theme');
const { useRouter } = require('expo-router');
const { ready, register, fetchFeed, mergeFeed } = require('../lib/cloud');

const h = React.createElement;
const PLAT = Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'desktop';

function Score() {
  const [done, setDone] = useStore('shield', {});
  const tw = CHECK.reduce((a, c) => a + c.w, 0), dw = CHECK.reduce((a, c) => a + (done[c.id] ? c.w : 0), 0); const pct = Math.round(dw / tw * 100);
  const lvl = pct < 30 ? 3 : pct < 60 ? 2 : pct < 85 ? 1 : 0; const next = CHECK.filter(c => !done[c.id]).sort((a, b) => b.w - a.w)[0];
  const [open, setOpen] = useState(null);
  return h(View, null,
    h(Verdict, { lvl, score: pct, ringLabel: pct, ringSub: 'protected', title: ['Hard target', 'Well guarded', 'Getting safer', 'Exposed'][lvl], sub: next ? 'Next best step: ' + next.t + '.' : 'Everything on the list is done. Repeat the checkup every few months.' }),
    ...CHECK.map(c => h(View, { key: c.id }, h(Tick, { label: c.t, tone: 'ok', on: !!done[c.id], onPress: () => setDone({ ...done, [c.id]: !done[c.id] }) }),
      h(Btn, { label: open === c.id ? 'Hide steps' : 'How to do it', kind: 'ghost', style: { alignSelf: 'flex-start', marginTop: 4, paddingVertical: 6 }, onPress: () => setOpen(open === c.id ? null : c.id) }),
      open === c.id ? h(T, { k: 'hint', style: { marginTop: 4, marginLeft: 4 } }, c.h) : null)));
}

function Device() {
  const [st, setSt] = useState(null); const [apps, setApps] = useState(null); const g = GUIDES[PLAT];
  const refresh = async () => setSt(await nativeStatus());
  useEffect(() => { refresh(); }, []);
  const row = (t, d, on, label, fn) => h(View, { key: t, style: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#8883' } }, h(T, { k: 'b' }, t + (on ? '  \u2022 On' : '  \u2022 Off')), h(T, { k: 'hint' }, d), h(Row, null, h(Btn, { label, kind: 'ghost', onPress: async () => { await fn(); setTimeout(refresh, 1500); } })));
  return h(View, null,
    hasNative ? h(Card, null, h(T, { k: 'h2' }, 'Device-wide shield (Android)'),
      row('Scam alerts from notifications', 'Checks messages from SMS, WhatsApp and email as they arrive, on this phone only.', st && st.notif, st && st.notif ? 'Manage' : 'Turn on', () => nativeCall('openNotificationAccess')),
      row('DNS Shield', 'Blocks known scam and phishing sites for every app. ' + (st && st.listSize ? st.listSize.toLocaleString() + ' threats in the list. ' : '') + (st && st.blockedDns ? st.blockedDns + ' blocked so far.' : ''), st && st.dns, st && st.dns ? 'Turn off' : 'Turn on', () => nativeCall(st && st.dns ? 'stopDns' : 'startDns')),
      row('Call Guard', 'Rejects calls from your blocklist and known one-ring scam ranges.', st && st.call, 'Turn on', () => nativeCall('requestCallGuard')),
      h(Row, null, h(Btn, { label: 'Scan installed apps', onPress: async () => { const r = await nativeCall('audit'); try { setApps(JSON.parse(r)); } catch (e) { setApps([]); } } })),
      apps ? h(View, null, apps.length ? null : h(T, { k: 'hint', style: { marginTop: 8 } }, 'No risky apps found. Re-scan after installing new apps.'), ...apps.map((a, i) => h(Hit, { key: i, chip: 'Risk ' + a.score, quote: a.label, why: a.why.join(' '), high: a.score >= 60 }))) : null)
      : h(Card, null, h(T, { k: 'h2' }, 'Device-wide features'), h(T, { k: 'p', style: { marginTop: 6 } }, PLAT === 'ios' ? 'Apple does not let any app read other apps, messages or notifications. HoldOn uses what iOS allows: the checker tools, plus the settings below that block scams at the system level.' : 'Notification alerts, the DNS shield and call blocking need the native Android build (see the project README). The steps below work today with no install.')),
    PLAT === 'android' ? h(Card, null, h(T, { k: 'h2' }, 'Open the right settings'), h(T, { k: 'hint' }, 'Check each list for apps you do not recognise.'),
      h(Row, null, h(Btn, { label: 'Accessibility', kind: 'ghost', onPress: () => openSystem(ANDROID.accessibility) }), h(Btn, { label: 'Notification access', kind: 'ghost', onPress: () => openSystem(ANDROID.notificationAccess) }), h(Btn, { label: 'Security', kind: 'ghost', onPress: () => openSystem(ANDROID.security) }), h(Btn, { label: 'Apps', kind: 'ghost', onPress: () => openSystem(ANDROID.apps) }))) : null,
    h(Card, null, h(T, { k: 'h2' }, g.t + ': harden your device'), ...g.s.map((x, i) => h(LinkRow, { key: i, title: x[0], note: x[1] })), PLAT === 'ios' ? h(Row, null, h(Btn, { label: 'Open Settings', kind: 'ghost', onPress: () => openSystem() })) : null));
}

function Profile() {
  const [sel, setSel] = useStore('profile', []); const [done] = useStore('shield', {});
  const tally = {}; const fx = new Set(); PROF.filter(p => sel.includes(p.id)).forEach(p => { p.th.forEach((t, k) => { tally[t] = (tally[t] || 0) + (3 - k); }); p.fx.forEach(f => fx.add(f)); });
  const top = Object.keys(tally).sort((a, b) => tally[b] - tally[a]).slice(0, 3).map(Number); const todo = CHECK.filter(c => fx.has(c.id) && !done[c.id]);
  return h(Card, null, h(T, { k: 'h2' }, 'Your biggest risks'), h(T, { k: 'hint' }, 'Pick what is true for you.'),
    h(Row, null, ...PROF.map(p => h(Chip, { key: p.id, label: p.t, on: sel.includes(p.id), onPress: () => setSel(sel.includes(p.id) ? sel.filter(x => x !== p.id) : [...sel, p.id]) }))),
    ...top.map(i => h(Hit, { key: i, chip: BOOK[i].n, why: BOOK[i].h + ' Do this: ' + BOOK[i].d[0] + '.' })),
    todo.length ? h(T, { k: 'p', style: { marginTop: 10 } }, 'Do first for you: ' + todo.map(c => c.t).join('; ') + '.') : null);
}

const teamKit = o => 'SCAM-SAFE WORKING RULES' + (o && o.name ? ' FOR ' + o.name.toUpperCase() : '') + '\n\n1. Money and bank details\n- Never change a supplier or payroll bank detail from an email or chat. Call the number already on file.\n- Two people approve any new account or large payment.\n- Pay only to the account name that matches the supplier.\n\n2. Messages and links\n- Do not enter passwords from a link in a message. Open the official app or type the address.\n- Never share OTPs, PINs or recovery codes with anyone, including "IT" or "the bank".\n- Gift card or crypto requests from anyone, including the boss, are always fraud.\n\n3. Calls\n- If a caller creates urgency or asks for secrecy, hang up and call back on a number you look up.\n\n4. If something goes wrong\n- Report immediately. Nobody is punished for reporting fast.\n- Security contact: ' + ((o && (o.itPhone || o.itEmail)) || '(add your IT or owner contact)') + '\n- Bank fraud line: ' + ((o && o.bankPhone) || '(add your bank number)') + '\n\n5. Monthly drill\n- Everyone completes the HoldOn quiz and one simulator scenario.';
function Org() {
  const [org, setOrg] = useStore('org', null); const o = org || {}; const [imp, setImp] = useState('');
  const set = (k, v) => setOrg({ ...o, [k]: v });
  return h(Card, null, h(T, { k: 'h2' }, 'My organisation'), h(T, { k: 'hint' }, 'Shown first when staff need help. Share the config so every phone gets the same contacts.'),
    h(Field, { value: o.name || '', onChangeText: v => set('name', v), placeholder: 'Organisation name', style: { marginTop: 8 } }),
    h(Field, { value: o.itEmail || '', onChangeText: v => set('itEmail', v), placeholder: 'Security or IT email', autoCapitalize: 'none', style: { marginTop: 8 } }),
    h(Field, { value: o.itPhone || '', onChangeText: v => set('itPhone', v), placeholder: 'Security or IT phone', keyboardType: 'phone-pad', style: { marginTop: 8 } }),
    h(Field, { value: o.bankPhone || '', onChangeText: v => set('bankPhone', v), placeholder: 'Bank fraud line', keyboardType: 'phone-pad', style: { marginTop: 8 } }),
    h(Row, null, h(Btn, { label: 'Share team rules', onPress: () => shareText(teamKit(o)) }), h(Btn, { label: 'Share config', kind: 'ghost', onPress: () => shareText('HOLDON-ORG:' + JSON.stringify({ name: o.name, itEmail: o.itEmail, itPhone: o.itPhone, bankPhone: o.bankPhone })) })),
    h(Field, { value: imp, onChangeText: setImp, placeholder: 'Paste a HOLDON-ORG config to import', autoCapitalize: 'none', style: { marginTop: 8 } }),
    h(Row, null, h(Btn, { label: 'Import', kind: 'ghost', onPress: () => { try { const j = JSON.parse(imp.replace(/^\s*HOLDON-ORG:/, '')); setOrg({ name: String(j.name || ''), itEmail: String(j.itEmail || ''), itPhone: String(j.itPhone || ''), bankPhone: String(j.bankPhone || '') }); setImp(''); } catch (e) { Alert.alert('That config could not be read.'); } } })));
}

function Block() {
  const [list, setList] = useStore('block', []); const [v, setV] = useState('');
  const add = () => { const x = v.trim().toLowerCase(); if (!x) return; const digits = x.replace(/\D/g, ''); if (/^[+\d][\d\s().-]{6,}$/.test(x) && digits.length >= 8) setList([{ k: 'phone', v: digits, d: Date.now() }, ...list]); else { const d = x.replace(/^[a-z]+:\/\//, '').split(/[\/?#]/)[0].replace(/^www\./, ''); if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)) setList([{ k: 'domain', v: d, d: Date.now() }, ...list]); else return; } setV(''); };
  return h(Card, null, h(T, { k: 'h2' }, 'My blocklist'), h(T, { k: 'hint' }, 'Numbers and sites you know are scams. HoldOn flags them whenever they appear in a message you check.'),
    h(Field, { value: v, onChangeText: setV, placeholder: '+234 703 000 0000 or bad-site.top', autoCapitalize: 'none', style: { marginTop: 8 } }), h(Row, null, h(Btn, { label: 'Add', onPress: add })),
    ...list.map((b, i) => h(View, { key: i + b.v, style: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#8883' } }, h(View, { style: { flex: 1 } }, h(T, { k: 'b' }, b.v), h(T, { k: 'hint' }, b.k === 'phone' ? 'Number' : 'Site')), h(Btn, { label: 'Remove', kind: 'ghost', style: { paddingVertical: 6 }, onPress: () => setList(list.filter((_, j) => j !== i)) }))),
    list.length ? h(Row, null, h(Btn, { label: 'Copy list', kind: 'ghost', onPress: () => Clipboard.setStringAsync(list.map(b => b.v).join('\n')).catch(() => {}) })) : null);
}

function Community() {
  const [c, setC] = useStore('cloud', { on: false, base: '', key: '' }); const [feed, setFeed] = useStore('feed', { version: 0, items: [] }); const [msg, setMsg] = useState(''); const router = useRouter();
  const sync = async () => { try { setMsg('Connecting\u2026'); let cur = c; if (!cur.key) { const key = await register(cur); cur = { ...cur, key }; setC(cur); } const upd = await fetchFeed(cur, feed.version); setFeed(mergeFeed(feed, upd)); setMsg('Connected. ' + ((upd.items || []).length) + ' new threats added.'); } catch (e) { setMsg('Could not connect. Check the address.'); } };
  return h(Card, null, h(T, { k: 'h2' }, 'Community protection'), h(T, { k: 'hint', style: { marginTop: 4 } }, 'Every person who reports a scam protects everyone else. Free for everyone. When on, HoldOn downloads newly found scam links and numbers, and checks links using only a 5-character fingerprint, so the server cannot tell what you checked. Your messages are shared only when you tap a report button, with emails and long numbers removed.'),
    h(Row, null, h(Chip, { label: c.on ? 'Community protection is ON' : 'Turn on community protection', on: c.on, onPress: () => setC({ ...c, on: !c.on }) })),
    c.on ? h(View, null, h(Field, { value: c.base, onChangeText: v => setC({ ...c, base: v }), placeholder: 'Server address, for example https://api.yourdomain.com', autoCapitalize: 'none', keyboardType: 'url', style: { marginTop: 8 } }), h(Row, null, h(Btn, { label: 'Sync now', onPress: sync }), h(Btn, { label: 'See plans', kind: 'ghost', onPress: () => router.push('/plans') })), msg ? h(T, { k: 'hint', style: { marginTop: 6 } }, msg) : null, h(T, { k: 'hint', style: { marginTop: 4 } }, (feed.items || []).length + ' community-found threats on this phone.')) : null);
}

function Notifs() {
  const [p, setP] = useStore('prefs', { radar: true, clip: false }); const [msg, setMsg] = useState('');
  return h(Card, null, h(T, { k: 'h2' }, 'Notifications and guards'), h(T, { k: 'hint', style: { marginTop: 4 } }, 'Alerts appear on your phone. Scam radar tells you about new scams the community is seeing. Clipboard guard checks a message right after you copy it, so you are warned before you reply. On Android, the native shield can also watch incoming notifications from other apps.'),
    h(Row, null, h(Chip, { label: p.radar ? 'Scam radar is ON' : 'Turn on scam radar', on: p.radar, onPress: () => setP({ ...p, radar: !p.radar }) }), h(Chip, { label: p.clip ? 'Clipboard guard is ON' : 'Turn on clipboard guard', on: p.clip, onPress: () => setP({ ...p, clip: !p.clip }) })),
    p.clip ? h(T, { k: 'hint', style: { marginTop: 6 } }, 'On iPhone, iOS may ask permission each time an app reads the clipboard.') : null,
    h(Row, null, h(Btn, { label: 'Send a test alert', kind: 'ghost', onPress: async () => setMsg((await notify('HoldOn is watching', 'This is how a scam alert will look.')) ? 'Sent. Check your notifications.' : 'Allow notifications for HoldOn in your phone settings.') })), msg ? h(T, { k: 'hint', style: { marginTop: 6 } }, msg) : null);
}

const COVER = [
  ['Scams and phishing (messages, calls, links, QR)', 'Detects and explains', 'On-device rules plus a trained model'],
  ['Fake offers (jobs, grants, investments, loans)', 'Checks and guides', 'Cannot see the other side. Verify independently'],
  ['Account takeover', 'Guides recovery, checks leaked passwords', 'Needs the provider to detect odd logins'],
  ['Impersonation and deepfakes', 'Teaches verification, family code word', 'No tool can prove a voice or video is real'],
  ['Payment and invoice fraud', 'Checks changes, builds records', 'Real confirmation needs your bank or provider'],
  ['Malware and risky apps', 'Audits installed apps on Android', 'Cannot scan other apps\' files or memory'],
  ['Data leaks and privacy', 'Password leak check, privacy checkup', 'Cannot see breaches inside companies'],
  ['Business fraud', 'Payment-change check, lookalike domains, team rules', 'Not a replacement for an IT provider'],
  ['Website and domain fraud', 'Address analysis, deeper domain check', 'New scam sites can look clean'],
  ['Crypto fraud', 'Address poisoning guard, safety rules', 'Cannot guarantee any project is safe'],
  ['AI-enabled fraud', 'Teaches manipulation tactics', 'Detectors can be wrong, so HoldOn avoids "fake or real" claims'],
  ['Piracy and IP theft', 'Out of scope', 'Needs rights-holder tools']
];

function ShieldScreen() {
  const [fbList] = useStore('feedback', []);
  const [region, setRegion] = useRegion(); const [lang, setLang] = useStore('lang', 'en'); const [simple, setSimple] = useStore('simple', false); const [scale, setScale] = useStore('scale', 1);
  return h(Screen, { title: 'Your shield', sub: 'A few settings, done once, remove most of the risk. Everything here stays on your phone.' },
    h(Score),
    h(T, { k: 'h2', style: { marginTop: 20 } }, 'Device'), h(Device),
    h(Profile), h(Notifs), h(Community), h(Org), h(Block),
    h(Card, null, h(T, { k: 'h2' }, 'Make HoldOn easier to use'),
      h(T, { k: 'hint', style: { marginTop: 8 } }, 'Country (for reporting contacts and currency)'), h(Row, null, ...REGIONS.map(([k, l]) => h(Chip, { key: k, label: l, on: region === k, onPress: () => setRegion(k) }))),
      h(T, { k: 'hint', style: { marginTop: 12 } }, 'Language (simple mode)'), h(Row, null, ...LANGS.map(([k, l]) => h(Chip, { key: k, label: l, on: lang === k, onPress: () => setLang(k) }))),
      h(T, { k: 'hint', style: { marginTop: 12 } }, 'Text size'), h(Row, null, ...[[1, 'Normal'], [1.2, 'Large'], [1.4, 'Extra large']].map(([k, l]) => h(Chip, { key: l, label: l, on: scale === k, onPress: () => setScale(k) }))),
      h(Row, null, h(Chip, { label: simple ? 'Simple mode is ON' : 'Turn on simple mode', on: simple, onPress: () => setSimple(!simple) })),
      h(T, { k: 'hint', style: { marginTop: 6 } }, 'Simple mode shows one big box, one traffic light and one clear sentence, with read-aloud.')),
    h(Card, null, h(T, { k: 'h2' }, 'What HoldOn covers, honestly'), ...COVER.map((c, i) => h(View, { key: i, style: { paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: '#8883' } }, h(T, { k: 'b' }, c[0]), h(T, { k: 'hint' }, c[1] + '. Limit: ' + c[2] + '.')))),
    h(Card, null, h(T, { k: 'h2' }, 'Protecting honest people'), h(Bullets, { items: ['Only strong evidence can raise an alarm: real pressure (fear, secrecy, fake authority), a request for secrets, or several signals together.', 'Ordinary things honest people do, like sellers sharing account details, friends asking for help, crypto traders or non-English speakers, get a gentle "check who you are dealing with" note instead.', 'In a test of 1,920 honest messages from 12 groups, 0.1% raised an alarm and none were blocked. Scam alarms are conservative, so some scams show as a gentle notice.', 'A phone number or link that appears in scam reports is a clue, not a verdict. Scammers fake numbers, so owners can be innocent, and listings expire.'] })),
    h(Card, null, h(T, { k: 'h2' }, 'How the checker works'), h(Bullets, { items: ['Explainable rules find known tricks and tell you why.', 'A small classifier trained on ' + modelInfo.n.toLocaleString('en-US') + ' labelled examples (' + modelInfo.classes + ' classes) catches new wording. It was trained on synthetic data first, so retrain with real reports as they come in.', 'Both run on this phone. Messages are never uploaded.', 'A clean result never proves safety. Scores are guidance, not guarantees.'] })),
    h(Card, null, h(T, { k: 'h2' }, 'Your data'), h(T, { k: 'hint' }, 'Recent checks, blocklist, checkup and settings live only on this phone. Feedback export removes emails and long numbers first, and nothing is sent unless you press Share.'), h(Row, null, h(Btn, { label: 'Export feedback (' + fbList.length + ')', kind: 'ghost', disabled: !fbList.length, onPress: () => shareText(fbList.map(f => JSON.stringify({ y: f.y, x: redact(f.x) })).join('\n')) }), h(Btn, { label: 'Erase all HoldOn data', kind: 'danger', onPress: () => Alert.alert('Erase all data?', 'This cannot be undone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Erase', style: 'destructive', onPress: () => wipeAll() }]) }))));
}

module.exports.default = ShieldScreen;
module.exports.__esModule = true;
