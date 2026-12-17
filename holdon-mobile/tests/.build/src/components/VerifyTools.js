const React = (require('react').default || require('react')); const { useState } = require('react');
const { View } = require('react-native');
const Clipboard = require('expo-clipboard');
const { Card, T, Btn, Row, Chip, Field, Verdict, Tick, Bullets, Steps, LinkRow, shareText } = require('./ui');
const { analyze } = require('../lib/analyze');
const { lvOf } = require('../lib/theme');
const { useStore } = require('../lib/store');
const { REGISTRY, LINKS } = require('../lib/help');
const { lookalikes, resolves, ageDays, pool, cleanDomain } = require('../lib/domainTools');

const h = React.createElement;
const combine = ws => Math.min(99, Math.round((1 - ws.reduce((k, w) => k * (1 - w / 100), 1)) * 100));
const VT = ['Not worrying', 'Slow down and verify', 'High risk. Hold', 'Do not proceed'];

/* ---------------- job, scholarship, investment, loan offers ---------------- */
const OFFER = [
  ['They asked me to pay before I start or receive anything', 40], ['The pay or reward is far above normal for the work', 18],
  ['I only reach them on WhatsApp, Telegram or a free email', 14], ['I never applied for this or was not expecting it', 14],
  ['They are rushing me or the offer expires soon', 14], ['They asked for my ID, BVN or bank details very early', 20],
  ['No interview, no contract, or no written terms', 14], ['I cannot find the company or person on my own searches', 22]
];
const TYPES = [['job', 'Job'], ['school', 'Scholarship or grant'], ['invest', 'Investment'], ['loan', 'Loan'], ['other', 'Something else']];
function OfferTool({ region }) {
  const [type, setType] = useState('job'); const [on, setOn] = useState([]); const [text, setText] = useState('');
  const base = combine(on.map(i => OFFER[i][1])); const ml = text.trim().length > 15 ? analyze(text).score : 0;
  const score = Math.max(base, ml); const lvl = lvOf(score); const anyAnswer = on.length > 0 || ml > 0;
  const reg = REGISTRY[region] || REGISTRY.GL;
  return h(View, null,
    h(T, { k: 'p' }, 'Check a job offer, scholarship, investment or loan before you reply, pay or share documents.'),
    h(Row, null, ...TYPES.map(([k, l]) => h(Chip, { key: k, label: l, on: type === k, onPress: () => setType(k) }))),
    h(Field, { value: text, onChangeText: setText, multiline: true, placeholder: 'Optional: paste the offer message', style: { marginTop: 10, minHeight: 100 } }),
    ...OFFER.map((x, i) => h(Tick, { key: i, label: x[0], on: on.includes(i), onPress: () => setOn(on.includes(i) ? on.filter(k => k !== i) : [...on, i]) })),
    anyAnswer ? h(View, null,
      h(Verdict, { lvl, score, title: VT[lvl], sub: on.includes(0) ? 'Real ' + (type === 'invest' ? 'investments' : type === 'loan' ? 'lenders' : type === 'school' ? 'scholarships' : 'employers') + ' do not charge you first. The fee is the scam.' : 'Verify independently before you share anything.' }),
      h(Card, null, h(T, { k: 'h2' }, 'Verify it yourself'), h(Steps, { items: ['Find the organisation\'s official website by searching its name. Do not use links they sent.', 'Contact its HR or admissions office using the number on that website and ask if the offer is real.', 'Search the company name with the word "scam" and read recent results.', 'Ask a parent, teacher or friend to look at it before you pay or send documents.'] }),
        h(T, { k: 'h2', style: { marginTop: 14 } }, 'Official registers'), ...reg.map((x, i) => h(LinkRow, { key: i, title: x[0], url: x[1] })))) : null);
}

