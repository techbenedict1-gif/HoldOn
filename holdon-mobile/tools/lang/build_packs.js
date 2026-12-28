/* Builds the compact on-device lexicon packs from the full SQLite lexicon (tools/lang/build_lexicon.py must have run).
     node tools/lang/build_packs.js [--k 24000]
   Outputs overlay/src/lib/lang/data/vocab.json (every single-word lemma + frequency bucket + POS mask)
           overlay/src/lib/lang/data/senses.json (senses, glosses, relations, pronunciations, word families for the K most useful lemmas)
   The full database stays on the server / build machine; devices load only these packs. Frequencies are counts in the WordNet gloss and example text
   (a small corpus, so they rank words roughly, not precisely), plus any domain corpus in data/lang/build/corpus_tokens.txt when present. */
const fs = require('fs'), path = require('path'), { DatabaseSync } = require('node:sqlite');
const ROOT = path.join(__dirname, '../..'), OUT = path.join(ROOT, 'overlay/src/lib/lang/data');
const K = +(process.argv.includes('--k') ? process.argv[process.argv.indexOf('--k') + 1] : 24000);
const db = new DatabaseSync(path.join(ROOT, 'data/lang/lexicon/holdon_lexicon.sqlite'), { readOnly: true });
const closed = require(path.join(OUT, 'closed.json')), irr = require(path.join(OUT, 'irregular.json'));
const tok = s => (s.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) || []);

// 1. frequency from WordNet text (+ optional domain corpus)
const freq = new Map(); const bump = (w, n = 1) => freq.set(w, (freq.get(w) || 0) + n);
for (const r of db.prepare('SELECT definition t FROM synset').all()) tok(r.t).forEach(w => bump(w));
for (const r of db.prepare('SELECT text t FROM example').all()) tok(r.t).forEach(w => bump(w));
const corp = path.join(ROOT, 'data/lang/build/corpus_tokens.txt');
if (fs.existsSync(corp)) for (const l of fs.readFileSync(corp, 'utf8').split('\n')) { const [w, n] = l.split('\t'); if (w) bump(w, +n || 1); }

