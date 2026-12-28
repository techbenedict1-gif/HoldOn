/* Pronoun / reference resolution with explicit ambiguity (RULE-BASED, not a trained coreference model).
   resolve(text) -> {mentions[], pronouns[{text, candidates[{id,score}], resolution:'resolved'|'ambiguous'|'unresolved', chosen}]}
   Evidence used: gender/number/animacy agreement, recency, grammatical-subject preference. Never picks when the top two candidates are close. */
const Sy = require('./syntax');
const FEM = new Set('mary sarah anna jane jennifer linda susan emma olivia grace amaka ngozi chioma blessing fatima aisha zainab funke bisi ada mum mother sister daughter wife girlfriend aunt lady woman girl she her hers'.split(' '));
const MASC = new Set('john michael daniel peter david james paul emeka chidi tunde musa ibrahim ahmed segun kunle uncle father brother son husband boyfriend man boy he him his'.split(' '));
const ORG = /^(bank|company|office|school|hospital|police|agency|government|ministry|firm|shop|store|court|account|laptop|phone|loan|card|message|link|payment|email|money)$/;
const GROUP = /^(bank|company|office|school|hospital|police|agency|government|ministry|firm|shop|store|court)$/;
function gender(w) { if (FEM.has(w)) return 'f'; if (MASC.has(w)) return 'm'; return null; }
function resolve(text) {
  const toks = Sy.tagSentence(text).filter(t => t.type === 'word');
  const sentOf = []; let s = 0; const raw = String(text); const bounds = []; const re = /[.!?]+\s+/g; let m; while ((m = re.exec(raw))) bounds.push(m.index + m[0].length);
  toks.forEach(t => { while (bounds[s] != null && t.s >= bounds[s]) s++; sentOf.push(s); });
  const mentions = [];
  toks.forEach((t, i) => {
    if (/PROPN|NOUN/.test(t.upos) || (t.s > 0 && /^[A-Z]/.test(raw[t.s]) && /^[a-z]/.test(t.lc) && t.upos !== 'PRON')) {
      const lc = t.lemma || t.lc, nm = /^[A-Z]/.test(raw[t.s]);
      const person = nm && !ORG.test(lc) ? true : !!gender(lc);
      const org = ORG.test(lc) || GROUP.test(lc);
      if (!person && !org && !nm) return;
      mentions.push({ id: mentions.length, text: raw.slice(t.s, t.e), lemma: lc, idx: i, sent: sentOf[i], gender: gender(lc), kind: org && !person ? (GROUP.test(lc) ? 'org' : 'thing') : 'person', subj: false });
    }
  });
  // subject preference: first mention in a sentence before the first verb
  const firstVerb = {}; toks.forEach((t, i) => { if (t.upos === 'VERB' && firstVerb[sentOf[i]] == null) firstVerb[sentOf[i]] = i; });
  for (const mm of mentions) mm.subj = firstVerb[mm.sent] != null && mm.idx < firstVerb[mm.sent] && !mentions.some(o => o.sent === mm.sent && o.idx < mm.idx);
  const pronouns = [];
  toks.forEach((t, i) => {
    const p = t.lc; if (!/^(he|him|his|she|her|hers|it|its|they|them|their)$/.test(p)) return;
    const g = /^(he|him|his)$/.test(p) ? 'm' : /^(she|her|hers)$/.test(p) ? 'f' : null, wantThing = /^(it|its)$/.test(p), wantPlural = /^(they|them|their)$/.test(p);
    const cands = mentions.filter(x => x.idx < i && !(x.sent === sentOf[i] && x.idx > i)).filter(x => {
      if (wantThing) return x.kind !== 'person'; if (wantPlural) return true; if (x.kind !== 'person') return false; return !g || !x.gender || x.gender === g; });
    const scored = cands.map(x => { let sc = 1; sc += 0.5 / (1 + (sentOf[i] - x.sent)); if (x.subj) sc += 0.4; if (x.gender && g && x.gender === g) sc += 0.6; if (!x.gender && g) sc -= 0.1; sc -= 0.02 * (i - x.idx); return { id: x.id, text: x.text, score: +sc.toFixed(2), gender: x.gender }; }).sort((a, b) => b.score - a.score);
    const res = { text: raw.slice(t.s, t.e), idx: i, candidates: scored.slice(0, 4) };
    if (!scored.length) res.resolution = 'unresolved';
    else if (scored.length === 1) { res.resolution = 'resolved'; res.chosen = scored[0].text; res.basis = 'only agreeing candidate'; }
    else if (scored[0].score - scored[1].score >= 0.6) { res.resolution = 'resolved'; res.chosen = scored[0].text; res.basis = 'agreement+recency margin'; }
    else { res.resolution = 'ambiguous'; res.note = `could refer to ${scored.slice(0, 3).map(c => c.text).join(' or ')}; the text alone does not decide it`; res.clarify = `Who does "${res.text}" refer to?`; }
    pronouns.push(res);
  });
  return { mentions, pronouns };
}
module.exports = { resolve };
