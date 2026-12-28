/* Expands overlay/src/lib/lang/data/concepts_seed.json through Open English WordNet.
     node tools/lang/build_concepts.js --words   -> data/lang/domain_words.txt  (words the on-device sense pack must contain; run before build_packs.js)
     node tools/lang/build_concepts.js           -> overlay/src/lib/lang/data/concepts.json (needs data/lang/build/synset_index.json from build_packs.js)
   A seed "word#pos~kw1|kw2" takes only senses whose definition mentions a keyword; without keywords it takes the three most frequent senses.
   Concept membership is by SYNSET, so at run time a word counts only when its disambiguated sense belongs to the concept. */
const fs = require('fs'), path = require('path'), { DatabaseSync } = require('node:sqlite');
const ROOT = path.join(__dirname, '../..'), DATA = path.join(ROOT, 'overlay/src/lib/lang/data');
const seed = require(path.join(DATA, 'concepts_seed.json'));
const db = new DatabaseSync(path.join(ROOT, 'data/lang/lexicon/holdon_lexicon.sqlite'), { readOnly: true });
const qs = db.prepare("SELECT s.synset_id id, s.rank rk, y.definition def, y.pos p FROM sense s JOIN entry e ON e.id=s.entry_id JOIN synset y ON y.id=s.synset_id WHERE e.lemma_lc=? AND (e.pos=? OR (?='a' AND e.pos='s')) ORDER BY s.rank");
const qm = db.prepare('SELECT e.lemma_lc w FROM sense s JOIN entry e ON e.id=s.entry_id WHERE s.synset_id=?');
const qsim = db.prepare("SELECT dst FROM synset_rel WHERE src=? AND rel='similar'");
const out = {}, words = new Set();
const tokens = s => (s.toLowerCase().match(/[a-z]+/g) || []);
for (const [name, c] of Object.entries(seed.concepts)) {
  const syn = new Map(), lem = {};
  for (const sd of c.seeds) {
    const [head, kw] = sd.split('~'), [w, pos] = head.split('#'); const kws = kw ? kw.split('|') : null;
    lem[w + '#' + pos] = 1; tokens(w).forEach(t => words.add(t));
    const rows = qs.all(w.toLowerCase(), pos, pos); let pick = kws ? rows.filter(r => kws.some(k => r.def.toLowerCase().includes(k))) : rows.slice(0, 3);
    for (const r of pick) {
      if (!syn.has(r.id) || syn.get(r.id) < 1) syn.set(r.id, 1);
      for (const m of qm.all(r.id)) { if (!syn.has(r.id)) syn.set(r.id, 1); const key = m.w + '#' + (r.p === 's' ? 'a' : r.p); if (!(key in lem)) lem[key] = 0.85; if (!/\s/.test(m.w)) words.add(m.w); }
      if (r.p === 'a' || r.p === 's') for (const x of qsim.all(r.id)) { if (!syn.has(x.dst)) syn.set(x.dst, 0.6); for (const m of qm.all(x.dst)) { const key = m.w + '#a'; if (!(key in lem)) lem[key] = 0.6; if (!/\s/.test(m.w)) words.add(m.w); } }
    }
  }
  for (const p of c.phrases) tokens(p).forEach(t => words.add(t));
  out[name] = { kind: c.kind, syn, lem, phrases: c.phrases };
}
if (process.argv.includes('--words')) { fs.writeFileSync(path.join(ROOT, 'data/lang/domain_words.txt'), [...words].filter(w => w.length > 1).sort().join('\n')); console.log('domain words', words.size); process.exit(0); }
const idxFile = path.join(ROOT, 'data/lang/build/synset_index.json'); if (!fs.existsSync(idxFile)) { console.error('run build_packs.js first'); process.exit(1); }
const sidx = JSON.parse(fs.readFileSync(idxFile, 'utf8')), res = { v: 1, source: 'concepts_seed.json expanded through Open English WordNet 2024 (CC BY 4.0)', concepts: {} }; let miss = 0, tot = 0;
for (const [name, c] of Object.entries(out)) {
  const idx = {}; for (const [id, w] of c.syn) { tot++; if (sidx[id] !== undefined) idx[sidx[id]] = w; else miss++; }
  res.concepts[name] = { kind: c.kind, syn: idx, lem: c.lem, phrases: c.phrases };
}
fs.writeFileSync(path.join(DATA, 'concepts.json'), JSON.stringify(res));
console.log('concepts', Object.keys(res.concepts).length, 'synsets', tot, 'not in core pack', miss, (fs.statSync(path.join(DATA, 'concepts.json')).size / 1e3).toFixed(0) + ' KB');