// 2. entries
const POSBIT = { n: 1, v: 2, a: 4, s: 4, r: 8 };
const entries = db.prepare('SELECT id, lemma, lemma_lc, pos, multiword FROM entry').all();
const mask = new Map(), proper = new Map(), lemmaForm = new Map();
for (const e of entries) {
  if (e.multiword || !/^[a-z][a-z'\-]*$/.test(e.lemma_lc.replace(/\./g, ''))) continue;
  const w = e.lemma_lc; mask.set(w, (mask.get(w) || 0) | POSBIT[e.pos]);
  const isProper = e.lemma !== e.lemma_lc && e.lemma[0] !== e.lemma[0].toLowerCase();
  proper.set(w, (proper.has(w) ? proper.get(w) : true) && isProper);
}
const CLOSE = { det: 16, prep: 32, pron: 64, conj: 128, aux: 256, modal: 512, interj: 1024, num: 2048, part: 4096, proper: 8192, wh: 16384, adv_c: 8 };
const addC = (w, bit) => mask.set(w, (mask.get(w) || 0) | bit);
closed.det.forEach(w => addC(w, CLOSE.det)); closed.prep.forEach(w => addC(w, CLOSE.prep)); Object.keys(closed.pronouns).forEach(w => !w.includes(' ') && addC(w, CLOSE.pron));
[...closed.conj_coord, ...closed.conj_sub].forEach(w => addC(w, CLOSE.conj)); closed.aux.forEach(w => addC(w, CLOSE.aux)); closed.modal.forEach(w => addC(w, CLOSE.modal));
closed.interj.forEach(w => addC(w, CLOSE.interj)); closed.num_words.forEach(w => addC(w, CLOSE.num)); closed.part.forEach(w => addC(w, CLOSE.part)); closed.wh.forEach(w => addC(w, CLOSE.wh)); closed.adv_closed.forEach(w => addC(w, 8));
// irregular forms are real words even when WordNet lists only the base
for (const line of irr.verbs.split(';')) { const p = line.split(':'); const base = p[0]; const forms = [...p[1].split(','), ...p[2].split(','), p[3], ...p[4].split(',')]; forms.forEach(f => { if (!f.includes(' ')) addC(f, 2); }); }
for (const line of irr.nouns.split(';')) { const [a, b] = line.split(':'); addC(a, 1); addC(b, 1); }
// forms recorded in WordNet itself (irregulars)
for (const r of db.prepare('SELECT f.form_lc w, e.pos p FROM form f JOIN entry e ON e.id=f.entry_id').all()) if (/^[a-z][a-z'\-]*$/.test(r.w)) addC(r.w, POSBIT[r.p]);
// frequent words seen in WordNet text but absent as lemmas (inflections, contractions, names)
let observedAdded = 0;
for (const [w, n] of freq) if (!mask.has(w) && n >= 6 && w.length > 1) { mask.set(w, 1 << 20); observedAdded++; }

const bucket = n => n <= 0 ? 0 : Math.min(9, 1 + Math.floor(Math.log2(n) / 2));
const words = [...mask.keys()].sort();
const vocabLines = words.map(w => { const m = mask.get(w) | (proper.get(w) ? CLOSE.proper : 0); return w + '\t' + m + '\t' + bucket(freq.get(w) || 0); });
fs.writeFileSync(path.join(OUT, 'vocab.json'), JSON.stringify({ v: 1, source: 'Open English WordNet 2024 (CC BY 4.0) + HoldOn closed-class lists', n: words.length, observed_nonlemma: observedAdded, data: vocabLines.join('\n') }));

// 3. core sense pack
const domWordsFile = path.join(ROOT, 'data/lang/domain_words.txt');
const domain = new Set(fs.existsSync(domWordsFile) ? fs.readFileSync(domWordsFile, 'utf8').split(/\s+/).filter(Boolean) : []);
const single = [...new Set(entries.filter(e => !e.multiword && /^[a-z]+$/.test(e.lemma_lc)).map(e => e.lemma_lc))];
single.sort((a, b) => (freq.get(b) || 0) - (freq.get(a) || 0));
const chosen = new Set(single.slice(0, K)); domain.forEach(w => mask.has(w) && chosen.add(w));
const q = {
  senses: db.prepare('SELECT s.id sid, s.synset_id syn, s.rank rk, e.pos pos, e.lemma lemma FROM sense s JOIN entry e ON e.id=s.entry_id WHERE e.lemma_lc=? AND e.multiword=0 ORDER BY e.pos, s.rank'),
  syn: db.prepare('SELECT id, pos, lexname, definition FROM synset WHERE id=?'),
  ex: db.prepare('SELECT text FROM example WHERE synset_id=? LIMIT 1'),
  members: db.prepare('SELECT e.lemma w FROM sense s JOIN entry e ON e.id=s.entry_id WHERE s.synset_id=? ORDER BY s.rank'),
  rels: db.prepare("SELECT rel, dst FROM synset_rel WHERE src=? AND rel IN ('hypernym','instance_hypernym','similar','entails','causes','mero_part','mero_member','domain_topic')"),
  ant: db.prepare("SELECT e2.lemma_lc w FROM sense_rel r JOIN sense s2 ON s2.id=r.dst JOIN entry e2 ON e2.id=s2.entry_id WHERE r.src=? AND r.rel='antonym'"),
  der: db.prepare("SELECT e2.lemma_lc w, e2.pos p FROM sense_rel r JOIN sense s2 ON s2.id=r.dst JOIN entry e2 ON e2.id=s2.entry_id WHERE r.src=? AND r.rel='derivation'"),
  pron: db.prepare('SELECT DISTINCT p.ipa ipa FROM pron p JOIN entry e ON e.id=p.entry_id WHERE e.lemma_lc=? LIMIT 2')
};
const lexNames = [], lexIdx = n => { let i = lexNames.indexOf(n); if (i < 0) { i = lexNames.length; lexNames.push(n); } return i; };
const synIdx = new Map(), syn = [], idx = {}, pron = {}, derivs = {};
function getSyn(id, full) {
  let i = synIdx.get(id);
  if (i === undefined) {
    const r = q.syn.get(id); i = syn.length; synIdx.set(id, i);
    const hy = q.rels.all(id).filter(x => x.rel.includes('hypernym')).slice(0, 2).map(x => x.dst);
    syn.push([r.pos, lexIdx(r.lexname), q.members.all(id).map(m => m.w).filter(w => !w.includes(' ')).slice(0, 8).join(','), hy, '', '', '']); syn[i]._def = r.definition;
  }
  if (full && !syn[i]._full) { const d = syn[i]._def; syn[i][5] = d.length > 100 ? d.slice(0, 97) + '...' : d; const ex = q.ex.get(id); syn[i][6] = ex ? ex.text.slice(0, 70) : ''; syn[i]._full = 1; }
  return i;
}
let nw = 0;
for (const w of chosen) {
  const rows = q.senses.all(w); if (!rows.length) continue; nw++;
  const byPos = {};
  const seenPos = {};
  for (const r of rows) {
    const pp0 = r.pos === 's' ? 'a' : r.pos; seenPos[pp0] = (seenPos[pp0] || 0) + 1; if (seenPos[pp0] > 5) continue;
    const p = r.pos === 's' ? 'a' : r.pos; const i = getSyn(r.syn, true); (byPos[p] = byPos[p] || []).push(i);
    const a = q.ant.all(r.sid).map(x => x.w); if (a.length) syn[i][4] = [...new Set([...(syn[i][4] ? syn[i][4].split(',') : []), ...a])].slice(0, 6).join(',');
    for (const d of q.der.all(r.sid)) { (derivs[w] = derivs[w] || new Set()).add(d.w); }
  }
  for (const p in byPos) idx[w + '#' + p] = [...new Set(byPos[p])].slice(0, 5).join(',');
  const pr = q.pron.all(w).map(x => x.ipa); if (pr.length) pron[w] = pr[0];
}
const nCore = syn.length;
// resolve hypernym ids to indices, adding slim ancestors (members + hypernyms only) so similarity can walk to the root
for (let i = 0; i < syn.length; i++) {
  if (!syn[i]) continue;
  const ids = syn[i][3]; if (!ids.length || typeof ids[0] !== 'string') continue;
  syn[i][3] = ids.map(id => getSyn(id, false));
}
for (let guard = 0; guard < 40; guard++) { let changed = false; for (let i = 0; i < syn.length; i++) { const ids = syn[i][3]; if (ids.length && typeof ids[0] === 'string') { syn[i][3] = ids.map(id => getSyn(id, false)); changed = true; } } if (!changed) break; }
// word families from derivation links (connected components over lemmas)
const parent = new Map(); const find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
const reg = x => { if (!parent.has(x)) parent.set(x, x); };
const dAll = db.prepare("SELECT e1.lemma_lc a, e2.lemma_lc b FROM sense_rel r JOIN sense s1 ON s1.id=r.src JOIN entry e1 ON e1.id=s1.entry_id JOIN sense s2 ON s2.id=r.dst JOIN entry e2 ON e2.id=s2.entry_id WHERE r.rel IN ('derivation','pertainym') AND e1.multiword=0 AND e2.multiword=0").all();
for (const { a, b } of dAll) { if (a === b || !/^[a-z]+$/.test(a) || !/^[a-z]+$/.test(b)) continue; reg(a); reg(b); const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); }
const famId = new Map(), fam = {}; let nf = 0;
for (const w of parent.keys()) { const r = find(w); if (!famId.has(r)) famId.set(r, nf++); }
const famMembers = new Map(); for (const w of parent.keys()) { const f = famId.get(find(w)); if (!famMembers.has(f)) famMembers.set(f, []); famMembers.get(f).push(w); }
const famsKept = [...famMembers.values()].filter(m => m.length > 1 && m.length <= 40);
famsKept.forEach((m, i) => m.forEach(w => { fam[w] = i; }));
const out = {
  v: 1, source: 'Open English WordNet 2024 (CC BY 4.0)', lex: lexNames, words: nw, nCore, syn: syn.slice(0, nCore).map(x => [x[0], x[1], x[2], x[3], x[4], x[5], x[6]]), idx, pron, fam, families: famsKept.length
};
fs.writeFileSync(path.join(OUT, 'senses.json'), JSON.stringify(out));
// ancestors are only needed for taxonomy-based similarity, so they live in a second pack that is loaded on demand
fs.writeFileSync(path.join(OUT, 'ancestors.json'), JSON.stringify({ v: 1, base: nCore, syn: syn.slice(nCore).map(x => [x[0], x[2].split(',').slice(0, 3).join(','), x[3]]) }));
fs.writeFileSync(path.join(ROOT, 'data/lang/build/synset_index.json'), JSON.stringify(Object.fromEntries([...synIdx].filter(([, i]) => i < nCore))));
// frequency table for the whole corpus, used by the spelling and segmentation engines
fs.writeFileSync(path.join(ROOT, 'data/lang/build/wn_token_freq.tsv'), [...freq].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([w, n]) => w + '\t' + n).join('\n'));
const sz = f => (fs.statSync(path.join(OUT, f)).size / 1e6).toFixed(2) + ' MB';
console.log(JSON.stringify({ vocab_words: words.length, observed_nonlemma: observedAdded, core_lemmas: nw, synsets_in_pack: syn.length, word_pos_keys: Object.keys(idx).length, families: famsKept.length, vocab: sz('vocab.json'), senses: sz('senses.json'), ancestors: sz('ancestors.json'), core_synsets: nCore }, null, 1));
