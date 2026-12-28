/* Semantic knowledge graph. Node kinds: word -> sense(synset) -> concept -> domain; entity -> domain/type; plus lexical relations
   (synonym, antonym, hypernym, derivation family) taken from Open English WordNet and the authored concept/entity tables.
   API: node('word:verify'), neighbors(id, {kind}), path(a, b), explainWord(w). Built lazily from the packs; nothing is invented. */
const L = require('./lexicon'), Sm = require('./semantic'), En = require('./entities'), D = require('./data');
const domains = () => D.get('domains').domains;
let DIDX = null; const domIndex = () => { if (DIDX) return DIDX; DIDX = new Map(); for (const [d, v] of Object.entries(domains())) for (const w of v.words) { if (!DIDX.has(w)) DIDX.set(w, []); DIDX.get(w).push(d); } return DIDX; };
const CONC = () => Sm.concepts();
function wordDomains(w) { return (domIndex().get(String(w).toLowerCase()) || []); }
function wordConcepts(w, pos) { const out = []; CONC(); for (const [name, c] of Object.entries(Sm.concepts())) for (const k of Object.keys(c.lem)) { const [lw, lp] = k.split('#'); if (lw === w && (!pos || lp === pos)) out.push({ concept: name, kind: c.kind, seed: c.lem[k] >= 0.99 }); } return out; }
/** Everything the graph knows about a word, with edge types. */
function explainWord(w, pos) {
  w = String(w).toLowerCase(); const senses = [].concat(...(pos ? [L.senses(w, pos)] : ['n', 'v', 'a', 'r'].map(p => L.senses(w, p))));
  return { word: w, inPack: L.has(w), senses: senses.map(s => ({ id: s.id, pos: s.pos, domainFile: s.lexname, gloss: s.gloss, synonyms: (s.members || []).filter(m => m !== w), antonyms: s.antonyms || [], hypernyms: (L.chain(s.id) || []).slice(1, 4).map(id => { const r = L.synRow(id); return r ? { id, gloss: r.gloss, members: r.members } : { id }; }) })),
    family: L.family(w), concepts: wordConcepts(w, pos), domains: wordDomains(w), entity: En.isKnownName(w) ? En.byId ? true : true : false };
}
function neighbors(id, opt = {}) {
  const [kind, val] = String(id).split(/:(.*)/s); const out = [];
  if (kind === 'word') { const e = explainWord(val); for (const s of e.senses) out.push({ rel: 'has-sense', to: 'sense:' + s.id, pos: s.pos, label: s.gloss }); for (const c of e.concepts) out.push({ rel: 'evokes', to: 'concept:' + c.concept, label: c.kind }); for (const d of e.domains) out.push({ rel: 'belongs-to-domain', to: 'domain:' + d }); for (const f of e.family) out.push({ rel: 'morphological-family', to: 'word:' + f }); }
  else if (kind === 'sense') { const r = L.synRow(+val); if (r) { for (const m of r.members) out.push({ rel: 'lemma', to: 'word:' + m }); for (const h of (r.hypernyms || [])) out.push({ rel: 'hypernym', to: 'sense:' + h }); for (const a of (r.antonyms || [])) out.push({ rel: 'antonym', to: 'sense:' + a }); } }
  else if (kind === 'concept') { const c = CONC()[val]; if (c) { for (const k of Object.keys(c.lem).filter(k => c.lem[k] >= 0.99).slice(0, 60)) out.push({ rel: 'seed-word', to: 'word:' + k.split('#')[0] }); out.push({ rel: 'kind', to: 'kind:' + c.kind }); } }
  else if (kind === 'domain') { const d = domains()[val]; if (d) for (const w of d.words.slice(0, opt.limit || 80)) out.push({ rel: 'has-word', to: 'word:' + w }); }
  return opt.rel ? out.filter(x => x.rel === opt.rel) : out;
}
/** Breadth-first shortest path between two nodes (word:..., concept:..., domain:...), max depth 4. */
function path_(a, b, depth = 4) {
  const seen = new Map([[a, null]]); let frontier = [a];
  for (let d = 0; d < depth && frontier.length; d++) { const next = []; for (const n of frontier) for (const e of neighbors(n, { limit: 400 })) { if (seen.has(e.to)) continue; seen.set(e.to, { from: n, rel: e.rel }); if (e.to === b) { const p = []; let cur = b; while (cur !== a) { const s = seen.get(cur); p.unshift({ to: cur, rel: s.rel }); cur = s.from; } return [{ node: a }, ...p]; } next.push(e.to); } frontier = next.slice(0, 800); }
  return null;
}
module.exports = { explainWord, neighbors, path: path_, wordDomains, wordConcepts, domains };
