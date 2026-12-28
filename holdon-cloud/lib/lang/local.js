/* Nigerian-language awareness: Pidgin, Hausa, Yoruba, Igbo word lists (tone marks and dot-below letters folded away, as people type them),
   per-token language tags and message-level language mix. Lists are small and need native-speaker review (see data/lex_local.json "meta"). */
const L = require('./lexicon'), DATA = require('./data/lex_local.json');
const fold = w => String(w).toLowerCase().replace(/[\u1EB9\u1EB8]/g, 'e').replace(/[\u1ECD\u1ECC]/g, 'o').replace(/\u1E63/g, 's').replace(/[\u1ECB\u1ECA]/g, 'i').replace(/[\u1EE5\u1EE4]/g, 'u').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const SETS = {}; for (const k in DATA.languages) SETS[k] = new Set(DATA.languages[k].words);
const PCM_MARK = new Set('dey wetin wey abeg oga una sabi wahala dem na nau sef shey abi oya jare comot waka pesin pikin'.split(' '));
const PCM_PHRASES = DATA.languages.pcm.phrases;
/** Which local languages list this token (empty if none). Tokens that are also ordinary English words are reported as shared. */
function tag(tok) {
  const w = fold(tok), langs = Object.keys(SETS).filter(k => SETS[k].has(w)); return { langs, english: L.has(w) && !PCM_MARK.has(w), distinctive: langs.length > 0 && !(L.has(w) && L.freq(w) >= 3 && !PCM_MARK.has(w)) };
}
const isLocal = tok => tag(tok).distinctive;
/** Language mix of a message from word tokens. Returns scores 0-1 per language, the primary language, and whether the text mixes languages. */
function identify(words) {
  const ws = words.map(fold).filter(w => /^[a-z']+$/.test(w)); const n = ws.length || 1, sc = { en: 0, pcm: 0, ha: 0, yo: 0, ig: 0 }; let pm = 0;
  for (const w of ws) { const t = tag(w); if (PCM_MARK.has(w)) pm++;
    for (const k of t.langs) if (t.distinctive) sc[k] += 1; else if (k === 'pcm') sc.pcm += 0.15;
    if (L.has(w) && !PCM_MARK.has(w) && !t.distinctive) sc.en += 1; }
  if (pm >= 1) sc.pcm += pm * 1.2;
  const out = {}; for (const k in sc) out[k] = +(sc[k] / n).toFixed(3);
  const ranked = Object.keys(out).sort((a, b) => out[b] - out[a]), primary = out[ranked[0]] > 0.05 ? ranked[0] : 'unknown';
  const active = ranked.filter(k => out[k] >= 0.2);
  return { scores: out, primary, mixed: active.length > 1, languages: active };
}
module.exports = { fold, tag, isLocal, identify, PCM_PHRASES };
