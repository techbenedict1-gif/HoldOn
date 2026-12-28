// Real-world smishing recall test on NCSU public-gateway messages (MIT; VirusTotal/APWG-flagged, NOT human-verified; includes gambling/promo spam).
// None of this data was used for training or threshold tuning of any HoldOn model. Reports message-level AND campaign-level (one message per near-duplicate group) recall.
const { grp } = require('../lib/split'); const { DatabaseSync } = require('node:sqlite'), fs = require('fs'), path = require('path'); const root = path.join(__dirname, '../..');
const db = new DatabaseSync(path.join(root, 'data/store/holdon_data.sqlite'), { readOnly: true });
const detect = require(path.join(root, 'overlay/src/lib/detect')), O = require(path.join(root, 'overlay/src/lib/orchestrator')); const al = v => v.alarm || v.state === 'scam' || v.state === 'warn';
const rows = db.prepare("SELECT content, duplicate_group g FROM records WHERE source='ncsu_sms_gateways'").all();
const seen = new Set(), camp = []; for (const r of rows) { if (r.g) { if (seen.has(r.g)) continue; seen.add(r.g); } camp.push(r); }
const script = t => { const L = (t.match(/[A-Za-z]/g) || []).length, N = (t.match(/[^\x00-\x7F\u00C0-\u024F\s\d\p{P}]/gu) || []).length; return N > L ? 'non-Latin script' : 'Latin script'; };
const len = t => t.length < 80 ? '<80' : t.length < 140 ? '80-139' : '>=140';
const cfg = (name, thr, fo) => { O.setContextModel(name, thr); return fo; };
const modes = { 'V1 alone': t => al(detect.assess(t)), 'V1 + open veto (enforced)': t => { O.setContextModel('open'); return O.assessUnified(t, { enforce: true }).alarm; }, 'V1 + legacy veto (enforced)': t => { O.setContextModel('legacy', 0.3); return O.assessUnified(t, { enforce: true }).alarm; } };
const out = { source: 'ncsu_sms_gateways', messages_unique: rows.length, campaigns: camp.length, note: 'recall proxy against automated phishing/spam flags; labels not human-verified', results: {} };
for (const [mn, f] of Object.entries(modes)) { const by = { all: [0, 0], campaign: [0, 0], heldout: [0, 0] }, seg = {}; const tally = (k, hit) => { (seg[k] = seg[k] || [0, 0]); seg[k][1]++; if (hit) seg[k][0]++; };
  for (const r of rows) { const h = !!f(r.content); by.all[1]++; if (h) by.all[0]++; }
  for (const r of camp) { const h = !!f(r.content); by.campaign[1]++; if (h) by.campaign[0]++; if (grp(r.content) >= 60) { by.heldout[1]++; if (h) by.heldout[0]++; } tally('script: ' + script(r.content), h); tally('length: ' + len(r.content), h); }
  out.results[mn] = { message_recall: +(by.all[0] / by.all[1]).toFixed(3), message_n: by.all[1], campaign_recall: +(by.campaign[0] / by.campaign[1]).toFixed(3), campaign_n: by.campaign[1], heldout_campaign_recall_grp_ge_60: +(by.heldout[0] / by.heldout[1]).toFixed(3), heldout_campaign_n: by.heldout[1], campaign_segments: Object.fromEntries(Object.entries(seg).map(([k, [a, n]]) => [k, { n, recall: +(a / n).toFixed(3) }])) }; }
O.setContextModel('legacy', 0.3); console.log(JSON.stringify(out, null, 1)); fs.writeFileSync(path.join(root, 'models/ncsu_smishing_eval.json'), JSON.stringify(out, null, 1));
