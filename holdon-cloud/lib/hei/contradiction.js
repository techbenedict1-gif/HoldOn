'use strict';
/* Contradiction investigation across evidence records (and the submission). Same-topic sentences (token overlap) that give different values of the same attribute type conflict.
   Resolution NEVER favours whichever appeared first: authority class decides, then publication date within equal authority; otherwise the conflict is preserved as unresolved. */
const C = require('./claims'), L = require('./lineage'), { freshness } = require('./evidence');
const TYPES = ['money', 'date', 'phone', 'email', 'account'];
const sents = (text) => C.splitSentences(text).slice(0, 200);
function find(items) {
  // items: [{id, label, text, authority_rank, published, source_class, lineage?}]
  const rows = []; for (const it of items) for (const s of sents(it.text)) { const v = {}; for (const t of TYPES) { const x = [...new Set([...s.matchAll(C.RE[t])].map(m => C.norm(m[0], t)))]; if (x.length) v[t] = x; } if (Object.keys(v).length) rows.push({ it, s, v, sh: L.shingles(s, 2) }); }
  const out = [], seen = new Set();
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) { const a = rows[i], b = rows[j]; if (a.it.id === b.it.id) continue; if (L.jac(a.sh, b.sh) < .25) continue;
    for (const t of TYPES) if (a.v[t] && b.v[t] && !a.v[t].some(x => b.v[t].includes(x))) { const key = [t, a.it.id, b.it.id, a.v[t].join(), b.v[t].join()].join('|'); if (seen.has(key)) continue; seen.add(key); out.push(resolve({ attribute: t, a: { source: a.it.id, label: a.it.label, values: a.v[t], sentence: a.s.slice(0, 220), rank: a.it.authority_rank, class: a.it.source_class, published: a.it.published }, b: { source: b.it.id, label: b.it.label, values: b.v[t], sentence: b.s.slice(0, 220), rank: b.it.authority_rank, class: b.it.source_class, published: b.it.published } })); } }
  return { contradictions: out, unresolved: out.filter(c => c.status === 'unresolved').length };
}
function resolve(c) {
  const { a, b } = c, dr = (a.rank ?? 1) - (b.rank ?? 1); let status = 'unresolved', favoured = null, basis = 'equal authority and no usable dates: conflict preserved for a human';
  if (Math.abs(dr) >= 2) { favoured = dr > 0 ? a.source : b.source; status = 'resolved_by_authority'; basis = `higher-authority source (${dr > 0 ? a.class : b.class}) preferred; the other is ${dr > 0 ? b.class : a.class}. Superseded-announcement possibility not excluded: check dates`; }
  else if (a.published && b.published && a.published !== b.published) { const newer = Date.parse(a.published) > Date.parse(b.published) ? a : b; favoured = newer.source; status = 'resolved_by_recency'; basis = `similar authority; newer source (${newer.published}) preferred, which could be a legitimate update`; }
  return { ...c, status, favoured_source: favoured, basis, outdated_risk: [a, b].some(x => ['older_than_year'].includes(freshness(x.published))) };
}
module.exports = { find };
