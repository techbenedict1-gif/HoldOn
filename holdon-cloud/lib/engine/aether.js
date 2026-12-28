/* AETHER investigator v1. Takes several pieces of evidence (messages, emails, notes), finds what connects them, rebuilds the order of events,
   and weighs competing explanations. Everything it says points back to numbered evidence items. It never names a person as guilty. Offline. */
const D = require('./detect'), E = require('./engine');

/** Deception genome: which building blocks of deception an item carries. */
function genome(a) {
  return [...new Set([...a.tactics.levers.map(l => l.t), ...a.tactics.asks.map(x => 'Asks for: ' + x.t.toLowerCase()), ...a.hits.filter(h => h.r.w >= 0.3).map(h => h.r.t)])];
}
function entities(text) {
  const out = [], add = (kind, value) => { if (value && !out.some(e => e.kind === kind && e.value === value)) out.push({ kind, value }); };
  (text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).forEach(v => add('email', v.toLowerCase().replace(/\.$/, '')));
  const rest = text.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, ' ');
  E.extractLinks(rest).forEach(l => { const u = E.analyzeURL(l); if (u && u.reg) add('website', u.reg); });
  (rest.match(/\b0x[a-fA-F0-9]{40}\b|\bbc1[a-z0-9]{25,60}\b|\bT[A-HJ-NP-Za-km-z1-9]{33}\b/g) || []).forEach(v => add('wallet', v));
  (rest.match(/(?:\+234|\b0)[789][01]\d[\s-]?\d{3}[\s-]?\d{4}\b|\+\d{1,3}[\s-]?\d[\d\s-]{6,12}\d/g) || []).forEach(v => add('phone', v.replace(/[\s-]/g, '').replace(/^\+234/, '0')));
  (rest.match(/(?<![\d+])\d{10}(?!\d)/g) || []).forEach(v => { if (!/^0[789][01]/.test(v)) add('account number', v); });
  (rest.match(/(?:[\u20a6$\u00a3\u20ac]|\bNGN\s?|\bN(?=\d))\s?\d[\d,]*(?:\.\d+)?k?|\b\d[\d,]*\s?(?:naira|dollars)\b|\b\d+k\b/gi) || []).forEach(v => add('amount', v.trim()));
  return out;
}
const LINKING = ['website', 'email', 'phone', 'account number', 'wallet'];
async function sha256(s) {
  const c = (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) || (typeof require === 'function' && require('crypto').webcrypto.subtle);
  const h = await c.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
/** items: [{ text, when?, source? }]. opts: { model, hash } */
async function investigate(items, opts = {}) {
  const hash = opts.hash || sha256;
  const evidence = [];
  for (const [i, it] of items.filter(x => x && String(x.text || '').trim()).entries()) {
    const text = String(it.text).trim(), a = D.assess(text, opts.model);
    evidence.push({ id: 'E' + (i + 1), order: i, when: it.when || null, source: it.source || null, text, sha256: await hash(text), state: a.state, alarm: a.alarm, probability: a.prob, genome: genome(a), entities: entities(text) });
  }
  const shared = new Map();
  for (const e of evidence) for (const x of e.entities) if (LINKING.includes(x.kind)) { const k = x.kind + '|' + x.value; if (!shared.has(k)) shared.set(k, { kind: x.kind, value: x.value, items: [] }); shared.get(k).items.push(e.id); }
  const connections = [...shared.values()].filter(c => c.items.length > 1).sort((a, b) => b.items.length - a.items.length);
  const timeline = evidence.slice().sort((a, b) => (a.when && b.when ? String(a.when).localeCompare(String(b.when)) : a.order - b.order)).map(e => ({ id: e.id, when: e.when, summary: e.text.slice(0, 90) + (e.text.length > 90 ? '...' : '') }));
  const bad = evidence.filter(e => e.alarm), unsure = evidence.filter(e => !e.alarm && e.state === 'verify'), calm = evidence.filter(e => !e.alarm && e.state !== 'verify');
  const ids = a => a.map(e => e.id).join(', ');
  const linkedBad = connections.filter(c => c.items.some(id => bad.some(b => b.id === id)));
  const hypotheses = [
    { name: 'A scam or deception attempt', for: [bad.length && 'Strong warning signs in ' + ids(bad), linkedBad.length && 'The same ' + linkedBad.map(c => c.kind + ' (' + c.value + ')').join(', ') + ' appears across several items', unsure.length && 'Weaker signs in ' + ids(unsure)].filter(Boolean), against: [calm.length && 'No clear warning signs in ' + ids(calm)].filter(Boolean) },
    { name: 'Ordinary, honest contact', for: [calm.length && ids(calm) + ' read as ordinary messages', !bad.length && 'No item raised an alarm'].filter(Boolean), against: [bad.length && ids(bad) + ' carry signs that honest contact rarely does'].filter(Boolean) }
  ];
  const share = evidence.length ? (bad.length + 0.4 * unsure.length) / evidence.length : 0;
  const verdict = !evidence.length ? 'No evidence yet' : bad.length && (bad.length >= 2 || share >= 0.5) ? 'The evidence points to a scam' : bad.length ? 'At least one item looks like a scam' : unsure.length ? 'Not enough to decide: verify first' : 'No strong signs of deception found';
  const strength = bad.length >= 2 && linkedBad.length ? 'strong' : bad.length ? 'moderate' : 'weak';
  const has = k => evidence.some(e => e.entities.some(x => x.kind === k));
  const missing = [!evidence.some(e => e.when) && 'Dates and times for each item', !evidence.some(e => e.source) && 'Where each item came from (sender, app, number)', !has('account number') && !has('wallet') && 'The account or wallet money was sent or requested to, if any', 'Bank or app records that confirm whether any money moved', 'An independent check with the real organisation or person, using contact details you found yourself'].filter(Boolean);
  const actions = bad.length ? ['Do not pay, reply or open links.', 'Keep the original messages and screenshots.', 'If you already paid or shared a code, call your bank now.', 'Report to your bank, the police cybercrime unit and the platform.'] : ['Confirm through a channel you already trust before paying or sharing anything.'];
  return { verdict, strength, evidence, connections, timeline, hypotheses, missing, actions };
}
function report(c) {
  const L = ['HOLDON AETHER INVESTIGATION', '', 'Finding: ' + c.verdict + ' (' + c.strength + ' evidence)', 'This is an automated reading of the items supplied. It is not proof and does not establish who is responsible.', '', 'COMPETING EXPLANATIONS'];
  for (const h of c.hypotheses) L.push(h.name, ...h.for.map(x => '  for: ' + x), ...h.against.map(x => '  against: ' + x));
  L.push('', 'CONNECTIONS', ...(c.connections.length ? c.connections.map(x => '- ' + x.kind + ' ' + x.value + ' in ' + x.items.join(', ')) : ['- none found']));
  L.push('', 'TIMELINE', ...c.timeline.map(t => '- ' + t.id + (t.when ? ' [' + t.when + ']' : '') + ' ' + t.summary));
  L.push('', 'EVIDENCE (SHA-256 shows whether a copy of the text has changed)');
  for (const e of c.evidence) L.push(e.id + (e.source ? ' from ' + e.source : ''), '  ' + e.sha256, '  ' + (e.genome.join('; ') || 'no deception markers'), '  "' + e.text + '"');
  L.push('', 'WHAT IS STILL MISSING', ...c.missing.map(x => '- ' + x), '', 'WHAT TO DO', ...c.actions.map(x => '- ' + x));
  return L.join('\n');
}
module.exports = { investigate, report, entities, genome };
