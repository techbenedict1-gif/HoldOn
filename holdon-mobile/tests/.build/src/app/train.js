const React = (require('react').default || require('react')); const { useState, useEffect } = require('react');
const { View } = require('react-native');
const Crypto = require('expo-crypto');
const Clipboard = require('expo-clipboard');
const { Screen, Seg, Card, T, Btn, Row, Chip, Verdict, Bullets, shareText } = require('../components/ui');
const QUIZ = (require('../lib/data/quiz.json').default || require('../lib/data/quiz.json'));
const SIM = (require('../lib/data/sim.json').default || require('../lib/data/sim.json'));
const BOOK = (require('../lib/data/book.json').default || require('../lib/data/book.json'));
const TIPS = (require('../lib/data/tips.json').default || require('../lib/data/tips.json'));
const { useRegion } = require('../lib/hooks');
const { useStore } = require('../lib/store');
const { money } = require('../lib/region');
const { useTheme } = require('../lib/theme');

const h = React.createElement;
const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

function Quiz() {
  const [st, setSt] = useState({ i: -1, s: 0, conf: 6, order: [], ans: null });
  if (st.i < 0) return h(Card, null, h(T, { k: 'h2' }, 'How good are you at spotting scams?'), h(T, { k: 'hint', style: { marginTop: 4 } }, '73% of adults say they can spot a scam, yet 23% lost money. How many of 9 will you get right?'),
    h(Row, null, ...[3, 4, 5, 6, 7, 8, 9].map(n => h(Chip, { key: n, label: String(n), on: st.conf === n, onPress: () => setSt({ ...st, conf: n }) }))),
    h(Row, null, h(Btn, { label: 'Start', onPress: () => setSt({ ...st, i: 0, s: 0, ans: null, order: shuffle(QUIZ.map((_, i) => i)) }) })));
  if (st.i >= QUIZ.length) return h(Card, null, h(T, { k: 'big' }, 'You got ' + st.s + ' of ' + QUIZ.length), h(T, { k: 'p', style: { marginTop: 8 } }, 'You predicted ' + st.conf + '. ' + (st.conf > st.s ? 'That gap between confidence and reality is exactly how scammers win. Slow down on anything with money, a code or a deadline.' : 'Good calibration. Stay careful when you are tired or stressed, which is when scammers strike.')),
    h(Row, null, h(Btn, { label: 'Play again', onPress: () => setSt({ ...st, i: -1 }) }), h(Btn, { label: 'Challenge a friend', kind: 'ghost', onPress: () => shareText('I got ' + st.s + '/' + QUIZ.length + ' on the HoldOn scam-spotting quiz. Can you beat me?') })));
  const q = QUIZ[st.order[st.i]]; const done = st.ans !== null; const ok = done && (st.ans === 'scam') === q.a;
  return h(Card, null, h(T, { k: 'hint' }, 'Message ' + (st.i + 1) + ' of ' + QUIZ.length), h(T, { k: 'hint', style: { fontWeight: '700', marginTop: 6 } }, q.f), h(View, { style: { padding: 14, borderRadius: 16, marginTop: 8, backgroundColor: '#8884' } }, h(T, { k: 'p' }, q.m)),
    !done ? h(Row, null, h(Btn, { label: 'Scam', kind: 'danger', style: { flex: 1 }, onPress: () => setSt({ ...st, ans: 'scam', s: st.s + (q.a ? 1 : 0) }) }), h(Btn, { label: 'Looks real', style: { flex: 1 }, onPress: () => setSt({ ...st, ans: 'real', s: st.s + (!q.a ? 1 : 0) }) }))
      : h(View, null, h(Verdict, { lvl: ok ? 0 : 3, title: (ok ? 'Correct. ' : 'Not quite. ') + (q.a ? 'It is a scam.' : 'It looks genuine.'), sub: q.w }), h(Row, null, h(Btn, { label: st.i === QUIZ.length - 1 ? 'See result' : 'Next', onPress: () => setSt({ ...st, i: st.i + 1, ans: null }) }))));
}

function Sim({ region }) {
  const [stat, setStat] = useStore('simstat', { p: 0, s: 0 }); const [cur, setCur] = useState(null);
  useEffect(() => {
    if (!cur || cur.counted) return;
    const nd = SIM[cur.i].nodes[cur.n];
    if (nd && nd.end) { setStat(x => ({ p: x.p + 1, s: x.s + (nd.end === 'win' || nd.end === 'part' ? 1 : 0) })); setCur(c => ({ ...c, counted: true })); }
  }, [cur]);
  if (!cur) return h(View, null, h(T, { k: 'hint' }, 'You are inside the scam. Your choices decide what happens. Played ' + stat.p + ', escaped ' + stat.s + '.'), ...SIM.map((s, i) => h(Card, { key: i }, h(T, { k: 'h2' }, s.n), h(T, { k: 'p' }, s.d), h(Row, null, h(Btn, { label: 'Play', onPress: () => setCur({ i, n: s.s, counted: false }) })))));
  const sc = SIM[cur.i]; const n = sc.nodes[cur.n];
  if (n.end) {
    const win = n.end === 'win', part = n.end === 'part';
    return h(View, null, h(Verdict, { lvl: win ? 0 : part ? 1 : 3, title: win ? 'You escaped' : part ? 'You stopped it, with a loss' : 'You lost ' + money('{' + n.loss + '}', region), sub: money(n.t, region) }),
      h(Card, null, h(T, { k: 'h2' }, 'Red flags you could spot'), h(Bullets, { items: n.fl }), h(T, { k: 'b', style: { marginTop: 10 } }, 'Lesson'), h(T, { k: 'p' }, n.ls)),
      h(Row, null, h(Btn, { label: 'Play again', onPress: () => setCur({ i: cur.i, n: sc.s, counted: false }) }), h(Btn, { label: 'Other scenarios', kind: 'ghost', onPress: () => setCur(null) })));
  }
  return h(Card, { style: { backgroundColor: '#12202A' } }, h(T, { k: 'hint', color: '#9AAEB8' }, n.f), h(View, { style: { padding: 14, borderRadius: 16, marginTop: 8, backgroundColor: '#FFFFFF22' } }, h(T, { k: 'p', color: '#FFFFFF' }, money(n.m, region))),
    ...n.ch.map((ch, i) => h(Btn, { key: i, label: money(ch[0], region), kind: 'ghost', style: { marginTop: 8, backgroundColor: '#FFFFFF' }, onPress: () => setCur({ ...cur, n: ch[1] }) })));
}

