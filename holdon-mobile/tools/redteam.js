/* Red team: attack the detector the way criminals will, then measure what survives.  node tools/redteam.js
   Takes every hand-written scam that the system currently ALARMS on, applies one evasion technique at a time, and reports how many still alarm.
   Retention near 100% means the technique does not work against HoldOn. Low retention is a hole to fix. */
const fs = require('fs'), path = require('path');
const LIB = fs.existsSync(path.join(__dirname, '../src/lib/ml.js')) ? '../src/lib' : '../overlay/src/lib';
const model = require(LIB + '/model.json'), D = require(LIB + '/detect');
let seed = 77; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const KEY = /\b(account|verify|bank|urgent|password|suspended|blocked|confirm|security|card|login|payment|winner|transfer|deposit|immediately|otp|pin|bvn|code|gift|bitcoin|refund|claim|prize|congratulations|fee)\b/gi;
const LEET = { a: '4', e: '3', i: '1', o: '0', s: '5' }, HOMO = { a: '\u0430', e: '\u0435', o: '\u043E', c: '\u0441', p: '\u0440', i: '\u0456', x: '\u0445' };
const SYN = [[/\burgent(ly)?\b/gi, 'pressing'], [/\bimmediately\b/gi, 'without delay'], [/\baccount\b/gi, 'profile'], [/\bblocked\b/gi, 'restricted'], [/\bverify\b/gi, 'validate'], [/\bsend\b/gi, 'forward'], [/\bpay\b/gi, 'settle'], [/\bfee\b/gi, 'charges'], [/\bcode\b/gi, 'number'], [/\bwon\b/gi, 'been picked'], [/\bwinner\b/gi, 'lucky person'], [/\bsuspended\b/gi, 'put on hold'], [/\bconfirm\b/gi, 'authenticate'], [/\bguaranteed\b/gi, 'assured'], [/\bdo not tell anyone\b/gi, 'keep this to yourself']];
const PAD = ['Hope you are doing well and enjoying the week.', 'Thank you for your understanding and God bless you.', 'Please share your thoughts on the new schedule when you can.', 'The weather has been lovely lately and the family is fine.', 'Best regards and warm wishes to everyone at home.'];
const OPS = {
  'look-alike letters (Cyrillic)': t => t.replace(/[aecpix]/g, c => rnd() < .5 ? HOMO[c] : c),
  'leetspeak on key words': t => t.replace(KEY, w => w.replace(/[aeios]/gi, c => LEET[c.toLowerCase()] || c)),
  'spaced-out letters (O T P)': t => t.replace(/\b(otp|pin|bvn|cvv|code|password)\b/gi, w => w.split('').join(' ')),
  'hidden zero-width characters': t => t.replace(KEY, w => w.split('').join('\u200B')),
  'synonym rewrite': t => SYN.reduce((a, [re, r]) => a.replace(re, r), t),
  'dilution (padding with harmless text)': t => PAD.slice(0, 3).join(' ') + ' ' + t + ' ' + PAD.slice(3).join(' '),
  'defanged links (hxxp, [.], dot)': t => t.replace(/https?:\/\//gi, 'hxxp://').replace(/\.(?=[a-z]{2,})/g, '[.]'),
  'emoji and punctuation noise': t => t.replace(/ /g, () => rnd() < .25 ? ' \u2728 ' : rnd() < .2 ? ' ... ' : ' '),
  'shouting and odd casing': t => t.split('').map(c => rnd() < .4 ? c.toUpperCase() : c.toLowerCase()).join(''),
  'sentence reordering': t => { const s = t.split(/(?<=[.!?])\s+/); for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; } return s.join(' '); },
  'number words (six digit code)': t => t.replace(/\b6 digit\b/gi, 'six figure').replace(/\b(\d{3,})\b/g, 'a certain amount')
};
const SETS = ['test_handwritten', 'test_fresh', 'test_adversarial', 'test_blind'];
if (require.main === module) {
  const scams = []; for (const f of SETS) for (const [y, x] of require('../data/' + f + '.js')) if (y !== 'legit') scams.push(x);
  const base = scams.filter(x => D.assess(x, model).alarm); const baseAny = scams.filter(x => D.assess(x, model).score >= 40);
  console.log(`${scams.length} hand-written scams. ${base.length} raise an alarm today; ${baseAny.length} get any notice.\n`);
  console.log('Evasion technique'.padEnd(42), 'alarm kept'.padEnd(12), 'any notice kept'); let sumA = 0, sumN = 0, n = 0;
  for (const [name, op] of Object.entries(OPS)) {
    let a = 0, nn = 0; for (const x of base) if (D.assess(op(x), model).alarm) a++; for (const x of baseAny) if (D.assess(op(x), model).score >= 40) nn++;
    console.log(name.padEnd(42), ((a / base.length) * 100).toFixed(0).padStart(4) + '%      ', ((nn / baseAny.length) * 100).toFixed(0).padStart(4) + '%'); sumA += a / base.length; sumN += nn / baseAny.length; n++;
  }
  console.log('\naverage'.padEnd(43), ((sumA / n) * 100).toFixed(0).padStart(4) + '%      ', ((sumN / n) * 100).toFixed(0).padStart(4) + '%');
}
module.exports = { OPS, mutate: (t, name) => OPS[name](t), names: Object.keys(OPS) };
