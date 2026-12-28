/* Emoji intelligence. Segmentation is a hand-written code-point scanner (no Intl.Segmenter / \p{} so it works on Hermes/Android); it is verified against Node's Intl.Segmenter in tests.
   Knowledge: names/categories/tags from github/gemoji (MIT) in data/emoji_kb.json. Pragmatic layer (valence, social function) is AUTHORED, small, and clearly separate (PRAG).
   interpret(text) returns SEVERAL plausible readings with plausibilities, never one confident answer, and never infers a person's psychological state. */
const D = require('./data');
const cp = s => s.codePointAt(0);
const isRI = c => c >= 0x1F1E6 && c <= 0x1F1FF, isSkin = c => c >= 0x1F3FB && c <= 0x1F3FF, isTag = c => c >= 0xE0020 && c <= 0xE007F, isVS = c => c === 0xFE0F || c === 0xFE0E;
const isPict = c => (c >= 0x1F300 && c <= 0x1FAFF) || (c >= 0x1F000 && c <= 0x1F2FF) || (c >= 0x2600 && c <= 0x27BF) || (c >= 0x2B00 && c <= 0x2BFF) || (c >= 0x2300 && c <= 0x23FF) || c === 0x203C || c === 0x2049 || c === 0x2122 || c === 0x2139 || c === 0x24C2 || (c >= 0x25AA && c <= 0x25FE) || c === 0x2934 || c === 0x2935 || (c >= 0x2190 && c <= 0x21AA) || c === 0x3030 || c === 0x303D || c === 0x3297 || c === 0x3299 || c === 0xA9 || c === 0xAE;
const TEXT_DEFAULT = c => c === 0xA9 || c === 0xAE || c === 0x203C || c === 0x2049 || c === 0x2122 || c === 0x2139 || (c >= 0x2190 && c <= 0x21AA) || c === 0x24C2 || (c >= 0x25AA && c <= 0x25FE && !(c === 0x25FD || c === 0x25FE || c === 0x25FB || c === 0x25FC)) || c === 0x2934 || c === 0x2935;
/** Split into [{text, emoji:boolean, start, end}] by grapheme-like clusters for emoji; non-emoji characters are returned as runs. */
function segment(str) {
  const cps = Array.from(str), out = []; let i = 0, off = 0, run = '', runStart = 0;
  const flush = () => { if (run) { out.push({ text: run, emoji: false, start: runStart, end: runStart + run.length }); run = ''; } };
  while (i < cps.length) {
    const c = cp(cps[i]); let j = i, ok = false;
    if (isRI(c) && i + 1 < cps.length && isRI(cp(cps[i + 1]))) { j = i + 2; ok = true; }
    else if (/^[0-9#*]$/.test(cps[i]) && (cps[i + 1] === '\u20E3' || (cps[i + 1] === '\uFE0F' && cps[i + 2] === '\u20E3'))) { j = i + (cps[i + 1] === '\u20E3' ? 2 : 3); ok = true; }
    else if (isPict(c)) { j = i + 1; if (TEXT_DEFAULT(c) && !(j < cps.length && cp(cps[j]) === 0xFE0F)) { j = i; } else ok = true; }
    if (!ok) { if (!run) runStart = off; run += cps[i]; off += cps[i].length; i++; continue; }
    // extend: VS, skin tone, tag sequence, ZWJ + next pictographic
    for (;;) {
      if (j < cps.length && (isVS(cp(cps[j])) || isSkin(cp(cps[j])) || cp(cps[j]) === 0x20E3)) { j++; continue; }
      if (j < cps.length && isTag(cp(cps[j]))) { while (j < cps.length && isTag(cp(cps[j]))) j++; continue; }
      if (j + 1 < cps.length && cp(cps[j]) === 0x200D && (isPict(cp(cps[j + 1])) || isRI(cp(cps[j + 1])))) { j += 2; continue; }
      break;
    }
    flush(); const t = cps.slice(i, j).join(''); out.push({ text: t, emoji: true, start: off, end: off + t.length }); off += t.length; i = j;
  }
  flush(); return out;
}
const strip = e => Array.from(e).filter(c => { const x = cp(c); return !isVS(x) && !isSkin(x) && x !== 0x20E3 && !isTag(x); }).join('');
let KB = null; const kb = () => KB || (KB = D.get('emoji').kb);
/** Look up one emoji cluster. Reports components for unknown ZWJ sequences instead of guessing. */
function lookup(cluster) {
  const k = strip(cluster), tone = Array.from(cluster).some(c => isSkin(cp(c))), K = kb();
  let r = K[k] || null; const out = { emoji: cluster, skinTone: tone || undefined };
  if (r) return Object.assign(out, { name: r.n, category: r.c, tags: r.t, known: true });
  const parts = k.split('\u200D').filter(Boolean); const ps = parts.map(p => K[p] ? K[p].n : null);
  if (isRI(cp(cluster)) && Array.from(cluster).length >= 2) return Object.assign(out, { name: 'flag (regional indicator pair ' + k + ')', category: 'Flags', known: false, note: 'country/region not looked up' });
  return Object.assign(out, { known: false, components: parts.length > 1 ? ps : undefined, note: 'sequence not in the knowledge base' });
}
// ---- AUTHORED pragmatic layer: valence in [-1,1], social functions. Not data-derived; each entry is a hypothesis about common usage, and usage varies by community. ----
const PRAG = {
  '👍': { v: 0.5, f: ['agreement', 'acknowledgement'], note: 'can be curt/passive-aggressive among some speakers' },
  '🙄': { v: -0.6, f: ['annoyance', 'sarcasm', 'disbelief'] },
  '😒': { v: -0.5, f: ['annoyance', 'disapproval'] }, '🙃': { v: 0.0, f: ['irony', 'sarcasm', 'playfulness'] }, '😏': { v: 0.1, f: ['smugness', 'flirtation', 'irony'] },
  '😂': { v: 0.7, f: ['amusement'] }, '🤣': { v: 0.7, f: ['amusement'] }, '😭': { v: -0.2, f: ['sadness', 'laughing_hard', 'overwhelmed'], note: 'frequently means "I am dying of laughter" online, including in Nigerian usage' },
  '💀': { v: 0.3, f: ['laughing_hard', 'death_or_danger_literal'], note: 'often hyperbolic laughter ("I\'m dead"); literal only with other danger context' },
  '❤': { v: 0.8, f: ['affection', 'gratitude', 'support'] }, '😍': { v: 0.8, f: ['admiration', 'affection'] }, '😘': { v: 0.7, f: ['affection', 'flirtation'] },
  '🙏': { v: 0.4, f: ['gratitude', 'pleading', 'prayer', 'request'], note: 'gratitude, a plea, or a prayer; context decides (very common in Nigerian messaging)' },
  '🤲': { v: 0.3, f: ['prayer', 'request'] }, '😊': { v: 0.6, f: ['warmth', 'politeness'] }, '😁': { v: 0.6, f: ['cheer'] }, '😅': { v: 0.1, f: ['awkwardness', 'relief', 'apology'] },
  '😡': { v: -0.8, f: ['anger'] }, '😠': { v: -0.7, f: ['anger'] }, '😢': { v: -0.6, f: ['sadness'] }, '😔': { v: -0.5, f: ['sadness', 'disappointment'] }, '😞': { v: -0.5, f: ['disappointment'] },
  '🤔': { v: 0, f: ['doubt', 'thinking', 'skepticism'] }, '😐': { v: -0.1, f: ['neutral', 'unimpressed'] }, '😑': { v: -0.3, f: ['unimpressed', 'annoyance'] }, '🥲': { v: 0.0, f: ['bittersweet', 'holding_back_tears'] },
  '🔥': { v: 0.6, f: ['approval', 'excitement', 'literal_fire'] }, '💯': { v: 0.6, f: ['emphasis', 'agreement'] }, '🎉': { v: 0.7, f: ['celebration'] }, '👏': { v: 0.5, f: ['praise', 'sarcasm_possible'] },
  '👎': { v: -0.5, f: ['disagreement'] }, '😱': { v: -0.3, f: ['shock', 'excitement'] }, '🤝': { v: 0.5, f: ['agreement', 'deal'] }, '✅': { v: 0.4, f: ['confirmation', 'done'] }, '❌': { v: -0.4, f: ['rejection', 'error'] }, '⚠': { v: -0.2, f: ['warning'] },
  '💰': { v: 0.2, f: ['money'] }, '🎁': { v: 0.4, f: ['gift', 'prize'] }, '📲': { v: 0.1, f: ['phone_action'] }, '🚨': { v: -0.3, f: ['urgency', 'alert'] }, '🔒': { v: 0, f: ['security'] }, '🔗': { v: 0, f: ['link'] }
};
const SCAMCUE = new Set(['💰', '🎁', '📲', '🚨', '🔗', '💵', '💸', '🏆', '🤑']);
const POSITIVE_TEXT = /\b(okay|ok|sure|fine|great|nice|thanks|thank you|good|love|sounds good|perfect|wow|congrat\w*|well done|brilliant)\b/i, NEG_TEXT = /\b(no|not|never|hate|angry|sad|sorry|terrible|bad|worst|stupid|annoying)\b/i;
function profile(c) { const k = strip(c); return PRAG[k] || null; }
function interpret(text) {
  const segs = segment(String(text)), ems = segs.filter(s => s.emoji), plain = segs.filter(s => !s.emoji).map(s => s.text).join(' ').trim();
  const items = ems.map(s => { const l = lookup(s.text), p = profile(s.text); return { emoji: s.text, name: l.name, category: l.category, known: l.known, skinTone: l.skinTone, pragmatic: p ? { valence: p.v, functions: p.f, note: p.note, basis: 'authored' } : null }; });
  const counts = {}; for (const e of ems) counts[strip(e.text)] = (counts[strip(e.text)] || 0) + 1; const repeated = Object.keys(counts).filter(k => counts[k] >= 3);
  const readings = []; const textPos = POSITIVE_TEXT.test(plain), textNeg = NEG_TEXT.test(plain);
  const profs = items.map(i => i.pragmatic).filter(Boolean); const val = profs.length ? profs.reduce((a, p) => a + p.valence, 0) / profs.length : null;
  if (!ems.length) return { emojiCount: 0, items, readings: [], note: 'no emoji' };
  if (val == null) readings.push({ label: 'unclear', plausibility: 1, why: 'emoji not in the pragmatic table; names only: ' + items.map(i => i.name || '?').join(', ') });
  else {
    const fns = [...new Set(profs.flatMap(p => p.functions))];
    if (textPos && val < -0.2) { readings.push({ label: 'sarcastic_or_reluctant_agreement', plausibility: 0.55, why: 'positive/neutral words with a negative-valence emoji' }); readings.push({ label: 'sincere_but_frustrated', plausibility: 0.3, why: 'agreeing while annoyed' }); readings.push({ label: 'other', plausibility: 0.15, why: 'running joke or community convention' }); }
    else if (textNeg && val > 0.4) { readings.push({ label: 'ironic_or_joking', plausibility: 0.4, why: 'negative words with a positive emoji (could be softening)' }); readings.push({ label: 'softened_negative_message', plausibility: 0.4, why: 'emoji used to soften' }); readings.push({ label: 'other', plausibility: 0.2, why: 'context needed' }); }
    else if (val > 0.4) { readings.push({ label: fns[0] || 'positive_or_friendly', plausibility: 0.7, why: 'positive emoji consistent with text; likely function(s): ' + fns.slice(0, 3).join(', ') }); readings.push({ label: 'polite_formula_or_ironic', plausibility: 0.3, why: 'positive emoji can be perfunctory or ironic' }); }
    else if (val < -0.2) { readings.push({ label: fns[0] || 'negative_or_annoyed', plausibility: 0.7, why: 'negative emoji consistent with text; likely function(s): ' + fns.slice(0, 3).join(', ') }); readings.push({ label: 'playful_exaggeration', plausibility: 0.3, why: 'negative emoji used jokingly' }); }
    else { readings.push({ label: 'ambiguous_or_neutral', plausibility: 0.7, why: 'emoji has mixed functions: ' + fns.join(', ') }); readings.push({ label: 'other', plausibility: 0.3, why: 'context needed' }); }
  }
  const allFns = [...new Set(profs.flatMap(p => p.functions))];
  return { emojiCount: ems.length, functions: allFns, distinct: Object.keys(counts).length, repeated, items, valence: val == null ? null : +val.toFixed(2), readings, scamCues: ems.filter(e => SCAMCUE.has(strip(e.text))).length, intensity: repeated.length ? 'emphasised by repetition' : undefined, note: 'readings are alternatives, not a diagnosis; emoji never reveal a person\'s psychological state; scamCues are weak indicators only and never evidence by themselves' };
}
module.exports = { segment, lookup, interpret, strip, PRAG };
