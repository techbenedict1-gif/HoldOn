/* Builds the training matrix: written messages (data/train/*.jsonl, weighted up, with light noise variants) plus synthetic examples.
   node tools/make_dataset.js [synthetic_count] */
const fs = require('fs'), path = require('path');
const { featurize } = require('../overlay/src/lib/net.js'), { normalizeText } = require('../overlay/src/lib/normalize.js');
const { make, setSeed } = require('./corpus_v3.js');
const N = +(process.argv[2] || 120000), dir = path.join(__dirname, '../data/train'), out = process.env.HOLDON_BUILD ? path.resolve(process.env.HOLDON_BUILD) : path.join(__dirname, '../data/build'); fs.mkdirSync(out, { recursive: true });
let seed = 99; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const noisy = x => { let s = x; if (rnd() < 0.5) s = s.toLowerCase(); if (rnd() < 0.3) s = s.replace(/[.,!]/g, ''); if (rnd() < 0.4) { const w = s.split(' '); if (w.length > 6) w.splice(Math.floor(rnd() * w.length), 1); s = w.join(' '); } if (rnd() < 0.3 && s.length > 20) { const i = Math.floor(rnd() * (s.length - 2)); s = s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2); } return s; };
const idx = [], ptr = [0], y = [], wt = [];
const add = (x, label, w) => { const f = featurize(normalizeText(x)); for (const i of f) idx.push(i); ptr.push(idx.length); y.push(label); wt.push(w); };
let written = 0;
for (const f of fs.readdirSync(dir)) for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(line), label = r.y === 'scam' ? 1 : 0; written++; add(r.x, label, 6); for (let k = 0; k < 6; k++) add(noisy(r.x), label, 3); }
// Honest-group messages (training wording only; the audit wording in slices.js is never used here) weighted like written text.
// Optional extra legitimate training text (candidate retrains only): HOLDON_EXTRA=dir of jsonl, HOLDON_EXTRA_W=weight
if (process.env.HOLDON_EXTRA) for (const f of fs.readdirSync(process.env.HOLDON_EXTRA)) for (const line of fs.readFileSync(path.join(process.env.HOLDON_EXTRA, f), 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(line); add(r.x, r.y === 'scam' ? 1 : 0, +(process.env.HOLDON_EXTRA_W || 3)); }
const SL = require('./slices.js'), core = require('./make_corpus.js'); core.setSeed(777);
for (const sl of SL) { const heavy = sl.id === 'friends' || sl.id === 'jobs'; for (let i = 0; i < (heavy ? 1200 : 250); i++) { const x = core.noise(core.fill(core.pick(sl.train))); add(i % 2 ? noisy(x) : x, 0, heavy ? 14 : 5); } }
setSeed(2024); const synth = make({ part: 'all' });
for (let i = 0; i < N; i++) { const s = synth(); add(s.x, s.y === 'legit' ? 0 : 1, written * 40 / N); }
fs.writeFileSync(out + '/idx.bin', Buffer.from(Int32Array.from(idx).buffer)); fs.writeFileSync(out + '/ptr.bin', Buffer.from(Int32Array.from(ptr).buffer));
fs.writeFileSync(out + '/y.bin', Buffer.from(Int8Array.from(y).buffer)); fs.writeFileSync(out + '/w.bin', Buffer.from(Float32Array.from(wt).buffer));
console.log('written messages', written, '| synthetic', N, '| rows', y.length);
