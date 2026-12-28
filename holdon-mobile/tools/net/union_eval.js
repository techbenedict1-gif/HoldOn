// Per-message union / intersection of V1 (shipped net) and a candidate net, through full assess(). Usage: node tools/net/union_eval.js <cand.json> <enron.csv>
const path = require('path'), fs = require('fs'); const root = path.join(__dirname, '../..');
const detectPath = require.resolve(path.join(root, 'overlay/src/lib/detect')), netKey = require.resolve(path.join(root, 'overlay/src/lib/net.json'));
const load = cand => { for (const k of Object.keys(require.cache)) if (k.startsWith(path.join(root, 'overlay/src/lib')) && !k.includes('/lang/')) delete require.cache[k]; if (cand) require.cache[netKey] = { id: netKey, filename: netKey, loaded: true, exports: JSON.parse(fs.readFileSync(cand, 'utf8')) }; return require(detectPath); };
const al = v => v.alarm || v.state === 'scam' || v.state === 'warn';
// reuse set construction from eval_candidate by capturing its `sets` via a stub: re-evaluate in-process
const src = fs.readFileSync(path.join(__dirname, 'eval_candidate.js'), 'utf8'); const upto = src.split('const rows = Object.entries(sets)')[0].replace(/^if \(netPath !== 'current'\)[^\n]*\n/m, '').replace("const detect = require(path.join(root, 'overlay/src/lib/detect'));", '').replace("const netPath = process.argv[2], enronCsv = process.argv[3];", "const netPath = 'current', enronCsv = process.argv[3];");
const body = upto.replace("const path = require('path'), fs = require('fs'), crypto = require('crypto'); const root = path.join(__dirname, '../..');", "const crypto = require('crypto'); const root = path.join(__dirname, '../..');");
const sets = new Function('require', 'process', '__dirname', 'path', 'fs', body + '; return sets;')(require, process, __dirname, path, fs);
const v1 = load(null); const dec1 = {}; for (const [k, [kind, arr]] of Object.entries(sets)) dec1[k] = arr.map(t => al(v1.assess(t)));
const c = load(process.argv[2]); const out = [];
for (const [k, [kind, arr]] of Object.entries(sets)) { const dc = arr.map(t => al(c.assess(t))); const n = arr.length; const f = fn => arr.reduce((a, _, i) => a + (fn(dec1[k][i], dc[i]) ? 1 : 0), 0) / n; out.push({ set: k, kind, n, V1: +f(a => a).toFixed(3), cand: +f((a, b) => b).toFixed(3), union: +f((a, b) => a || b).toFixed(3), both: +f((a, b) => a && b).toFixed(3) }); }
console.table(out); fs.writeFileSync('/tmp/union_eval.json', JSON.stringify(out));
