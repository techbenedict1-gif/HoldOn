/* Train on 100 million (or a billion) examples across all your CPU cores, with checkpoints so a crash or reboot never loses progress.
     node tools/train_parallel.js --n 100000000 --workers 8 --round 2000000 [--resume] [--out src/lib/model.json]
   Each round every worker trains on its own endless stream of fresh examples, starting from the shared weights; the master averages the weights and repeats
   (local SGD with parameter averaging). Expect about 12,000 examples per second per core. 100 million on 8 cores is roughly 20 minutes. Remember the scaling
   experiment (node tools/scaling.js): synthetic data stops helping early, so spend the time on real data once you have it. */
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const LIB = fs.existsSync(path.join(__dirname, '../src/lib/ml.js')) ? '../src/lib' : '../overlay/src/lib'; const CK = path.join(__dirname, '../data/ckpt');
const { make, FAMS, setSeed } = require('./corpus_v3.js'), { train } = require('./trainlib.js'); const classes = ['legit', ...FAMS];
if (process.argv.includes('--worker')) {
  const [, , , wfile, seed, count, seen0, totalAll, out] = process.argv; const st = JSON.parse(fs.readFileSync(wfile, 'utf8')); const real = arg('extra', null);
  setSeed(+seed); const synth = make({ part: 'all' }); const extra = real ? fs.readFileSync(real, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []; let ri = +seed;
  const m = train({ sampleFn: () => (extra.length && Math.random() < 0.3 ? extra[ri++ % extra.length] : synth()), classes, n: +count, epochs: 1, init: st, seen0: +seen0, totalAll: +totalAll, raw: true, lr0: 0.5 });
  fs.writeFileSync(out, JSON.stringify({ w: Array.from(m.w), b: Array.from(m.b) })); process.exit(0);
}
(async () => {
  const N = +arg('n', 100000000), W = +arg('workers', require('os').cpus().length), R = +arg('round', 2000000), perRound = R * W; fs.mkdirSync(CK, { recursive: true });
  const { DIM } = require(LIB + '/ml.js'); let state = { w: new Array(classes.length * DIM).fill(0), b: new Array(classes.length).fill(0) }, done = 0, round = 0;
  if (process.argv.includes('--resume') && fs.existsSync(CK + '/state.json')) { const c = JSON.parse(fs.readFileSync(CK + '/state.json', 'utf8')); state = { w: c.w, b: c.b }; done = c.done; round = c.round; console.log('resuming at', done.toLocaleString(), 'examples'); }
  const t0 = Date.now();
  while (done < N) {
    const per = Math.min(R, Math.ceil((N - done) / W)); fs.writeFileSync(CK + '/shared.json', JSON.stringify(state));
    const outs = await Promise.all(Array.from({ length: W }, (_, k) => new Promise((ok, bad) => { const o = CK + '/w' + k + '.json'; const c = fork(__filename, ['--worker', CK + '/shared.json', String(7000 + round * 131 + k * 17), String(per), String(done), String(N), o, ...(arg('extra', null) ? ['--extra', arg('extra')] : [])], { stdio: 'inherit' }); c.on('exit', code => (code === 0 ? ok(o) : bad(new Error('worker failed')))); })));
    const ws = outs.map(f => JSON.parse(fs.readFileSync(f, 'utf8'))); state.w = state.w.map((_, i) => ws.reduce((a, x) => a + x.w[i], 0) / ws.length); state.b = state.b.map((_, i) => ws.reduce((a, x) => a + x.b[i], 0) / ws.length);
    done += per * W; round++; fs.writeFileSync(CK + '/state.json', JSON.stringify({ ...state, done, round })); console.log(`round ${round}: ${done.toLocaleString()} / ${N.toLocaleString()} examples, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  const r2 = x => Math.round(x * 100) / 100; const model = { v: 3, trained: new Date().toISOString().slice(0, 10), n: done, classes, b: state.b.map(r2), w: state.w.map(r2) };
  const out = arg('out', path.join(__dirname, LIB + '/model.json')); fs.writeFileSync(out, JSON.stringify(model)); console.log('saved', out, 'trained on', done.toLocaleString(), 'examples');
})().catch(e => { console.error(e); process.exit(1); });
