#!/usr/bin/env node
/* Robustness evaluation. Perturbs the SEALED scam and legit messages (test-time only, deterministic seed) and measures the existing detector on
   (a) the raw perturbed text and (b) the text after the language engine's repair step. The repair step never sees labels.
   usage: node tools/lang/eval_robustness.js [--json out.json] */
const fs = require('fs'); const D = require('../../overlay/src/lib/detect'); const Sp = require('../../overlay/src/lib/lang/spell');
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const rows = fs.readFileSync(__dirname + '/../../data/sealed.jsonl', 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
const KEY = /\b(verify|verification|account|password|bank|otp|pin|bvn|confirm|click|link|urgent|blocked|suspended|transfer|payment|security|login|code|prize|winner|claim|fee|send|card|update|immediately|reward|loan)\b/gi;
const LEET = { a: '4', e: '3', i: '1', o: '0', s: '5', t: '7' }, HOMO = { a: '\u0430', e: '\u0435', o: '\u043e', p: '\u0440', c: '\u0441', x: '\u0445', i: '\u0456' };
const keyMap = (s, f) => s.replace(KEY, w => f(w));
const P = {
  leet: s => keyMap(s, w => [...w].map(ch => LEET[ch.toLowerCase()] && rnd() < 0.5 ? LEET[ch.toLowerCase()] : ch).join('')),
  spaced: s => keyMap(s, w => w.length > 4 ? [...w].join(' ') : w),
  homoglyph: s => keyMap(s, w => [...w].map(ch => HOMO[ch.toLowerCase()] && rnd() < 0.6 ? HOMO[ch.toLowerCase()] : ch).join('')),
  zerowidth: s => keyMap(s, w => [...w].join('\u200b')),
  typos: s => s.replace(/[A-Za-z]{5,}/g, w => { if (rnd() > 0.3) return w; const i = 1 + Math.floor(rnd() * (w.length - 2)), m = Math.floor(rnd() * 3); return m === 0 ? w.slice(0, i) + w.slice(i + 1) : m === 1 ? w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2) : w.slice(0, i) + w[i] + w.slice(i); }),
  defang: s => s.replace(/https?:\/\//gi, m => 'hxxp' + (m[4] === 's' ? 's' : '') + '://').replace(/\.(?=[a-z]{2,6}\b)/gi, (m, o, str) => /hxxp/.test(str) && rnd() < 0.5 ? '[.]' : m),
  mixed: s => P.typos(P.leet(s)),
  clean: s => s
};
const isAlarm = r => r.alarm || r.state === 'scam' || r.state === 'warn';
const out = { n_scam: 0, n_legit: 0, perturbations: {} }; const scam = rows.filter(r => r.y === 'scam'), legit = rows.filter(r => r.y === 'legit'); out.n_scam = scam.length; out.n_legit = legit.length;
for (const [name, f] of Object.entries(P)) {
  const cnt = { raw_tp: 0, rep_tp: 0, raw_fp: 0, rep_fp: 0, changed: 0, repair_ms: 0 };
  for (const r of scam) { const x = f(r.x); D.clearCache(); if (isAlarm(D.assess(x))) cnt.raw_tp++; const t0 = Date.now(); const rep = Sp.repair(x); cnt.repair_ms += Date.now() - t0; if (rep.changed) cnt.changed++; if (isAlarm(D.assess(rep.text))) cnt.rep_tp++; }
  for (const r of legit) { const x = f(r.x); D.clearCache(); if (isAlarm(D.assess(x))) cnt.raw_fp++; if (isAlarm(D.assess(Sp.repair(x).text))) cnt.rep_fp++; }
  out.perturbations[name] = { recall_raw: +(cnt.raw_tp / scam.length).toFixed(3), recall_after_repair: +(cnt.rep_tp / scam.length).toFixed(3), false_alarm_raw: +(cnt.raw_fp / legit.length).toFixed(3), false_alarm_after_repair: +(cnt.rep_fp / legit.length).toFixed(3), scam_texts_changed_by_repair: cnt.changed, mean_repair_ms: +(cnt.repair_ms / scam.length).toFixed(2) };
}
console.log('perturbation       recall raw -> repaired | false-alarm raw -> repaired'); for (const [k, v] of Object.entries(out.perturbations)) console.log(k.padEnd(18), String(v.recall_raw).padEnd(6), '->', String(v.recall_after_repair).padEnd(6), '|', String(v.false_alarm_raw).padEnd(6), '->', v.false_alarm_after_repair, ' (changed', v.scam_texts_changed_by_repair + ', ' + v.mean_repair_ms + 'ms)');
const j = process.argv.indexOf('--json'); if (j > 0) fs.writeFileSync(process.argv[j + 1], JSON.stringify(out, null, 1));
