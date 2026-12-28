/* Pattern matcher: evaluates pattern_lib patterns against a context built from the language analysis.
   Output is INDICATORS with evidence, never verdicts. Hard-negative patterns can only dampen scores. */
const { PATTERNS, LEGIT } = require('./pattern_lib');
/** ctx = {acts, text, concepts:{NAME:weight}, flags:{impersonation,risky_url,url,money,phone,account_no}, discourse:Set, deadlineHours} */
function buildContext(r) {
  const ents = r.entities || [], urls = ents.filter(e => e.type === 'url'); const concepts = {};
  for (const s of (r.conceptsBySentence || [])) for (const h of s) concepts[h.concept] = (concepts[h.concept] || 0) + h.weight;
  const flags = { impersonation: (r.claims || []).some(c => c.verdict === 'impersonation-indicators'), risky_url: urls.some(u => (u.risk || 0) >= 0.5), url: urls.length > 0, money: ents.some(e => e.type === 'money') || (concepts.MONEY || 0) > 0, phone: ents.some(e => e.type === 'phone'), account_no: ents.some(e => e.type === 'account_number' || e.type === 'phone') };
  const disc = new Set([...(r.discourse ? r.discourse.contradictions.map(c => c.kind) : []), ...(r.discourse ? r.discourse.chain.map(c => c.kind) : [])]);
  const t = r.temporal || {}; return { acts: r.acts || {}, text: String(r.repaired || '').toLowerCase(), concepts, flags, discourse: disc, deadlineHours: t.soonestHours, hasDeadline: !!t.hasDeadline };
}
function test(cond, ctx, ev) {
  if (cond.or) { for (const c of cond.or) if (test(c, ctx, ev)) return true; return false; }
  if (cond.and) { for (const c of cond.and) if (!test(c, ctx, ev)) return false; return true; }
  if (cond.not) return !test(cond.not, ctx, null);
  if (cond.a) { const v = ctx.acts[cond.a] || 0; if (v >= (cond.min || 0.5)) { ev && ev.push('act ' + cond.a + ' (' + v.toFixed(2) + ')'); return true; } return false; }
  if (cond.c) { if ((ctx.concepts[cond.c] || 0) >= 0.5) { ev && ev.push('concept ' + cond.c); return true; } return false; }
  if (cond.x) { const m = ctx.text.match(cond.x); if (m) { ev && ev.push('text "' + m[0].slice(0, 40) + '"'); return true; } return false; }
  if (cond.e) { if (ctx.flags[cond.e]) { ev && ev.push('entity ' + cond.e); return true; } return false; }
  if (cond.d) { if (ctx.discourse.has(cond.d)) { ev && ev.push('discourse ' + cond.d); return true; } return false; }
  if (cond.t) { if (ctx.hasDeadline && ctx.deadlineHours !== null && ctx.deadlineHours <= 48) { ev && ev.push('deadline <= 48h'); return true; } return false; }
  return false;
}
function evalPattern(p, ctx) {
  const ev = []; for (const b of p.blockers || []) if (test(b, ctx, null)) return null;
  for (const r of p.requires) if (!test(r, ctx, ev)) return null;
  const any = p.anyOf || []; let anyHit = 0; for (const a of any) if (test(a, ctx, ev)) anyHit++; if (any.length && anyHit < (p.minAny || 1)) return null;
  let score = p.base; const sup = []; for (const s of p.supports || []) { const e2 = []; if (test(s.c, ctx, e2)) { score += s.w; sup.push(e2[0] || 'support'); } }
  return { score: Math.min(0.99, score), evidence: ev.concat(sup.map(x => '+ ' + x)) };
}
/** Returns {matches, legitSignals, dampening, top, status}. */
function match(r) {
  const ctx = buildContext(r), legitSignals = []; let keep = 1;
  for (const l of LEGIT) { const ev = []; let ok = true; for (const b of l.blockers || []) if (test(b, ctx, null)) { ok = false; break; } if (!ok) continue; for (const q of l.requires) if (!test(q, ctx, ev)) { ok = false; break; } if (ok) { legitSignals.push({ id: l.id, description: l.desc, evidence: ev, dampen: l.dampen }); keep *= 1 - l.dampen; } }
  const dampening = Math.min(0.85, 1 - keep), matches = [];
  for (const p of PATTERNS) { const e = evalPattern(p, ctx); if (!e) continue; const adj = e.score * (1 - dampening) * (0.6 + 0.4 * p.severity); matches.push({ id: p.id, family: p.family, mechanism: p.mechanism, description: p.desc, score: +adj.toFixed(3), rawScore: +e.score.toFixed(3), status: adj >= 0.6 ? 'strong-indicator' : adj >= 0.4 ? 'indicator' : 'weak-indicator', evidence: e.evidence, severity: p.severity }); }
  matches.sort((a, b) => b.score - a.score);
  return { matches, legitSignals, dampening: +dampening.toFixed(3), top: matches[0] || null, families: [...new Set(matches.map(m => m.family))] };
}
module.exports = { match, buildContext, PATTERNS, LEGIT, test };