/* ---------------- before paying / did I get paid ---------------- */
const PAYQ = [
  ['Who started the contact?', [['They contacted me', 1], ['I contacted them or it is a business I know', 0]]],
  ['How do they want to be paid?', [['Gift cards, crypto, airtime or wire to a stranger', 4], ['Transfer to a personal account', 2], ['Card, trusted platform or pay on delivery', 0]]],
  ['Is there a deadline or pressure?', [['Yes', 2], ['No', 0]]],
  ['Were you told to keep it secret or ignore your bank\'s warning?', [['Yes', 4], ['No', 0]]],
  ['Have you checked them yourself (own search, official number, account name matches)?', [['No', 2], ['Yes', 0]]],
  ['Does it promise something unusually good (prize, returns, low price)?', [['Yes', 2], ['No', 0]]]
];
const GOTQ = [
  ['What proof do you have that you were paid?', [['Only a screenshot, receipt or message', 4], ['An SMS or email alert', 2], ['I can see it in my own bank or wallet app', 0]]],
  ['Did the buyer pay more than the price?', [['Yes, and wants the difference back', 4], ['No', 0]]],
  ['Is the buyer rushing you to hand over the goods?', [['Yes', 2], ['No', 0]]],
  ['Is a "pickup agent" or courier collecting it?', [['Yes, sent by the buyer', 2], ['No', 0]]]
];
function PayTool() {
  const [mode, setMode] = useState('pay'); const [ans, setAns] = useState({});
  const Q = mode === 'pay' ? PAYQ : GOTQ; const done = Object.keys(ans).length === Q.length;
  let pts = 0, crit = false; if (done) Q.forEach((q, i) => { const p = q[1][ans[i]][1]; pts += p; if (p >= 4) crit = true; });
  const lvl = done ? (crit || pts >= 6 ? 3 : pts >= 3 ? 2 : pts >= 1 ? 1 : 0) : 0;
  const advice = mode === 'pay'
    ? [['Looks reasonable. Still confirm the account name your bank shows matches who you think you are paying.'], ['Confirm through a contact you found yourself.', 'Ask for pay-on-delivery, a card payment or an escrow service.'], ['Wait 24 hours. Real deals survive a day.', 'Call your bank and ask whether this payment type is a known scam.'], ['Stop. Do not send anything.', 'If you already paid, open the It happened tab now.']][lvl]
    : [['Still, confirm in your own app before you hand anything over.'], ['Open your bank app and look for the credit. Messages can be faked.'], ['Do not release the goods. Wait until the money shows in YOUR account.', 'Never refund a "difference" before the first payment clears.'], ['Do not ship or refund. This matches a fake payment proof or overpayment scam.']][lvl];
  return h(View, null,
    h(Row, null, h(Chip, { label: 'I am about to pay', on: mode === 'pay', onPress: () => { setMode('pay'); setAns({}); } }), h(Chip, { label: 'Someone says they paid me', on: mode === 'got', onPress: () => { setMode('got'); setAns({}); } })),
    ...Q.map((q, i) => h(Card, { key: mode + i }, h(T, { k: 'b' }, (i + 1) + '. ' + q[0]), h(Row, null, ...q[1].map((o, j) => h(Chip, { key: j, label: o[0], on: ans[i] === j, onPress: () => setAns({ ...ans, [i]: j }) }))))),
    done ? h(View, null, h(Verdict, { lvl, score: Math.min(99, pts * 11), title: VT[lvl], sub: undefined, ringLabel: ['OK', 'Slow', 'Hold', 'Stop'][lvl], ringSub: '' }), h(Card, null, h(Steps, { items: advice })), h(Row, null, h(Btn, { label: 'Start again', kind: 'ghost', onPress: () => setAns({}) }))) : null);
}

