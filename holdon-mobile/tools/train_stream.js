/* Final training run on millions of synthetic examples, streamed (no memory limit).
   node tools/train_stream.js --n 1200000 --epochs 2   (writes src/lib/model.json) */
const fs = require('fs'), path = require('path');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const { make, FAMS, setSeed } = require('./corpus_v3.js'); const { train, LIB } = require('./trainlib.js');
const N = +arg('n', 1200000), EP = +arg('epochs', 2); const extra = arg('extra', null); const real = extra ? require('fs').readFileSync(extra, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
const synth = make({ part: 'all' }); let ri = 0; const sampleFn = () => (real.length && Math.random() < 0.3 ? real[ri++ % real.length] : synth()); // real data, when you have it, is mixed in at 30%
const model = train({ sampleFn, classes: ['legit', ...FAMS], n: N, epochs: EP, setSeed, seeds: e => 1000 + e * 7919, log: console.log });
fs.writeFileSync(path.join(__dirname, LIB + '/model.json'), JSON.stringify(model)); console.log('trained on', model.n.toLocaleString(), 'examples; model', (JSON.stringify(model).length / 1024).toFixed(0), 'KB');
