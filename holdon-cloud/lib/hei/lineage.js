'use strict';
/* Source lineage / duplicate detection. Ten sites repeating one article = ONE lineage. Method: word-5-shingle Jaccard + simhash on normalised text; texts above threshold join a cluster
   (copy), recording which looks like the earliest (by publication date, else retrieval order, flagged as uncertain). Independent corroboration = number of distinct clusters whose publishers differ. */
const crypto = require('crypto');
const toks = t => String(t).toLowerCase().replace(/https?:\/\/\S+/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
const shingles = (t, k = 5) => { const w = toks(t), s = new Set(); for (let i = 0; i + k <= w.length; i++) s.add(w.slice(i, i + k).join(' ')); if (!s.size && w.length) s.add(w.join(' ')); return s; };
const jac = (a, b) => { if (!a.size || !b.size) return 0; let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i); };
function simhash(t) { const v = new Array(64).fill(0); for (const s of shingles(t, 3)) { const h = crypto.createHash('md5').update(s).digest(); for (let b = 0; b < 64; b++) v[b] += (h[b >> 3] >> (b & 7)) & 1 ? 1 : -1; } return v.map(x => x > 0 ? '1' : '0').join(''); }
const ham = (a, b) => { let d = 0; for (let i = 0; i < 64; i++) if (a[i] !== b[i]) d++; return d; };
/** items: [{id, text, publisher, published?, retrieved_at?}] -> {clusters:[{id,members,earliest,earliest_basis}], independent_count, copies} */
function cluster(items, { threshold = .55 } = {}) {
  const sh = items.map(i => shingles(i.text)); const sim = items.map(i => simhash(i.text)); const parent = items.map((_, i) => i); const find = x => parent[x] === x ? x : (parent[x] = find(parent[x]));
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (jac(sh[i], sh[j]) >= threshold || (ham(sim[i], sim[j]) <= 6 && Math.min(sh[i].size, sh[j].size) > 8 && jac(sh[i], sh[j]) >= .35)) parent[find(j)] = find(i);
  const g = {}; items.forEach((it, i) => (g[find(i)] ||= []).push(it)); const clusters = Object.values(g).map((m, k) => { const dated = m.filter(x => x.published).sort((a, b) => Date.parse(a.published) - Date.parse(b.published)); const earliest = dated[0] || m[0]; return { id: 'L' + (k + 1), members: m.map(x => x.id), publishers: [...new Set(m.map(x => x.publisher))], earliest: earliest.id, earliest_basis: dated[0] ? 'publication date' : 'retrieval order (publication dates unavailable: origin uncertain)' }; });
  return { clusters, independent_count: clusters.length, copies: items.length - clusters.length, note: 'independent corroboration counts distinct lineages, not pages' };
}
module.exports = { cluster, jac, shingles };