/* ---------------- supplier payment change / invoice (for businesses) ---------------- */
const INV = [
  ['The bank details are different from last time', 35, 'Payment redirection is the core of business email compromise.'], ['The request arrived only by email or chat', 12, ''],
  ['It is urgent or an unusual amount', 15, ''], ['The sender address or name is slightly different', 25, 'Check the full address, not just the display name.'],
  ['I was asked to keep it quiet or skip normal approval', 22, ''], ['I confirmed by phoning a number I already had on file', -45, 'This is the control that stops most invoice fraud.']
];
function InvoiceTool() {
  const [on, setOn] = useState([]); const [who, setWho] = useState(''); const [amt, setAmt] = useState('');
  const pos = on.filter(i => INV[i][1] > 0).map(i => INV[i][1]); const neg = on.some(i => INV[i][1] < 0);
  let score = combine(pos); if (neg) score = Math.max(0, score - 45); const lvl = lvOf(score);
  const note = 'PAYMENT CHANGE CHECK\nSupplier: ' + (who || '(not given)') + '\nAmount: ' + (amt || '(not given)') + '\nRisk flags: ' + (on.filter(i => INV[i][1] > 0).map(i => INV[i][0]).join('; ') || 'none') + '\nCall-back verified: ' + (neg ? 'yes' : 'NO') + '\nRisk score: ' + score + '/100\nChecked with HoldOn on ' + new Date().toISOString().slice(0, 10);
  return h(View, null,
    h(T, { k: 'p' }, 'Use this before paying any invoice or accepting new bank details. It takes a minute and creates a record for your files.'),
    h(Field, { value: who, onChangeText: setWho, placeholder: 'Supplier or person name', style: { marginTop: 10 } }),
    h(Field, { value: amt, onChangeText: setAmt, placeholder: 'Amount', style: { marginTop: 8 } }),
    ...INV.map((x, i) => h(Tick, { key: i, label: x[0], tone: x[1] < 0 ? 'ok' : 'danger', on: on.includes(i), onPress: () => setOn(on.includes(i) ? on.filter(k => k !== i) : [...on, i]) })),
    on.length ? h(View, null, h(Verdict, { lvl, score, title: lvl >= 2 ? 'Hold this payment' : lvl === 1 ? 'Verify before paying' : 'Looks fine to proceed', sub: neg ? 'The call-back check lowers the risk a lot.' : 'Phone the supplier on a number you already have before paying.' }),
      h(Card, null, h(T, { k: 'h2' }, 'Company rule that stops this fraud'), h(Steps, { items: ['Never change bank details from an email or chat alone.', 'Call the supplier on the number already in your records.', 'Two people approve any new account or large payment.', 'Pay only to the account name that matches the supplier.'] })),
      h(Row, null, h(Btn, { label: 'Copy record', kind: 'ghost', onPress: () => Clipboard.setStringAsync(note).catch(() => {}) }), h(Btn, { label: 'Share record', kind: 'ghost', onPress: () => shareText(note) }))) : null);
}

