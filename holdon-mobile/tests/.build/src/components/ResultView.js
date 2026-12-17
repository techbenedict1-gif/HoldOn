const React = (require('react').default || require('react'));
const { View, Text } = require('react-native');
const { useRouter } = require('expo-router');
const { Card, T, Btn, Row, Verdict, Hit, Bullets, Steps, LinkRow, shareText } = require('./ui');
const { useTheme, lvOf } = require('../lib/theme');
const { STAGES, FAM_TO_CLASS, explain } = require('../lib/analyze');
const { PLAYS, GENERIC_PLAY, LINKS, HOW, AGENCIES } = require('../lib/help');
const { useStore } = require('../lib/store');
const { ready, reportScam, takedown } = require('../lib/cloud');
const Crypto = require('expo-crypto');
const { buildEvidencePack, evidenceText } = require('../lib/evidence');

const h = React.createElement;
const TITLES = ['Nothing obvious found', 'A few warning signs', 'Suspicious. Verify before you act', 'Likely a scam. Do not reply, pay or click'];
const SUBS = ['No common scam tricks matched. That does not guarantee it is safe.', 'Some tricks scammers use are present. Slow down and verify.', 'The pattern or the wording looks like known scams. Check through an official channel first.', 'This matches how scammers get people to lose money.'];

function nextSteps(r) {
  if (r.score < 15) return ['A clean result does not prove safety. If it asks for money, a code or a login, confirm through the official app or a number you find yourself.'];
  const s = ['Do not reply, tap links or call numbers inside the message.'];
  const id = i => r.hits.some(x => x.r.id === i);
  if (id('cred') || id('cred2')) s.push('Never share OTPs, PINs, passwords or recovery phrases. No real organisation asks for them.');
  if (r.hits.some(x => x.r.k === 'payment' || x.r.k === 'advance')) s.push('Do not pay. Real prizes, jobs and refunds never charge you first or ask for gift cards or crypto.');
  if (id('rem')) s.push('Do not install any app or let anyone control your phone.');
  if (id('fam')) s.push('Call the real person on the number you already have, or ask for your family code word.');
  if (r.links.length) s.push('If it might be real, open the official app or type the website address yourself.');
  s.push('Block the sender, then report it using the options below.');
  return s;
}

