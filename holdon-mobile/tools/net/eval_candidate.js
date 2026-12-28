// Evaluates a candidate net.json (not installed) through the full V1 assess() path, against fixed sets. Usage: node tools/net/eval_candidate.js <net.json|current> [enron.csv]
const path = require('path'), fs = require('fs'), crypto = require('crypto'); const root = path.join(__dirname, '../..');
const netPath = process.argv[2], enronCsv = process.argv[3];
if (netPath !== 'current') { const key = require.resolve(path.join(root, 'overlay/src/lib/net.json')); require.cache[key] = { id: key, filename: key, loaded: true, exports: JSON.parse(fs.readFileSync(netPath, 'utf8')) }; }
const detect = require(path.join(root, 'overlay/src/lib/detect')); const al = v => v.alarm || v.state === 'scam' || v.state === 'warn';
const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(path.join(root, 'data/store/holdon_data.sqlite'), { readOnly: true });
const { grp } = require('../lib/split');
const sel = (q) => db.prepare(q).all().map(r => r.content); const jl = f => fs.readFileSync(path.join(root, f), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
const sets = {};
for (const [n, f] of [['dev', 'data/dev.jsonl'], ['sealed', 'data/sealed.jsonl']]) { const r = jl(f); sets[n + ' scams (authored)'] = ['pos', r.filter(x => x.y === 'scam').map(x => x.x)]; sets[n + ' legit (authored)'] = ['neg', r.filter(x => x.y !== 'scam').map(x => x.x)]; }
for (const l of ['pcm', 'yo', 'ig', 'ha']) sets['tweets ' + l] = ['neg', sel(`SELECT content FROM records WHERE source='naijasenti' AND source_split='test' AND leakage_flag=0 AND duplicate_group IS NULL AND language='${l}'`)];
sets['ExAIS HAM (g>=60)'] = ['neg', sel("SELECT content FROM records WHERE source='exais_funaab' AND source_label='HAM'").filter(t => grp(t) >= 60)];
sets['ExAIS SPAM (g>=60)'] = ['pos', sel("SELECT content FROM records WHERE source='exais_funaab' AND source_label='SPAM'").filter(t => grp(t) >= 60)];
sets['PsyScam reports (g>=60)'] = ['pos', sel("SELECT content FROM records WHERE source='psyscam_d2'").filter(t => grp(t) >= 60)];
{ const { grp } = require('../lib/split'); const seenG = new Set(); sets['NCSU real smishing campaigns (grp>=60, held out)'] = ['pos', db.prepare("SELECT content, duplicate_group g FROM records WHERE source='ncsu_sms_gateways'").all().filter(r => { if (r.g) { if (seenG.has(r.g)) return false; seenG.add(r.g); } return grp(r.content) >= 60; }).map(r => r.content)]; }
if (enronCsv) { const src = fs.readFileSync(path.join(__dirname, '../data/probe_enron.js'), 'utf8'); const parseCSV = eval('(' + src.match(/function parseCSV[\s\S]*?\n/)[0].replace('function parseCSV', 'function') + ')');
  const detok = s => s.replace(/ ([,.;:!?%)\]])/g, '$1').replace(/([(\[$]) /g, '$1').replace(/\s+/g, ' '); const rows = parseCSV(fs.readFileSync(enronCsv, 'utf8')), H = rows[0]; const seen = new Set(), recs = [];
  for (const r of rows.slice(1)) { if (r.length < H.length) continue; const t = detok(((r[1] || '') + '. ' + (r[2] || '')).replace(/\s+/g, ' ').trim()); if (t.length < 20) continue; const k = t.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 600); if (seen.has(k)) continue; seen.add(k); recs.push({ t, y: r[3] }); }
  const pick = (lab, L) => recs.filter(x => x.y === lab && x.t.length >= L).map(x => [crypto.createHash('md5').update(x.t).digest('hex'), x.t.slice(0, L)]).sort().slice(0, 1000).map(x => x[1]);
  for (const L of [160, 600]) { sets[`Enron ham ${L}ch (real email)`] = ['neg', pick('ham', L)]; sets[`Enron spam ${L}ch (label!=fraud)`] = ['pos', pick('spam', L)]; } }
const rows = Object.entries(sets).map(([k, [kind, arr]]) => { const a = arr.filter(t => al(detect.assess(t))).length; return { set: k, kind, n: arr.length, alarms: a, rate: +(a / arr.length).toFixed(3) }; });
console.table(rows); if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify({ net: netPath, rows }, null, 1));
