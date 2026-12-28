// Real-email probe (Enron-Spam, V. Metsis et al. 2006; CSV mirror MWiechmann/enron_spam_data, repo GPL-3.0, underlying data terms unclear => LOCAL EVALUATION ONLY, never bundled).
// Usage: node tools/data/probe_enron.js <path-to-enron_spam_data.csv> [n_per_class=1500]
// Message = Subject + first 600 chars of body (HoldOn targets short messages). spam != fraud: Enron "spam" is mostly pharma/promo; ham = real corporate email (hard negatives for BEC-style requests).
const fs = require('fs'), crypto = require('crypto'); const detect = require('../../overlay/src/lib/detect'), orch = require('../../overlay/src/lib/orchestrator');
const [, , file, nArg] = process.argv; const N = +nArg || 1500;
function parseCSV(s) { const rows = []; let row = [], f = '', q = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c !== '\r') f += c; } if (f || row.length) { row.push(f); rows.push(row); } return rows; }
// Enron-Spam text is pre-tokenised and lower-cased (" , " " . " " : "); undo the spacing so we test the detector, not a tokenisation artefact. Lower-casing cannot be undone.
const detok = s => s.replace(/ ([,.;:!?%)\]])/g, '$1').replace(/([(\[$]) /g, '$1').replace(/ ' (s|t|re|ve|ll|d|m)\b/g, "'$1").replace(/\s+/g, ' ');
const rows = parseCSV(fs.readFileSync(file, 'utf8')); const H = rows[0], iS = H.indexOf('Subject'), iM = H.indexOf('Message'), iL = H.indexOf('Spam/Ham');
const seen = new Set(), recs = []; for (const r of rows.slice(1)) { if (r.length < H.length) continue; const t = detok(((r[iS] || '') + '. ' + (r[iM] || '')).replace(/\s+/g, ' ').trim()).slice(0, 600); if (t.length < 20) continue; const k = t.toLowerCase().replace(/[^a-z0-9]+/g, ''); if (seen.has(k)) continue; seen.add(k); recs.push({ t, y: r[iL] }); }
const pick = lab => recs.filter(x => x.y === lab).map(x => [crypto.createHash('md5').update(x.t).digest('hex'), x.t]).sort().slice(0, N).map(x => x[1]);
const al = v => v.alarm || v.state === 'scam' || v.state === 'warn'; const sets = { 'ham (real corporate email)': pick('ham'), 'spam (Enron-Spam label)': pick('spam') };
const out = { note: 'local-only real email probe; spam label != fraud label; first 600 chars; deterministic sample by md5', unique_after_dedup: recs.length, sets: {} }; const alarms = {};
for (const [k, arr] of Object.entries(sets)) { let v1 = 0, lg = 0, op = 0; alarms[k] = [];
  for (const t of arr) { if (al(detect.assess(t))) { v1++; alarms[k].push(t.slice(0, 110)); } }
  orch.setContextModel('legacy', 0.3); for (const t of arr) if (orch.assessUnified(t, { enforce: true }).alarm) lg++;
  orch.setContextModel('open', 0.1); for (const t of arr) if (orch.assessUnified(t, { enforce: true }).alarm) op++;
  out.sets[k] = { n: arr.length, v1_alarms: v1, v1_rate: +(v1 / arr.length).toFixed(3), legacy_veto_alarms: lg, open_veto_alarms: op }; }
orch.setContextModel('legacy', 0.3); out.detokenised = true; out.sample_ham_alarms = alarms['ham (real corporate email)'].slice(0, 12);
fs.writeFileSync('models/enron_probe.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