/* ---------------- lookalike domain monitor (for businesses) ---------------- */
function DomainTool() {
  const [d, setD] = useState(''); const [rows, setRows] = useState(null); const [busy, setBusy] = useState(false);
  const run = async () => {
    const list = lookalikes(d); if (!list.length) { setRows([]); return; }
    setBusy(true); setRows(null);
    const live = await pool(list, 6, x => resolves(x));
    const hits = list.map((x, i) => ({ x, live: live[i] })).filter(r => r.live);
    const ages = await pool(hits.slice(0, 12), 4, r => ageDays(r.x));
    hits.slice(0, 12).forEach((r, i) => { r.age = ages[i]; });
    setRows({ total: list.length, hits, offline: live.every(v => v === null) }); setBusy(false);
  };
  return h(View, null,
    h(T, { k: 'p' }, 'Criminals register domains that look like yours to trick your customers and staff. Enter your domain to see which lookalikes are already live.'),
    h(Field, { value: d, onChangeText: setD, placeholder: 'yourcompany.com', autoCapitalize: 'none', keyboardType: 'url', style: { marginTop: 10 } }),
    h(Row, null, h(Btn, { label: busy ? 'Checking\u2026' : 'Find lookalikes', onPress: run, disabled: busy })),
    h(T, { k: 'hint', style: { marginTop: 8 } }, 'Uses free public DNS lookups. Only the lookalike names are sent, never your data.'),
    rows && rows.offline ? h(Verdict, { lvl: 1, title: 'Could not reach the lookup service', sub: 'Check your internet connection and try again.' }) : null,
    rows && rows.hits ? h(View, null,
      h(Verdict, { lvl: rows.hits.length ? 2 : 0, title: rows.hits.length + ' of ' + rows.total + ' lookalikes are live', sub: rows.hits.length ? 'Not all are malicious, but each one could be used to impersonate you.' : 'None of the common lookalikes point to a website right now. Check again monthly.' }),
      rows.hits.length ? h(Card, null, ...rows.hits.map((r, i) => h(LinkRow, { key: i, title: r.x, note: r.age === undefined ? 'Registration date not checked' : r.age === null ? 'Registration date unavailable' : 'Registered ' + r.age + ' days ago' }))) : null,
      h(Card, null, h(T, { k: 'h2' }, 'What to do'), h(Steps, { items: ['Do not visit them. Check the address only.', 'Report the live ones to the registrar (find it with the ICANN lookup).', 'Tell your customers and staff which address is the real one.', 'Set up SPF, DKIM and DMARC on your email so others cannot send as you.', 'Register the most obvious variants yourself.'] }),
        h(LinkRow, { title: 'ICANN domain lookup (find the registrar)', url: 'https://lookup.icann.org' }), h(LinkRow, { title: LINKS.netcraft.t, url: LINKS.netcraft.u }))) : null);
}

/* ---------------- verify a person or business ---------------- */
function PersonTool({ region }) {
  const [k, setK] = useState('person'); const reg = REGISTRY[region] || REGISTRY.GL;
  const S = {
    person: ['Reverse-search their profile photo. Stolen photos appear on other names.', 'Ask for a live video call. Ask them to turn their head and hold a hand in front of their face. Deepfakes often glitch.', 'Ask a question only the real person would know, or use your family code word.', 'Check the account age and followers. New accounts with few posts are suspicious.', 'Never send money to someone you have not met.'],
    business: ['Search the business name with the word "scam" and "reviews".', 'Find it in the official company register for your country.', 'Compare the phone, address and website across sources. Fakes copy branding but not history.', 'Check how old the website is (use the deeper link check).', 'Pay by card or on delivery so you have recourse.'],
    seller: ['Prefer pay on delivery or meeting in a public place.', 'Ask for a live video of the exact item with today\'s date written on paper.', 'Check the seller\'s other listings and reviews.', 'Be careful if the price is far below market.', 'Never pay a "reservation" fee to a personal account.'],
    recruiter: ['Find the recruiter on the company\'s official site or LinkedIn page.', 'Email HR using the address on the official website.', 'Real recruiters use company email, not free email.', 'Do not send ID, BVN or bank details before a signed contract.', 'Real jobs never charge for training, kits or medicals.']
  }[k];
  return h(View, null,
    h(Row, null, ...[['person', 'A person'], ['business', 'A business'], ['seller', 'An online seller'], ['recruiter', 'A recruiter']].map(([x, l]) => h(Chip, { key: x, label: l, on: k === x, onPress: () => setK(x) }))),
    h(Card, null, h(Steps, { items: S })),
    h(Card, null, h(T, { k: 'h2' }, 'Tools'), h(LinkRow, { title: 'Google Lens (reverse image search)', url: 'https://lens.google.com' }), h(LinkRow, { title: 'TinEye (reverse image search)', url: 'https://tineye.com' }), ...reg.map((x, i) => h(LinkRow, { key: i, title: x[0], url: x[1] }))),
    h(T, { k: 'hint', style: { marginTop: 10 } }, 'A photo, phone number or ID document alone never proves someone is trustworthy.'));
}

