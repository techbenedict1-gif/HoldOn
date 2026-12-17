/* Turn a real labelled dataset into training data.   node tools/import_dataset.js input.tsv output.jsonl [--scam-class other]
   Accepts tab-separated "label<TAB>text" (for example the UCI SMS Spam Collection) or CSV with label,text columns. Labels spam/scam/fraud/phishing/1 become the
   chosen scam class, ham/legit/0 become legit. Check each dataset's licence before using or redistributing it.
   Then:  cat data/yours.jsonl >> data/real.jsonl  and train with:  node tools/train_stream.js --extra data/real.jsonl */
const fs = require('fs'); const [inp, out] = process.argv.slice(2); const ci = process.argv.indexOf('--scam-class'); const cls = ci > 0 ? process.argv[ci + 1] : 'other';
if (!inp || !out) { console.log('usage: node tools/import_dataset.js input.tsv output.jsonl [--scam-class other]'); process.exit(1); }
const rows = fs.readFileSync(inp, 'utf8').split(/\r?\n/).filter(Boolean); let n = 0, skipped = 0; const o = [];
for (const line of rows) { const sep = line.includes('\t') ? '\t' : ','; const i = line.indexOf(sep); const lab = line.slice(0, i).trim().toLowerCase().replace(/"/g, ''); const x = line.slice(i + 1).trim().replace(/^"|"$/g, '');
  const pos = /^(spam|scam|fraud|phishing|smishing|1|true)$/.test(lab), neg = /^(ham|legit|legitimate|0|false|safe)$/.test(lab); if (!x || (!pos && !neg)) { skipped++; continue; } o.push(JSON.stringify({ y: pos ? cls : 'legit', x })); n++; }
fs.writeFileSync(out, o.join('\n')); console.log('wrote', n, 'examples,', skipped, 'skipped');