/** Shows the verdict, the reasons, what to do, how to end the scam, and where to get help. */
function ResultView({ r, region }) {
  const c = useTheme(); const router = useRouter();
  const [block, setBlock] = useStore('block', []); const [org] = useStore('org', null); const [fb, setFb] = useStore('feedback', []); const [cloud] = useStore('cloud', { on: false, base: '', key: '' }); const [sent, setSent] = React.useState(false);
  const saveFb = y => { setFb([{ y, x: r.text, t: Date.now() }, ...fb].slice(0, 200)); setSent(true); if (ready(cloud) && r.text) reportScam(cloud, { text: r.text, label: y === 'legit' ? 'safe' : 'scam' }).catch(() => {}); };
  const verify = r.state === 'verify'; const drivers = React.useMemo(() => (r.hits && r.hits.length ? explain(r) : []), [r]);
  const fam = r.alarm !== false ? r.family : null; const play = (fam && PLAYS[fam.n]) || GENERIC_PLAY;
  const lvl = r.lvl !== undefined ? r.lvl : lvOf(r.score);
  const bad = r.alarm !== undefined ? r.alarm : r.score >= 40;
  const addBlocks = () => {
    const add = [];
    r.links.forEach(l => { if (l.host && !l.official) add.push({ k: 'domain', v: l.host, d: Date.now() }); });
    r.phones.forEach(p => add.push({ k: 'phone', v: p.digits, d: Date.now() }));
    setBlock(cur => { const have = new Set(cur.map(x => x.k + x.v)); return [...add.filter(x => !have.has(x.k + x.v)), ...cur]; });
  };
  const agencies = (AGENCIES[region] || AGENCIES.GL).slice(0, 4);
  return h(View, null,
    h(Verdict, { lvl, score: r.score, title: verify ? 'Can\'t tell from the message alone' : TITLES[lvl], sub: verify ? 'Honest people send messages like this, and so do scammers. Check who you are dealing with before you pay or share anything.' : SUBS[lvl] }),
    verify ? h(Card, { accent: c.amber }, h(T, { k: 'h2' }, 'How to check safely'), h(Steps, { items: ['Pay on delivery, by card, or through the platform when you can, not by direct transfer to a stranger.', 'Look the person or business up yourself: their page, reviews, a number you find independently.', 'Ask for a video call or a live photo of the item. Real sellers and employers do not mind.', 'Never pay a deposit, fee or "release" charge to get a job, loan or prize.', 'If anything feels pushy, slow down and ask someone you trust.'] }), h(T, { k: 'hint', style: { marginTop: 8 } }, 'HoldOn is not accusing anyone. Many honest sellers, friends and employers write like this.')) : null,
    drivers.length ? h(Card, null, h(T, { k: 'h2' }, 'What drove this result'), ...drivers.map((d, i) => h(View, { key: i, style: { marginTop: 8 } }, h(T, { k: 'p' }, d.label), h(View, { style: { height: 8, borderRadius: 4, backgroundColor: c.line, marginTop: 4, overflow: 'hidden' } }, h(View, { style: { height: 8, width: Math.min(100, d.delta * 1.5) + '%', backgroundColor: c.tide } })))), h(T, { k: 'hint', style: { marginTop: 8 } }, 'Bars show how much the score drops if that clue is removed. If a clue is wrong, tell us below.')) : null,
    r.confidence ? h(T, { k: 'hint', style: { marginTop: 6 } }, 'How sure we are: ' + r.confidence.level + '. ' + (r.confidence.level === 'low' ? 'The signals disagree, so treat this as a prompt to check, not a verdict.' : r.confidence.level === 'medium' ? 'Some signals agree. Check through an official channel if money or codes are involved.' : 'Several independent signals agree.')) : null,
    r.ml ? h(T, { k: 'hint', style: { marginTop: 6 } }, 'Rules scored ' + r.rulesScore + '. Trained model scored ' + Math.round(r.ml.scam * 100) + '. Final score uses both.') : null,
    fam ? h(Card, { accent: c.amber },
      h(T, { k: 'hint' }, 'LOOKS LIKE'), h(T, { k: 'big', style: { marginTop: 2 } }, fam.n),
      h(View, { style: { flexDirection: 'row', gap: 4, marginTop: 12 } }, ...STAGES.map((s, i) => h(View, { key: s, style: { flex: 1, alignItems: 'center' } },
        h(View, { style: { height: 8, borderRadius: 4, alignSelf: 'stretch', backgroundColor: i < r.stage ? c.amber : i === r.stage ? c.siren : c.line } }),
        h(Text, { style: { fontSize: 11, marginTop: 4, fontWeight: '700', color: i === r.stage ? c.siren : c.mute } }, s)))),
      h(T, { k: 'p', style: { marginTop: 10 } }, h(Text, { style: { fontWeight: '700' } }, 'What usually comes next: '), fam.next),
      h(T, { k: 'p', style: { marginTop: 6 } }, h(Text, { style: { fontWeight: '700' } }, 'How to verify: '), fam.verify)) : null,
    (r.tactics && (r.tactics.asks.length || r.tactics.levers.length)) ? h(Card, null, h(T, { k: 'h2' }, 'The pattern behind it'), h(T, { k: 'hint', style: { marginTop: 2 } }, 'Stories change. The goal never does: scammers must pressure you and then take something you cannot get back.'),
      r.tactics.asks.length ? h(View, null, h(T, { k: 'b', style: { marginTop: 8 } }, 'What they want from you'), h(Bullets, { items: r.tactics.asks.map(a => a.t) })) : null,
      r.tactics.levers.length ? h(View, null, h(T, { k: 'b', style: { marginTop: 8 } }, 'How they pressure you'), h(Bullets, { items: r.tactics.levers.map(l => l.t) })) : null) : null,
    r.cloud && r.cloud.length ? h(Card, { accent: c.siren }, h(T, { k: 'h2' }, 'Community reports'), ...r.cloud.map((o, i) => h(T, { key: i, k: 'p', style: { marginTop: 4 } }, o.v + (o.v.startsWith('+') ? ' appeared in scam reports from ' : ' was reported as part of a scam by ') + o.n + ' ' + (o.n === 1 ? 'person' : 'people') + '.' + (o.v.startsWith('+') ? ' Scammers often fake phone numbers, so the real owner of this number may be innocent.' : '')))) : null,
    r.hits.length ? h(View, null, h(T, { k: 'h2', style: { marginTop: 18 } }, verify ? 'What we noticed' : 'Why this looks suspicious'), ...r.hits.slice(0, 7).map((x, i) => h(Hit, { key: x.r.id + i, chip: x.r.t, quote: x.match, why: x.r.why, high: x.r.w >= 0.4 }))) : null,
    r.links.length ? h(View, null, h(T, { k: 'h2', style: { marginTop: 18 } }, 'Links in this message'),
      h(Card, { style: { marginTop: 8, paddingVertical: 6 } }, ...r.links.map((l, i) => h(View, { key: i, style: { paddingVertical: 8 } }, h(T, { k: 'b' }, (l.sub || '') + l.reg), ...(l.flags.length ? l.flags.slice(0, 3).map((f, j) => h(T, { key: j, k: 'hint' }, '\u2022 ' + f.text)) : [h(T, { key: 'n', k: 'hint' }, 'Nothing odd in the address itself. New scam sites can look clean.')]))))) : null,
    r.phones.length ? h(View, null, h(T, { k: 'h2', style: { marginTop: 18 } }, 'Phone numbers in this message'),
      h(Card, { style: { marginTop: 8, paddingVertical: 6 } }, ...r.phones.map((p, i) => h(View, { key: i, style: { paddingVertical: 8 } }, h(T, { k: 'b' }, '+' + p.digits + (p.country ? '  (' + p.country + ')' : '')), ...p.flags.map((f, j) => h(T, { key: j, k: 'hint' }, '\u2022 ' + f.text)))))) : null,
    h(T, { k: 'h2', style: { marginTop: 18 } }, 'What to do now'), h(Steps, { items: nextSteps(r) }),
    bad ? h(Card, null,
      h(T, { k: 'h2' }, 'End this scam on your terms'),
      h(T, { k: 'hint', style: { marginTop: 4 } }, 'Why it works: ' + play.why),
      h(Steps, { items: play.end }),
      h(T, { k: 'hint', style: { marginTop: 10 } }, 'Do not argue with or threaten the sender. It tells them your number is live and can put you at risk. Silence, blocking and reporting is what actually shuts them down.')) : null,
    bad ? h(Card, null, h(T, { k: 'h2' }, 'Get help and report it'),
      org && org.name ? h(LinkRow, { title: org.name + ' security contact', note: [org.itPhone, org.itEmail].filter(Boolean).join('  |  ') || 'Tell your IT or security team now.', url: org.itPhone ? 'tel:' + org.itPhone.replace(/\s/g, '') : org.itEmail ? 'mailto:' + org.itEmail : null }) : null,
      ...play.rep.map(k => h(LinkRow, { key: k, title: LINKS[k].t, url: LINKS[k].u })),
      ...play.how.map(k => h(LinkRow, { key: k, title: HOW[k].split(':')[0], note: HOW[k].split(':').slice(1).join(':').trim() })),
      ...agencies.map((a, i) => h(LinkRow, { key: 'a' + i, title: a[0], note: a[1], url: a[2] })),
      h(T, { k: 'hint', style: { marginTop: 8 } }, 'Numbers and websites change. Confirm on the official site before you call.')) : null,
    h(Card, null, h(T, { k: 'b' }, 'Was this right? Think it is a mistake?'), sent ? h(T, { k: 'hint', style: { marginTop: 4 } }, 'Thanks. Saved on this phone. Wrong alarms are the most important thing to fix, and nothing about you personally is recorded.')
      : h(Row, null, h(Btn, { label: 'It was a scam', kind: 'ghost', onPress: () => saveFb((fam && FAM_TO_CLASS[fam.n]) || (r.ml && r.ml.top) || 'bank') }), h(Btn, { label: 'It was safe (this is a mistake)', kind: 'ghost', onPress: () => saveFb('legit') }))),
    bad ? h(Card, null, h(T, { k: 'h2' }, 'Capture the evidence'), h(T, { k: 'hint', style: { marginTop: 2 } }, 'Keep proof for your bank, the police or a regulator. Personal details are removed, and the original message stays on your phone.'),
      h(Row, null, h(Btn, { label: 'Save evidence pack', onPress: async () => { const pack = await buildEvidencePack({ result: r, text: r.text, region, sha: x => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, x) }); shareText(evidenceText(pack)); } }),
        ready(cloud) && r.links.length ? h(Btn, { label: 'Prepare takedown report', kind: 'ghost', onPress: async () => { try { const t = await takedown(cloud, r.links[0].reg || r.links[0].host, { summary: 'This site was used in a scam message.', reasons: r.hits.slice(0, 3).map(x => x.r.why) }); shareText((t.reports || []).map(x => 'To: ' + (x.to || '(abuse contact not found)') + '\nSubject: ' + x.subject + '\n\n' + x.body).join('\n\n----\n\n') || 'No abuse contacts were found. Use the report links in the Get help card.'); } catch (e) {} } }) : null)) : null,
    h(Row, null,
      h(Btn, { label: 'Warn someone', kind: 'ghost', onPress: () => shareText('Scam warning: a message like this is going around' + (fam ? ' (' + fam.n + ')' : '') + '. Do not reply, pay or click. Check suspicious messages with HoldOn before you act.') }),
      (r.links.length || r.phones.length) ? h(Btn, { label: 'Block these', kind: 'ghost', onPress: addBlocks }) : null,
      bad ? h(Btn, { label: 'It happened to me', kind: 'danger', onPress: () => router.push('/rescue') }) : null));
}

module.exports.nextSteps = nextSteps;
module.exports.ResultView = ResultView;
module.exports.__esModule = true;