/* ---------------- crypto addresses and approvals ---------------- */
const FMT = a => /^0x[a-fA-F0-9]{40}$/.test(a) ? 'Ethereum-style (EVM) address' : /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/.test(a) ? 'Bitcoin address' : /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a) ? 'Tron (USDT-TRC20) address' : null;
const lookAlikeAddr = (a, b) => { if (a.toLowerCase() === b.toLowerCase()) return false; const A = a.replace(/^0x/i, '').toLowerCase(), B = b.replace(/^0x/i, '').toLowerCase(); return A.slice(0, 4) === B.slice(0, 4) && A.slice(-4) === B.slice(-4); };
function CryptoTool() {
  const [saved, setSaved] = useStore('addr', []); const [a, setA] = useState(''); const [label, setLabel] = useState(''); const [res, setRes] = useState(null);
  const run = () => {
    const v = a.trim(); if (!v) return; const fmt = FMT(v);
    const exact = saved.find(s => s.a.toLowerCase() === v.toLowerCase()); const twin = saved.find(s => lookAlikeAddr(s.a, v));
    setRes({ fmt, exact, twin });
  };
  return h(View, null,
    h(T, { k: 'p' }, 'Address poisoning: criminals send tiny transfers from addresses that look like ones you use, hoping you copy the wrong one from your history. Save addresses you trust and check every new one.'),
    h(Field, { value: a, onChangeText: setA, placeholder: 'Paste the address you are about to send to', autoCapitalize: 'none', style: { marginTop: 10 } }),
    h(Row, null, h(Btn, { label: 'Check address', onPress: run })),
    res ? h(View, null,
      res.twin ? h(Verdict, { lvl: 3, title: 'Possible address poisoning', sub: 'This address starts and ends like your saved "' + res.twin.l + '" but is different in the middle. Do not send. Re-copy from a source you trust.' })
        : res.exact ? h(Verdict, { lvl: 0, title: 'Matches your saved address', sub: res.exact.l })
        : h(Verdict, { lvl: res.fmt ? 1 : 2, title: res.fmt ? 'New address' : 'Not a recognised address format', sub: res.fmt ? res.fmt + '. Send a small test amount first and confirm with the receiver by another channel.' : 'Double-check every character.' }),
      !res.exact && !res.twin && res.fmt ? h(View, null, h(Field, { value: label, onChangeText: setLabel, placeholder: 'Name to save it as', style: { marginTop: 10 } }), h(Row, null, h(Btn, { label: 'Save as trusted', kind: 'ghost', onPress: () => { if (label.trim()) setSaved([{ l: label.trim(), a: a.trim() }, ...saved]); } }))) : null) : null,
    saved.length ? h(Card, null, h(T, { k: 'h2' }, 'Saved addresses'), ...saved.map((s, i) => h(LinkRow, { key: i, title: s.l, note: s.a }))) : null,
    h(Card, null, h(T, { k: 'h2' }, 'Wallet safety rules'), h(Bullets, { items: ['Never type your recovery phrase into any website or chat. Nobody legitimate asks for it.', 'Before you sign, read what you are approving. "Approve all" or "unlimited" lets a contract drain that token.', 'Use a separate wallet with small funds for airdrops and new apps.', 'Revoke old approvals regularly with a trusted approvals tool.', '"Recovery services" that ask for a fee are a second scam targeting past victims.'] })));
}

module.exports.OfferTool = OfferTool;
module.exports.PayTool = PayTool;
module.exports.InvoiceTool = InvoiceTool;
module.exports.DomainTool = DomainTool;
module.exports.PersonTool = PersonTool;
module.exports.CryptoTool = CryptoTool;
module.exports.lookAlikeAddr = lookAlikeAddr;
module.exports.__esModule = true;