function Book() {
  const [open, setOpen] = useState(null);
  return h(View, null, ...BOOK.map((b, i) => h(Card, { key: i, style: { marginTop: 8, paddingVertical: 12 } }, h(Btn, { label: (open === i ? '\u2212  ' : '+  ') + b.n, kind: 'ghost', onPress: () => setOpen(open === i ? null : i), style: { alignItems: 'flex-start' } }),
    open === i ? h(View, null, h(T, { k: 'p', style: { fontStyle: 'italic', marginTop: 10 } }, b.l), h(T, { k: 'b', style: { marginTop: 8 } }, 'How it works'), h(T, { k: 'p' }, b.h), h(T, { k: 'b', style: { marginTop: 8 } }, 'Red flags'), h(Bullets, { items: b.f }), h(T, { k: 'b', style: { marginTop: 8 } }, 'Do this'), h(Bullets, { items: b.d })) : null)));
}

const W1 = ['Mango', 'Anchor', 'Violet', 'River', 'Cobalt', 'Ginger', 'Lantern', 'Pepper', 'Falcon', 'Maple', 'Ember', 'Orchid', 'Thunder', 'Coconut', 'Harbor', 'Saffron'];
const W2 = ['Bridge', 'Drum', 'Kite', 'Garden', 'Ladder', 'Compass', 'Button', 'Candle', 'Pillow', 'Mirror', 'Rocket', 'Basket', 'Window', 'Whistle', 'Turtle', 'Crayon'];
const newCode = () => { const b = Crypto.getRandomBytes(3); return W1[b[0] % 16] + ' ' + W2[b[1] % 16] + ' ' + (10 + (b[2] % 90)); };
function Family() {
  const c = useTheme(); const [code, setCode] = useStore('fam', null); const v = code || newCode();
  return h(View, null, h(Card, null, h(T, { k: 'h2' }, 'A secret word beats a cloned voice'), h(T, { k: 'p', style: { marginTop: 6 } }, 'Scammers can copy voices and fake numbers. Agree one code word with your family, in person. If someone calls asking for money or help, ask for it. No code, no money.'),
    h(View, { style: { backgroundColor: c.tideL, borderRadius: 14, padding: 16, marginTop: 12, alignItems: 'center' } }, h(T, { k: 'big' }, v)),
    h(Row, null, h(Btn, { label: 'New code', onPress: () => setCode(newCode()) }), h(Btn, { label: 'Save this one', kind: 'ghost', onPress: () => setCode(v) }), h(Btn, { label: 'Tell my family the idea', kind: 'ghost', onPress: () => shareText('Let us agree a family code word. If anyone calls or messages asking for money or urgent help, even if it sounds like me, ask for the code. If they cannot say it, hang up and call me on my usual number. We will choose the word in person.') })),
    h(T, { k: 'hint', style: { marginTop: 8 } }, 'Say the code face to face. Never send it in a message.')));
}
const wk = () => Math.floor(Date.now() / 604800000);
function Tip() {
  const [w, setW] = useStore('weekly', { w: 0, s: 0 }); const alive = w.w >= wk() - 1; const s = alive ? w.s : 0; const done = w.w === wk();
  return h(Card, null, h(T, { k: 'hint' }, 'TIP OF THE WEEK'), h(T, { k: 'big', style: { marginTop: 6 } }, TIPS[wk() % TIPS.length]), h(T, { k: 'hint', style: { marginTop: 10 } }, s + ' week' + (s === 1 ? '' : 's') + ' in a row'),
    h(Row, null, h(Btn, { label: done ? 'Done this week' : 'Weekly check: did anyone ask me for money or codes?', disabled: done, onPress: () => setW({ s: w.w === wk() - 1 ? w.s + 1 : 1, w: wk() }) })));
}

function TrainScreen() {
  const [region] = useRegion(); const [tab, setTab] = useState('quiz');
  return h(Screen, { title: 'Train your instincts', sub: 'Smart, careful people fall for scams because scammers target emotion in the moment. Two minutes of practice changes how you react.' },
    h(Seg, { items: [['quiz', 'Spot the scam'], ['sim', 'Simulator'], ['book', 'Playbook'], ['fam', 'Family code'], ['tip', 'This week']], value: tab, onChange: setTab }),
    tab === 'quiz' ? h(Quiz) : null, tab === 'sim' ? h(Sim, { region }) : null, tab === 'book' ? h(Book) : null, tab === 'fam' ? h(Family) : null, tab === 'tip' ? h(Tip) : null);
}

module.exports.default = TrainScreen;
module.exports.__esModule = true;
