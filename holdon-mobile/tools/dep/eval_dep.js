// node eval_dep.js <model.json> <conllu> [--pred] [--minw 0.3] [--max N]  -> UAS/LAS (punctuation included, UD default is incl.; also excl. punct)
const fs = require('fs'), D = require('../../overlay/src/lib/lang/dep'), Sy = require('../../overlay/src/lib/lang/syntax');
const a = process.argv.slice(2), model = JSON.parse(fs.readFileSync(a[0])), file = a[1], pred = a.includes('--pred');
const mw = a.includes('--minw') ? +a[a.indexOf('--minw') + 1] : 0; if (mw) for (const k of Object.keys(model.w)) { const e = model.w[k].filter(x => Math.abs(x[1]) >= mw); if (e.length) model.w[k] = e; else delete model.w[k]; }
let S = [], cur = []; for (const l of fs.readFileSync(file, 'utf8').split('\n')) { if (!l) { if (cur.length) S.push(cur); cur = []; } else if (l[0] !== '#') { const c = l.split('\t'); if (/[-.]/.test(c[0])) continue; cur.push({ f: c[1], u: c[3], h: +c[6], d: c[7].split(':')[0] }); } }
const max = a.includes('--max') ? +a[a.indexOf('--max') + 1] : S.length; S = S.slice(0, max);
let n = 0, ua = 0, la = 0, np = 0, nua = 0, nla = 0; const t0 = Date.now();
for (const s of S) { const words = s.map(x => x.f); const tags = pred ? Sy.tagUD(words.join(' ')).map(x => x.ud) : s.map(x => x.u); if (pred && tags.length !== words.length) continue; const p = D.parseWith(model, words, tags); s.forEach((g, i) => { n++; const hit = p[i].head === g.h; if (hit) ua++; if (hit && p[i].deprel === g.d) la++; if (g.u !== 'PUNCT') { np++; if (hit) nua++; if (hit && p[i].deprel === g.d) nla++; } }); }
const sz = Buffer.byteLength(JSON.stringify(model));
console.log(JSON.stringify({ tags: pred ? 'predicted(HoldOn tagUD, only sentences with matching tokenisation)' : 'gold', sents: S.length, tokens: n, UAS: +(ua / n).toFixed(4), LAS: +(la / n).toFixed(4), UAS_nopunct: +(nua / np).toFixed(4), LAS_nopunct: +(nla / np).toFixed(4), MB: +(sz / 1e6).toFixed(1), ms: Date.now() - t0 }));
