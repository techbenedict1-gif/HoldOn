#!/usr/bin/env node
/* Extracts fusion features for a labelled jsonl (fields y, x, lang). Writes jsonl rows {y, lang, f:[...], p, state} (no message text is written).
   usage: node tools/lang/extract_features.js data/dev.jsonl data/lang/build/feat_dev.jsonl */
const fs = require('fs'); const F = require('../../overlay/src/lib/lang/fusion'); const D = require('../../overlay/src/lib/detect');
const [inp, out] = process.argv.slice(2); const rows = fs.readFileSync(inp, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); const o = []; let ms = 0, bad = 0;
for (const r of rows) { if (!r.x || !r.y) { bad++; continue; } const a = F.analyze(r.x); ms += a.ms; let p = null, state = null; try { const d = D.assess(r.x); p = d.prob; state = d.state; } catch (e) { }
  o.push(JSON.stringify({ y: r.y === 'scam' ? 1 : 0, lang: r.lang || 'en', cat: r.cat || null, f: a.features.map(v => +v.toFixed(4)), p, state })); }
fs.writeFileSync(out, o.join('\n') + '\n'); console.log(inp, '->', out, o.length, 'rows,', bad, 'skipped, mean analysis ms', (ms / Math.max(1, o.length)).toFixed(1));
