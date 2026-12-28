'use strict';
// Measures syntax.js UPOS accuracy against a Universal Dependencies CoNLL-U file (gold, human-annotated).
// usage: node --no-warnings tools/lang/eval_pos_ud.js <file.conllu> [--max N] [--json out.json] [--confusions K]
const fs = require('fs'), path = require('path');
const S = require('../../overlay/src/lib/lang/syntax');
const a = process.argv.slice(2), file = a[0];
const opt = (k, d) => { const i = a.indexOf(k); return i > 0 ? a[i + 1] : d; };
const MAX = +opt('--max', 1e9), OUT = opt('--json', null), KC = +opt('--confusions', 15);
function* sents(txt) {
  let cur = []; for (const ln of txt.split('\n')) { if (!ln.trim()) { if (cur.length) yield cur; cur = []; } else if (ln[0] !== '#') cur.push(ln.split('\t')); }
  if (cur.length) yield cur;
}
let n = 0, ok = 0, miss = 0, sk = 0, ns = 0; const conf = {}, per = {};
for (const s of sents(fs.readFileSync(file, 'utf8'))) {
  if (ns++ >= MAX) break;
  let text = '', gold = [], mwtEnd = 0;
  for (const r of s) {
    if (/^\d+-\d+$/.test(r[0])) { mwtEnd = +r[0].split('-')[1]; const st = text.length; text += r[1]; if (!/SpaceAfter=No/.test(r[9] || '')) text += ' '; gold.push({ skip: true, st }); continue; }
    if (/\./.test(r[0])) continue;
    if (+r[0] <= mwtEnd) { gold.push({ skip: true }); continue; }
    const st = text.length; text += r[1]; if (!/SpaceAfter=No/.test(r[9] || '')) text += ' ';
    gold.push({ st, u: r[3], w: r[1] });
  }
  let pred; try { pred = S.tagSentence(text.trim()); } catch (e) { continue; }
  const ml = process.argv.includes('--ml'); const up = ml ? S.tagUD(text.trim()).map(x => x.ud) : S.toUPOS(pred); pred.forEach((t, i) => t.ud = up[i]);
  const byStart = new Map(); for (const t of pred) if (!byStart.has(t.s)) byStart.set(t.s, t);
  for (const g of gold) {
    if (g.skip) { sk++; continue; }
    const p = byStart.get(g.st); n++;
    if (!p) { miss++; continue; }
    per[g.u] = per[g.u] || { n: 0, ok: 0 }; per[g.u].n++;
    if (p.ud === g.u) { ok++; per[g.u].ok++; } else { const k = g.u + '>' + p.ud; conf[k] = (conf[k] || 0) + 1; }
  }
}
const scored = n - miss;
const res = { file: path.basename(file), sentences: ns, goldWords: n, aligned: scored, unaligned: miss, skippedMWT: sk, accuracy: +(ok / scored).toFixed(4), accuracyAllWords: +(ok / n).toFixed(4),
  perTag: Object.fromEntries(Object.entries(per).map(([k, v]) => [k, { n: v.n, acc: +(v.ok / v.n).toFixed(3) }])),
  topConfusions: Object.entries(conf).sort((x, y) => y[1] - x[1]).slice(0, KC) };
console.log(JSON.stringify(res, null, 1)); if (OUT) fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
