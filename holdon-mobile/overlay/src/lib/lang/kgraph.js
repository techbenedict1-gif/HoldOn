/* Persistent typed fact graph with evidence provenance (RULE-BASED extraction; NOT an open-domain relation extractor).
   Fact: {id,s,p,o,polarity:'pos'|'neg',status,observations[{source,ts,method,sentence}],validFrom,validTo,condition,history[]}.
   Status: unverified (1 independent source) | corroborated (>=2 DISTINCT sources) | verified (only via verify()) | disputed (contradicted) | retracted.
   Repeating a claim from the same source adds an observation but NEVER corroboration. Extracted text is never 'verified'.
   Inference is per-relation and explicit (RULES). OWNS chains give INDIRECT ownership only; CAUSES is never chained.
   Storage: pluggable adapter {load():string|null, save(string)}; MemoryStore here, node FileStore in tools/kg/filestore.js (mobile supplies an AsyncStorage adapter; this runtime file uses no fs). Schema versioned with migration. */
const SCHEMA = 2;
// Explicit inference rules. Anything not listed here is NOT inferred.
const RULES = {
  IS_A: { chain: 'same', why: 'taxonomic subsumption is transitive' },
  PART_OF: { chain: 'same', why: 'part-whole (physical/organisational part) composes' },
  LOCATED_IN: { chain: 'same', why: 'spatial containment composes' },
  SUBSIDIARY_OF: { chain: 'INDIRECT_SUBSIDIARY_OF', why: 'controls through intermediaries, not direct' },
  OWNS: { chain: 'OWNS_INDIRECTLY', why: 'indirect ownership is not direct ownership; control and operation are not implied' },
  CAUSES: null, WORKS_FOR: null, OPERATES: null, CREATED_BY: null, USED_FOR: null
};
const REL = Object.keys(RULES);
const N = '((?:[Aa]n?|[Tt]he)\\s+[a-z][\\w-]*(?:\\s+[a-z][\\w-]*)?|[A-Z][\\w-]*(?:\\s+[A-Z0-9][\\w-]*)*)';
const P = (re, fn) => [new RegExp('^' + re + '$'), fn];
const PATTERNS = [
  P(`${N}\\s+(?:is|are)\\s+not\\s+an?\\s+([a-z][\\w -]*?)`, m => ['IS_A', m[1], m[2], 'neg']),
  P(`${N}\\s+(?:is|are)\\s+an?\\s+([a-z][\\w -]*?)`, m => ['IS_A', m[1], m[2]]),
  P(`${N}\\s+(?:does\\s+not|doesn't|did\\s+not|didn't)\\s+work\\s+for\\s+${N}`, m => ['WORKS_FOR', m[1], m[2], 'neg']),
  P(`${N}\\s+works?\\s+for\\s+${N}`, m => ['WORKS_FOR', m[1], m[2]]),
  P(`${N}\\s+(?:does\\s+not|doesn't|did\\s+not|didn't)\\s+own\\s+${N}`, m => ['OWNS', m[1], m[2], 'neg']),
  P(`${N}\\s+(?:owns|owned)\\s+(?:an?\\s+)?(?:subsidiary|company|firm)\\s+(?:called|named)\\s+${N}`, m => ['OWNS', m[1], m[2]]),
  P(`${N}\\s+(?:owns|owned)\\s+${N}`, m => ['OWNS', m[1], m[2]]),
  P(`${N}\\s+(?:does\\s+not|doesn't|did\\s+not|didn't)\\s+(?:operate|run)\\s+${N}`, m => ['OPERATES', m[1], m[2], 'neg']),
  P(`${N}\\s+(?:operates|runs|operated)\\s+${N}`, m => ['OPERATES', m[1], m[2]]),
  P(`${N}\\s+is\\s+part\\s+of\\s+${N}`, m => ['PART_OF', m[1], m[2]]),
  P(`${N}\\s+is\\s+located\\s+in\\s+${N}`, m => ['LOCATED_IN', m[1], m[2]]),
  P(`${N}\\s+is\\s+a\\s+subsidiary\\s+of\\s+${N}`, m => ['SUBSIDIARY_OF', m[1], m[2]]),
  P(`${N}\\s+causes?\\s+${N}`, m => ['CAUSES', m[1], m[2]]),
  P(`${N}\\s+(?:was\\s+)?created\\s+by\\s+${N}`, m => ['CREATED_BY', m[1], m[2]])
];
const norm = s => String(s).replace(/^(?:an?|the)\s+/i, '').trim().toLowerCase();
class MemoryStore { constructor(s) { this.s = s || null; } load() { return this.s; } save(x) { this.s = x; } }
function migrate(d) {
  if (!d) return { schema: SCHEMA, n: 0, facts: [], aliases: {} };
  if (!d.schema) { // v1 (in-memory) -> v2
    d = { schema: 2, n: d.n || 0, aliases: {}, facts: (d.facts || []).map(f => ({ id: f.id, s: f.s, p: f.p, o: f.o, polarity: 'pos', status: 'unverified', observations: [{ source: f.source || 'unknown', ts: f.ts || 0, method: 'migrated', sentence: f.sentence }], validFrom: null, validTo: null, condition: null, history: [{ ts: Date.now(), event: 'migrated_from_v1' }] })) };
  }
  if (d.schema > SCHEMA) throw new Error('knowledge file is newer than this engine (schema ' + d.schema + ')');
  return d;
}
class KG {
  constructor(store) { this.store = store || null; const raw = this.store ? this.store.load() : null; const d = migrate(raw ? JSON.parse(raw) : null); this.facts = d.facts; this.n = d.n; this.aliases = d.aliases || {}; if (raw && JSON.parse(raw).schema !== SCHEMA) this._save(); }
  _save() { if (this.store) this.store.save(JSON.stringify({ schema: SCHEMA, n: this.n, facts: this.facts, aliases: this.aliases })); }
  canon(x) { x = norm(x); return this.aliases[x] || x; }
  // Alias resolution is an explicit, logged decision. Similar-looking names are NEVER merged automatically.
  alias(a, canonical, by = 'manual') { this.aliases[norm(a)] = norm(canonical); this._save(); return { alias: norm(a), canonical: norm(canonical), by }; }
  _conf(f) { const ds = new Set(f.observations.map(o => o.source)).size; return f.status === 'verified' ? 0.95 : f.status === 'disputed' ? Math.min(0.3, 0.9 * (1 - Math.pow(0.5, ds))) : +(0.9 * (1 - Math.pow(0.5, ds))).toFixed(2); }
  add(s, p, o, meta = {}) {
    if (!(p in RULES)) throw new Error('unknown relation ' + p); s = this.canon(s); o = this.canon(o); const pol = meta.polarity || 'pos'; const src = meta.source || 'unknown';
    const same = this.facts.find(f => f.s === s && f.p === p && f.o === o && f.polarity === pol && f.status !== 'retracted' && f.validFrom == (meta.validFrom || null) && f.validTo == (meta.validTo || null) && f.condition == (meta.condition || null));
    const obs = { source: src, ts: meta.ts || Date.now(), method: meta.method || 'manual', sentence: meta.sentence };
    let f; if (same) { f = same; f.observations.push(obs); if (f.status === 'unverified' && new Set(f.observations.map(x => x.source)).size >= 2) f.status = 'corroborated'; }
    else { f = { id: ++this.n, s, p, o, polarity: pol, status: 'unverified', observations: [obs], validFrom: meta.validFrom || null, validTo: meta.validTo || null, condition: meta.condition || null, history: [{ ts: Date.now(), event: 'created' }] }; this.facts.push(f); }
    // contradiction: same triple with opposite polarity and overlapping validity
    for (const g of this.facts) if (g !== f && g.s === s && g.p === p && g.o === o && g.polarity !== pol && g.status !== 'retracted' && this._overlap(f, g)) { for (const x of [f, g]) if (x.status !== 'verified') { x.status = 'disputed'; x.history.push({ ts: Date.now(), event: 'disputed_by', other: (x === f ? g : f).id }); } }
    f.confidence = this._conf(f); this._save(); return f;
  }
  _overlap(a, b) { const s1 = a.validFrom || -Infinity, e1 = a.validTo || Infinity, s2 = b.validFrom || -Infinity, e2 = b.validTo || Infinity; return s1 <= e2 && s2 <= e1; }
  verify(id, by, evidence) { const f = this.facts.find(x => x.id === id); if (!f || !by || !evidence) return false; f.status = 'verified'; f.history.push({ ts: Date.now(), event: 'verified', by, evidence }); f.confidence = this._conf(f); this._save(); return true; }
  retract(id, reason) { const f = this.facts.find(x => x.id === id); if (!f) return false; f.retracted = true; f.status = 'retracted'; f.history.push({ ts: Date.now(), event: 'retracted', reason }); this._save(); return true; }
  correct(id, o, by) { const f = this.facts.find(x => x.id === id); if (!f) return null; this.retract(id, 'corrected to ' + o + ' by ' + by); return this.add(f.s, f.p, o, { source: by, method: 'correction' }); }
  // user-controlled deletion: removes every observation from a source; facts left with no observations are deleted outright.
  forget(source) { let removed = 0; for (const f of this.facts) { const b = f.observations.length; f.observations = f.observations.filter(o => o.source !== source); removed += b - f.observations.length; if (f.status === 'corroborated' && new Set(f.observations.map(x => x.source)).size < 2) f.status = 'unverified'; f.confidence = this._conf(f); } this.facts = this.facts.filter(f => f.observations.length); this._save(); return removed; }
  ingest(text, source = 'user_text') {
    const out = [], skipped = [];
    for (const raw of String(text).split(/(?<=[.!?])\s+/)) { const sent = raw.trim().replace(/[.!?]+$/, ''); if (!sent) continue; let hit = false;
      for (const [re, fn] of PATTERNS) { const m = sent.match(re); if (m) { const [p, s, o, pol] = fn(m); out.push(this.add(s, p, o, { source, sentence: sent, method: 'regex_pattern', polarity: pol === 'neg' ? 'neg' : 'pos' })); hit = true; break; } }
      if (!hit) skipped.push(sent); }
    return { added: out, skipped };
  }
  live(f) { return f.status !== 'retracted' && f.status !== 'disputed'; }
  direct(s, p, o, at) { s = s && this.canon(s); o = o && this.canon(o); return this.facts.filter(f => f.status !== 'retracted' && f.polarity === 'pos' && (!s || f.s === s) && (!p || f.p === p) && (!o || f.o === o) && (at == null || ((f.validFrom || -Infinity) <= at && at <= (f.validTo || Infinity)))); }
  closure(p, from) {
    const rule = RULES[p]; if (!rule) return []; const res = [], seen = new Set([from]); const label = rule.chain === 'same' ? p : rule.chain;
    const walk = (cur, chain) => { for (const f of this.direct(cur, p)) { if (!this.live(f) || seen.has(f.o)) continue; seen.add(f.o); const c = chain.concat(f); if (c.length > 1) res.push({ s: from, p: label, o: f.o, status: 'inferred', hops: c.length, via: c.map(x => x.id), confidence: +Math.min(...c.map(x => x.confidence || 0.5)).toFixed(2), rule: rule.why, independentSources: new Set(c.flatMap(x => x.observations.map(o => o.source))).size }); walk(f.o, c); } };
    walk(from, []); return res;
  }
  holds(s, p, o, at) {
    s = this.canon(s); o = this.canon(o); const d = this.direct(s, p, o, at)[0];
    const neg = this.facts.find(f => f.polarity === 'neg' && f.s === s && f.p === p && f.o === o && f.status !== 'retracted');
    if (d && d.status === 'disputed') return { answer: 'disputed', fact: d.id, note: 'a contradicting statement exists' };
    if (d) return { answer: 'yes', status: d.status === 'verified' ? 'verified' : 'stated', fact: d.id, confidence: d.confidence, independentSources: new Set(d.observations.map(x => x.source)).size, verification: d.status };
    if (neg) return { answer: 'no', status: 'stated_negative', fact: neg.id, confidence: neg.confidence, verification: neg.status };
    const rule = RULES[p]; if (rule) { const r = this.closure(p, s).find(x => x.o === o); if (r) return rule.chain === 'same' ? { answer: 'yes', status: 'inferred', via: r.via, hops: r.hops, confidence: r.confidence, rule: r.rule } : { answer: 'unknown', note: `only ${r.p} is derivable (${r.rule}); direct ${p} is not established`, indirect: r }; }
    return { answer: 'unknown', note: 'not stated and not derivable; absence of a fact is not evidence it is false' };
  }
  contradictions() { return this.facts.filter(f => f.status === 'disputed'); }
  ask(q) {
    q = q.trim().replace(/\?+$/, ''); let m; const verbs = { operates: 'OPERATES', runs: 'OPERATES', owns: 'OWNS' };
    if ((m = q.match(/^(?:which\s+\w+|who|what)\s+(operates|runs|owns)\s+(.+)$/i))) { const p = verbs[m[1].toLowerCase()], o = this.canon(m[2]); const hits = this.direct(null, p, o).filter(f => this.live(f)); const ind = p === 'OWNS' ? [...new Set(this.facts.filter(f => f.p === 'OWNS' && f.polarity === 'pos').map(f => f.s))].flatMap(s => this.closure('OWNS', s).filter(x => x.o === o)) : []; return { relation: p, object: o, answers: hits.map(h => ({ value: h.s, status: h.status === 'verified' ? 'verified' : 'stated', verification: h.status, fact: h.id, confidence: h.confidence, independentSources: new Set(h.observations.map(x => x.source)).size })).concat(ind.map(h => ({ value: h.s, status: 'inferred', relation: 'OWNS_INDIRECTLY', via: h.via, confidence: h.confidence }))), note: hits.length || ind.length ? undefined : 'no fact found' }; }
    if ((m = q.match(/^(?:who|what|which\s+\w+)\s+does\s+(.+?)\s+(operate|own|run)$/i))) { const p = /own/i.test(m[2]) ? 'OWNS' : 'OPERATES', s = this.canon(m[1]); return { relation: p, subject: s, answers: this.direct(s, p).filter(f => this.live(f)).map(h => ({ value: h.o, status: 'stated', fact: h.id })).concat(this.closure(p, s).map(x => ({ value: x.o, status: 'inferred', relation: x.p, via: x.via }))) }; }
    if ((m = q.match(/^(?:is|are)\s+(?:an?\s+|the\s+)?([\w-]+(?:\s+[\w-]+)?)\s+(?:an?\s+)(.+)$/i))) { const r = this.holds(m[1], 'IS_A', m[2]); return { relation: 'IS_A', subject: this.canon(m[1]), object: this.canon(m[2]), ...r }; }
    return { answers: [], note: 'question form not supported' };
  }
  explain(id) { return this.facts.find(f => f.id === id); }
}
module.exports = { KG, RULES, REL, MemoryStore, SCHEMA, migrate };
