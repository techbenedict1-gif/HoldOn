#!/usr/bin/env node
/* Training-data infrastructure: schema validation, exact + near-duplicate detection (character-shingle MinHash with LSH banding), group-aware splits with a
   cross-split leakage check, provenance, and a content-hashed manifest for reproducibility.
   usage:
     node tools/lang/data_tools.js validate <file.jsonl>
     node tools/lang/data_tools.js dedup <file.jsonl> <out.jsonl> [--threshold 0.8]
     node tools/lang/data_tools.js split <file.jsonl> <outdir> [--seed 7] [--dev 0.15 --test 0.15]
     node tools/lang/data_tools.js leakage <a.jsonl> <b.jsonl> [--threshold 0.8]
     node tools/lang/data_tools.js manifest <file.jsonl>...                                                                       */
const fs = require('fs'), crypto = require('crypto');
const TAX = require('../../overlay/src/lib/lang/taxonomy.json');
const LANGS = new Set(Object.keys(TAX.languages)), CATS = new Set([...Object.keys(TAX.scam_categories), ...Object.keys(TAX.legit_categories || {})]), ACTS = new Set(TAX.acts ? (Array.isArray(TAX.acts) ? TAX.acts : Object.keys(TAX.acts)) : []);
const read = f => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l, i) => { try { return { ...JSON.parse(l), _line: i + 1 }; } catch (e) { return { _bad: true, _line: i + 1, _err: e.message }; } });
const norm = s => String(s).toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
/** Validates rows. Returns {ok, errors[], warnings[], stats}. Required: x (text, 4..4000 chars), y in {scam, legit}. Optional but checked: lang, cat, acts, group, src. */
function validate(rows) {
  const errors = [], warnings = [], stats = { rows: rows.length, y: {}, lang: {}, noGroup: 0, noSrc: 0 }; const ids = new Set();
  for (const r of rows) { const at = 'line ' + r._line; if (r._bad) { errors.push(at + ': invalid JSON (' + r._err + ')'); continue; }
    if (typeof r.x !== 'string' || r.x.trim().length < 4) errors.push(at + ': missing/short text'); else if (r.x.length > 4000) errors.push(at + ': text longer than 4000 chars');
    if (r.y !== 'scam' && r.y !== 'legit') errors.push(at + ': y must be scam|legit'); else stats.y[r.y] = (stats.y[r.y] || 0) + 1;
    if (r.lang && !LANGS.has(r.lang)) errors.push(at + ': unknown lang ' + r.lang); else stats.lang[r.lang || '?'] = (stats.lang[r.lang || '?'] || 0) + 1;
    if (r.cat && CATS.size && !CATS.has(r.cat)) warnings.push(at + ': category not in taxonomy: ' + r.cat);
    if (r.acts && ACTS.size) for (const a of r.acts) if (!ACTS.has(a)) errors.push(at + ': unknown act ' + a);
    if (r.id) { if (ids.has(r.id)) errors.push(at + ': duplicate id ' + r.id); ids.add(r.id); }
    if (!r.group) stats.noGroup++; if (!r.src) stats.noSrc++;
    if (typeof r.x === 'string' && /\b(?:\d[ -]?){13,19}\b/.test(r.x) && !/\bNGN\b|₦|N\d/.test(r.x)) warnings.push(at + ': possible card number in text (remove or mask)');
    if (typeof r.x === 'string' && /ignore (?:all )?previous instructions|system prompt|<\/?script/i.test(r.x)) warnings.push(at + ': possible injection / poisoning pattern'); }
  return { ok: errors.length === 0, errors, warnings, stats };
}
// ---- near-duplicate detection ----
const H = 64, P = 0x7fffffff; const A = [], B = []; { let s = 1234567; const nx = () => (s = (s * 1103515245 + 12345) & 0x7fffffff); for (let i = 0; i < H; i++) { A.push(nx() | 1); B.push(nx()); } }
const hash32 = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
function sig(text) { const t = ' ' + norm(text) + ' ', sh = new Set(); for (let i = 0; i + 4 <= t.length; i++) sh.add(hash32(t.slice(i, i + 4))); const s = new Array(H).fill(P); for (const x of sh) for (let k = 0; k < H; k++) { const v = ((Math.imul(A[k], x) + B[k]) >>> 0) % P; if (v < s[k]) s[k] = v; } return s; }
const jac = (a, b) => { let m = 0; for (let i = 0; i < H; i++) if (a[i] === b[i]) m++; return m / H; };
/** Returns clusters [[idx...]] of near-duplicates (estimated Jaccard >= threshold) via LSH banding (16 bands x 4 rows) + exact check. */
function nearDups(texts, threshold = 0.8) {
  const sigs = texts.map(sig), buckets = new Map(), parent = texts.map((_, i) => i), find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let i = 0; i < texts.length; i++) for (let b = 0; b < 16; b++) { const key = b + ':' + sigs[i].slice(b * 4, b * 4 + 4).join(','); if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(i); }
  for (const g of buckets.values()) if (g.length > 1 && g.length < 200) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (find(g[i]) !== find(g[j]) && jac(sigs[g[i]], sigs[g[j]]) >= threshold) parent[find(g[j])] = find(g[i]);
  const c = new Map(); texts.forEach((_, i) => { const r = find(i); if (!c.has(r)) c.set(r, []); c.get(r).push(i); }); return [...c.values()].filter(g => g.length > 1);
}
function dedup(rows, threshold = 0.8) { const ok = rows.filter(r => !r._bad && r.x), cl = nearDups(ok.map(r => r.x), threshold), drop = new Set(); for (const g of cl) for (const i of g.slice(1)) drop.add(i); return { kept: ok.filter((_, i) => !drop.has(i)), dropped: drop.size, clusters: cl.length }; }
/** Group-aware split: rows sharing a group (or a near-duplicate cluster) never straddle splits. Stratified by y+lang. Deterministic given the seed. */
function split(rows, { seed = 7, dev = 0.15, test = 0.15, threshold = 0.8 } = {}) {
  const ok = rows.filter(r => !r._bad && r.x), cl = nearDups(ok.map(r => r.x), threshold), parent = ok.map((_, i) => i), find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (const g of cl) for (const i of g.slice(1)) parent[find(i)] = find(g[0]); const byGroup = new Map(); ok.forEach((r, i) => { if (r.group) { if (byGroup.has(r.group)) parent[find(i)] = find(byGroup.get(r.group)); else byGroup.set(r.group, i); } });
  const comp = new Map(); ok.forEach((r, i) => { const k = find(i); if (!comp.has(k)) comp.set(k, []); comp.get(k).push(r); });
  let s = seed; const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; const strata = new Map(); for (const g of comp.values()) { const k = g[0].y + '|' + (g[0].lang || '?'); if (!strata.has(k)) strata.set(k, []); strata.get(k).push(g); }
  const out = { train: [], dev: [], test: [] }; for (const [k, gs] of [...strata.entries()].sort()) { gs.sort(() => rnd() - 0.5); const n = gs.reduce((a, g) => a + g.length, 0); let c = 0; for (const g of gs) { const f = c / n; const bucket = f < test ? 'test' : f < test + dev ? 'dev' : 'train'; out[bucket].push(...g); c += g.length; } }
  return out;
}
/** Leakage check between two sets: exact and near-duplicate matches across them. */
function leakage(a, b, threshold = 0.8) { const A_ = a.filter(r => r.x), B_ = b.filter(r => r.x), all = [...A_, ...B_].map(r => r.x), cl = nearDups(all, threshold); const n = A_.length; return cl.filter(g => g.some(i => i < n) && g.some(i => i >= n)).map(g => g.map(i => all[i].slice(0, 60))); }
function manifest(files) { return { created: new Date().toISOString(), tool: 'data_tools.js 1.0', files: files.map(f => { const b = fs.readFileSync(f); const rows = read(f); return { file: f, sha256: crypto.createHash('sha256').update(b).digest('hex'), rows: rows.length, y: rows.reduce((o, r) => (o[r.y] = (o[r.y] || 0) + 1, o), {}), lang: rows.reduce((o, r) => (o[r.lang || '?'] = (o[r.lang || '?'] || 0) + 1, o), {}) }; }) }; }
module.exports = { read, validate, nearDups, dedup, split, leakage, manifest, norm };
if (require.main === module) { const [cmd, ...a] = process.argv.slice(2); const opt = n => { const i = a.indexOf('--' + n); return i >= 0 ? +a[i + 1] : undefined; };
  if (cmd === 'validate') { const v = validate(read(a[0])); console.log(JSON.stringify(v.stats)); v.errors.slice(0, 20).forEach(e => console.log('ERROR', e)); v.warnings.slice(0, 10).forEach(e => console.log('WARN', e)); console.log(v.ok ? 'VALID' : 'INVALID (' + v.errors.length + ' errors)'); process.exit(v.ok ? 0 : 1); }
  else if (cmd === 'dedup') { const r = dedup(read(a[0]), opt('threshold') || 0.8); fs.writeFileSync(a[1], r.kept.map(({ _line, ...x }) => JSON.stringify(x)).join('\n') + '\n'); console.log('kept', r.kept.length, 'dropped', r.dropped, 'clusters', r.clusters); }
  else if (cmd === 'split') { const sp = split(read(a[0]), { seed: opt('seed') || 7, dev: opt('dev') || 0.15, test: opt('test') || 0.15 }); fs.mkdirSync(a[1], { recursive: true }); for (const k of Object.keys(sp)) fs.writeFileSync(a[1] + '/' + k + '.jsonl', sp[k].map(({ _line, ...x }) => JSON.stringify(x)).join('\n') + '\n'); const lk = leakage(sp.train, sp.test).length + leakage(sp.train, sp.dev).length; console.log(Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, v.length])), 'cross-split near-duplicate clusters:', lk); }
  else if (cmd === 'leakage') { const l = leakage(read(a[0]), read(a[1]), opt('threshold') || 0.8); console.log('cross-set near-duplicate clusters:', l.length); l.slice(0, 5).forEach(g => console.log(' ', JSON.stringify(g))); process.exit(l.length ? 2 : 0); }
  else if (cmd === 'manifest') console.log(JSON.stringify(manifest(a), null, 1)); else console.log('commands: validate dedup split leakage manifest'); }
