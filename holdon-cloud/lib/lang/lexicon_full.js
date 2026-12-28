/* Server/build-time adapter for the full SQLite lexicon (data/lang/lexicon/holdon_lexicon.sqlite, ~122 MB, 161,705 entries / 212,478 senses / 120,630 synsets).
   Uses node:sqlite (Node >= 22). Not bundled into the app: the on-device core pack covers common words; call attach() on the cloud service to extend it. */
const path = require('path'); let DB = null, ST = {};
function open(file) {
  const { DatabaseSync } = require('node:sqlite'); file = file || process.env.HOLDON_LEXICON_DB || path.join(__dirname, '..', '..', '..', '..', 'data', 'lang', 'lexicon', 'holdon_lexicon.sqlite'); DB = new DatabaseSync(file, { readOnly: true });
  ST.entries = DB.prepare("select e.id, e.pos from entry e where e.lemma_lc = ? order by e.pos");
  ST.senses = DB.prepare("select s.rank, y.id synset, y.pos, y.lexname, y.definition from sense s join entry e on e.id = s.entry_id join synset y on y.id = s.synset_id where e.lemma_lc = ? and (? = '' or e.pos = ?) order by e.pos, s.rank");
  ST.members = DB.prepare("select e.lemma from sense s join entry e on e.id = s.entry_id where s.synset_id = ? order by s.rank");
  ST.examples = DB.prepare("select text from example where synset_id = ?"); ST.rel = DB.prepare("select rel, dst from synset_rel where src = ?"); ST.forms = DB.prepare("select f.form from form f join entry e on e.id = f.entry_id where e.lemma_lc = ?");
  ST.pron = DB.prepare("select p.ipa from pron p join entry e on e.id = p.entry_id where e.lemma_lc = ?"); ST.count = DB.prepare("select (select count(*) from entry) e, (select count(*) from sense) s, (select count(*) from synset) y, (select count(*) from synset_rel) r");
  return DB;
}
const need = () => { if (!DB) open(); return DB; };
/** Full dictionary entry: every sense of a word with definition, examples, synonyms and relations. */
function define(word, pos = '') {
  need(); const w = String(word).toLowerCase().trim(); const rows = ST.senses.all(w, pos, pos);
  return rows.map(r => ({ rank: r.rank, pos: r.pos, domainFile: r.lexname, definition: r.definition, synonyms: ST.members.all(r.synset).map(x => x.lemma).filter(l => l.toLowerCase() !== w), examples: ST.examples.all(r.synset).map(x => x.text), synset: r.synset,
    relations: ST.rel.all(r.synset).reduce((o, x) => { (o[x.rel] = o[x.rel] || []).push(x.dst); return o; }, {}) }));
}
function words(synsetId) { need(); return ST.members.all(synsetId).map(x => x.lemma); }
const forms = w => { need(); return ST.forms.all(String(w).toLowerCase()).map(x => x.form); };
const pronunciations = w => { need(); return ST.pron.all(String(w).toLowerCase()).map(x => x.ipa); };
const counts = () => { need(); const r = ST.count.get(); return { entries: r.e, senses: r.s, synsets: r.y, synsetRelations: r.r }; };
/** Plugs the full database into the tiered lexicon API as its fallback. */
function attach() { need(); require('./lexicon').attachFull({ define, words, forms, pronunciations, counts }); return counts(); }
const close = () => { if (DB) DB.close(); DB = null; };
module.exports = { open, define, words, forms, pronunciations, counts, attach, close };
