'use strict';
/* Two-document conflict comparison. Compares extracted facts (amounts, dates, accounts, phones, emails, link hosts) and fee statements. It reports DIFFERENCES and conflicts; it never decides which
   document is genuine (that needs independent verification) and it says so. */
const IND = require('./indicators');
const norm = (i) => i.type === 'url' ? (i.host || i.normalised) : i.normalised;
function facts(doc) { const m = {}; for (const i of doc.indicators || []) (m[i.type] ||= new Set()).add(norm(i)); return m; }
const FEE_FREE = /\b(no (application |registration |processing )?fee|free of charge|without (any )?(payment|fee)|do not pay|never (ask|charge)|no payment)\b/i, FEE_PAY = /\b(pay|payment of|registration fee|processing fee|application fee|send)\b.{0,50}(?:₦|NGN|N\d|\$|account)/i;
const shingles = (t, n = 3) => { const w = String(t).toLowerCase().replace(/[^a-z0-9₦$ ]+/g, ' ').split(/\s+/).filter(Boolean); const s = new Set(); for (let i = 0; i + n <= w.length; i++) s.add(w.slice(i, i + n).join(' ')); return s; };
function compare(a, b) {
  const fa = facts(a), fb = facts(b), types = new Set([...Object.keys(fa), ...Object.keys(fb)]); const conflicts = [], shared = [], onlyA = [], onlyB = [];
  for (const t of types) { const A = fa[t] || new Set(), B = fb[t] || new Set(); const common = [...A].filter(x => B.has(x)); const da = [...A].filter(x => !B.has(x)), db = [...B].filter(x => !A.has(x)); if (common.length) shared.push({ type: t, values: common.slice(0, 10) }); if (da.length && db.length) conflicts.push({ type: t, in_a: da.slice(0, 10), in_b: db.slice(0, 10), note: 'both documents state a ' + t.replace('_', ' ') + ' but they differ' }); else { if (da.length) onlyA.push({ type: t, values: da.slice(0, 10) }); if (db.length) onlyB.push({ type: t, values: db.slice(0, 10) }); } }
  const ta = a.text || '', tb = b.text || '', fee = [];
  if ((FEE_FREE.test(ta) && FEE_PAY.test(tb)) || (FEE_FREE.test(tb) && FEE_PAY.test(ta))) fee.push('One document says there is no fee while the other asks for a payment.');
  const sa = shingles(ta), sb = shingles(tb), inter = [...sa].filter(x => sb.has(x)).length, jac = sa.size + sb.size - inter ? inter / (sa.size + sb.size - inter) : 0;
  const material = conflicts.filter(c => ['account_number', 'amount', 'phone', 'email', 'url', 'date'].includes(c.type)); const conflicting = !!(fee.length || material.length);
  return { conflicting, summary: conflicting ? 'The documents contradict each other on material points.' : 'No material factual conflict was found between the extracted facts.', fee_conflict: fee, conflicts, shared, only_in_a: onlyA, only_in_b: onlyB, text_similarity: +jac.toFixed(2), a: { sha256: a.sha256, kind: a.kind }, b: { sha256: b.sha256, kind: b.kind },
    limitations: ['This comparison cannot say which document is genuine; at most one of two conflicting documents can be, and possibly neither is. Verify with the purported issuer through an independent channel.', 'Only extracted facts are compared; wording nuance and layout are not.', 'Scanned pages depend on OCR accuracy.'] };
}
module.exports = { compare };
