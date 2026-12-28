// Experiment: V1 alarm stays unless (evidence is model-only) AND (candidate formal-aware net says benign: p < t). Veto-only: can never raise an alarm.
// Usage: node tools/net/veto_experiment.js <candidate_net.json> <enron.csv>
const path = require('path'), fs = require('fs'), crypto = require('crypto'); const root = path.join(__dirname, '../..');
const detect = require(path.join(root, 'overlay/src/lib/detect')), { probability } = require(path.join(root, 'overlay/src/lib/net')); const CAND = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const al = v => v.alarm || v.state === 'scam' || v.state === 'warn'; const modelOnly = v => (v.evidence || []).length === 1 && v.evidence[0] === 'model';
const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(path.join(root, 'data/store/holdon_data.sqlite'), { readOnly: true });
const { grp } = require('../lib/split');
const sel = q => db.prepare(q).all().map(r => r.content); const jl = f => fs.readFileSync(path.join(root, f), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
const S = {}; const half = (arr, h) => arr.filter(t => (grp(t) % 2) === h);
const dev = jl('data/dev.jsonl'), sealed = jl('data/sealed.jsonl');
S.dev_scam = ['pos', dev.filter(x => x.y === 'scam').map(x => x.x), 'tune']; S.dev_legit = ['neg', dev.filter(x => x.y !== 'scam').map(x => x.x), 'tune'];
S.sealed_scam = ['pos', sealed.filter(x => x.y === 'scam').map(x => x.x), 'test']; S.sealed_legit = ['neg', sealed.filter(x => x.y !== 'scam').map(x => x.x), 'test'];
for (const l of ['pcm', 'yo', 'ig', 'ha']) S['tweets_' + l] = ['neg', sel(`SELECT content FROM records WHERE source='naijasenti' AND source_split='test' AND leakage_flag=0 AND duplicate_group IS NULL AND language='${l}'`), 'test'];
const ex = (l) => sel(`SELECT content FROM records WHERE source='exais_funaab' AND source_label='${l}'`).filter(t => grp(t) >= 60);
S.exais_ham_tune = ['neg', half(ex('HAM'), 0), 'tune']; S.exais_ham_test = ['neg', half(ex('HAM'), 1), 'test']; S.exais_spam_tune = ['pos', half(ex('SPAM'), 0), 'tune']; S.exais_spam_test = ['pos', half(ex('SPAM'), 1), 'test'];
const psy = sel("SELECT content FROM records WHERE source='psyscam_d2'").filter(t => grp(t) >= 60); S.psyscam_tune = ['pos', half(psy, 0), 'tune']; S.psyscam_test = ['pos', half(psy, 1), 'test'];
{ const seenG = new Set(); S.ncsu_test = ['pos', db.prepare("SELECT content, duplicate_group g FROM records WHERE source='ncsu_sms_gateways'").all().filter(r => { if (r.g) { if (seenG.has(r.g)) return false; seenG.add(r.g); } return grp(r.content) >= 60; }).map(r => r.content), 'test']; }
const src = fs.readFileSync(path.join(__dirname, '../data/probe_enron.js'), 'utf8'); const parseCSV = eval('(' + src.match(/function parseCSV[\s\S]*?\n/)[0].replace('function parseCSV', 'function') + ')');
const detok = s => s.replace(/ ([,.;:!?%)\]])/g, '$1').replace(/([(\[$]) /g, '$1').replace(/\s+/g, ' '); const rows = parseCSV(fs.readFileSync(process.argv[3], 'utf8')), H = rows[0]; const seen = new Set(), recs = [];
for (const r of rows.slice(1)) { if (r.length < H.length) continue; const t = detok(((r[1] || '') + '. ' + (r[2] || '')).replace(/\s+/g, ' ').trim()); if (t.length < 20) continue; const k = t.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 600); if (seen.has(k)) continue; seen.add(k); recs.push({ t, y: r[3] }); }
for (const L of [160, 600]) for (const lab of ['ham', 'spam']) { const all = recs.filter(x => x.y === lab && x.t.length >= L).map(x => [crypto.createHash('md5').update(x.t).digest('hex'), x.t.slice(0, L)]).sort(); const a = all.slice(0, 1000).map(x => x[1]); S[`enron_${lab}${L}_tune`] = [lab === 'ham' ? 'neg' : 'pos', a.filter((_, i) => i % 2 === 0), 'tune']; S[`enron_${lab}${L}_test`] = [lab === 'ham' ? 'neg' : 'pos', a.filter((_, i) => i % 2 === 1), 'test']; }
const pre = {}; for (const [k, [kind, arr, role]] of Object.entries(S)) pre[k] = arr.map(t => { const v = detect.assess(t); return { a: al(v), mo: modelOnly(v), pc: probability(CAND, t) }; });
const rate = (k, t) => pre[k].filter(r => r.a && !(r.mo && r.pc < t)).length / pre[k].length; const out = { grid: {} };
const grid = [0, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 0.9];
console.log('set'.padEnd(20) + 'kind role  n    ' + grid.map(t => ('t' + t).padStart(7)).join(''));
for (const [k, [kind, arr, role]] of Object.entries(S)) { console.log(k.padEnd(20) + kind + '  ' + role.padEnd(5) + String(arr.length).padEnd(5) + grid.map(t => rate(k, t).toFixed(3).padStart(7)).join('')); out.grid[k] = { kind, role, n: arr.length, rates: Object.fromEntries(grid.map(t => [t, +rate(k, t).toFixed(4)])) }; }
fs.writeFileSync('/tmp/veto_experiment.json', JSON.stringify(out));
