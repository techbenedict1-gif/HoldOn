const React = (require('react').default || require('react')); const { useState } = require('react');
const { View, Linking } = require('react-native');
const Clipboard = require('expo-clipboard');
const { Screen, Card, T, Btn, Row, Chip, Field, Steps, LinkRow, Verdict, shareText } = require('../components/ui');
const LOSS = (require('../lib/data/loss.json').default || require('../lib/data/loss.json'));
const { AGENCIES, RECOVER, LINKS } = require('../lib/help');
const { useRegion } = require('../lib/hooks');
const { useStore } = require('../lib/store');

const h = React.createElement;
const GROUPS = [['first', 'Next 10 minutes'], ['today', 'Today'], ['week', 'This week']];
function RescueScreen() {
  const [region] = useRegion(); const [org] = useStore('org', null); const [sel, setSel] = useState([]); const [log, setLog] = useStore('incidents', []);
  const [f, setF] = useState({ what: '', when: '', amt: '', who: '' });
  const chosen = LOSS.filter(l => sel.includes(l.id));
  const uniq = k => [...new Set(chosen.flatMap(l => l[k]))];
  const agencies = AGENCIES[region] || AGENCIES.GL;
  const summary = 'SCAM INCIDENT REPORT\nWhat happened: ' + (f.what || '(not given)') + '\nDate and time: ' + (f.when || '(not given)') + '\nAmount and method: ' + (f.amt || '(not given)') + '\nScammer details: ' + (f.who || '(not given)') + '\nEvidence kept: chats, receipts and screenshots available on request.';
  return h(Screen, { title: 'It happened. Do this now.', sub: 'You are not foolish. Scammers are professionals, and shame keeps people quiet. Speed matters, so start with what you lost.' },
    h(Card, null, h(T, { k: 'h2' }, 'What happened?'), h(T, { k: 'hint' }, 'Pick everything that applies.'),
      h(Row, null, ...LOSS.map(l => h(Chip, { key: l.id, label: l.t, on: sel.includes(l.id), onPress: () => setSel(sel.includes(l.id) ? sel.filter(x => x !== l.id) : [...sel, l.id]) })))),
    chosen.length ? h(Verdict, { lvl: 1, title: 'Act in this order', sub: 'The first steps matter most. Do not contact the scammer, do not pay "recovery agents", and do not delete any evidence.' }) : null,
    ...(chosen.length ? GROUPS.map(([k, t]) => uniq(k).length ? h(Card, { key: k }, h(T, { k: 'h2' }, t), h(Steps, { items: uniq(k) })) : null) : []),
    org && org.name ? h(Card, { accent: '#0B7A75' }, h(T, { k: 'h2' }, org.name + ' security team'), h(T, { k: 'hint' }, 'If this involves a work account, device or payment, tell them first.'), org.itPhone ? h(LinkRow, { title: 'Call ' + org.itPhone, url: 'tel:' + org.itPhone.replace(/\s/g, '') }) : null, org.itEmail ? h(LinkRow, { title: 'Email ' + org.itEmail, url: 'mailto:' + org.itEmail }) : null, org.bankPhone ? h(LinkRow, { title: 'Company bank fraud line: ' + org.bankPhone, url: 'tel:' + org.bankPhone.replace(/\s/g, '') }) : null) : null,
    h(Card, null, h(T, { k: 'h2' }, 'Where to report'), h(T, { k: 'hint' }, 'Confirm numbers on the official website, as services change.'), ...agencies.map((a, i) => h(LinkRow, { key: i, title: a[0], note: a[1], url: a[2] }))),
    h(Card, null, h(T, { k: 'h2' }, 'Take back a hijacked account'), ...RECOVER.map(([n, u]) => h(LinkRow, { key: n, title: n, url: u })), h(LinkRow, { title: LINKS.hibp.t, url: LINKS.hibp.u }),
      h(T, { k: 'hint', style: { marginTop: 8 } }, 'After recovery: change the password, turn on app-based 2-step verification, sign out of all devices, and warn your contacts.')),
    h(Card, null, h(T, { k: 'h2' }, 'Build your report'), h(T, { k: 'hint' }, 'Police and banks act faster with clear facts.'),
      h(Field, { value: f.what, onChangeText: t => setF({ ...f, what: t }), multiline: true, placeholder: 'What happened, in a few lines', style: { minHeight: 90, marginTop: 8 } }),
      h(Field, { value: f.when, onChangeText: t => setF({ ...f, when: t }), placeholder: 'Date and time', style: { marginTop: 8 } }),
      h(Field, { value: f.amt, onChangeText: t => setF({ ...f, amt: t }), placeholder: 'Amount and how you paid', style: { marginTop: 8 } }),
      h(Field, { value: f.who, onChangeText: t => setF({ ...f, who: t }), multiline: true, placeholder: 'Scammer phone, account, wallet, email, link or username', style: { minHeight: 70, marginTop: 8 } }),
      h(Row, null, h(Btn, { label: 'Copy', onPress: () => Clipboard.setStringAsync(summary).catch(() => {}) }), h(Btn, { label: 'Share', kind: 'ghost', onPress: () => shareText(summary) }), h(Btn, { label: 'Save to my log', kind: 'ghost', onPress: () => setLog([{ t: Date.now(), s: summary }, ...log].slice(0, 50)) }))),
    log.length ? h(Card, null, h(T, { k: 'h2' }, 'Saved incident log'), h(T, { k: 'hint' }, 'Stored only on this phone. Useful for insurers, auditors and police.'), ...log.slice(0, 5).map((x, i) => h(LinkRow, { key: i, title: new Date(x.t).toLocaleString(), note: x.s.split('\n')[1] })), h(Row, null, h(Btn, { label: 'Export log', kind: 'ghost', onPress: () => shareText(log.map(x => new Date(x.t).toISOString() + '\n' + x.s).join('\n\n---\n\n')) }), h(Btn, { label: 'Clear log', kind: 'ghost', onPress: () => setLog([]) }))) : null);
}

module.exports.default = RescueScreen;
module.exports.__esModule = true;
