/* v3: story-agnostic corpus. scam = story hook + 0-2 levers + 1-2 asks. legit includes hard negatives: levers without asks, asks without levers, safety warnings. */
const core = require('./make_corpus.js'), v2 = require('./corpus_v2.js');
const { fill, noise, pick, chance, rnd, OPEN, CLOSE, LEGIT } = core;
const SLICES = require('./slices.js');
const { normalizeText } = require('../overlay/src/lib/normalize.js');
const RT = require('./redteam.js');
const { L, A, ASK_W, LEV_W, STORIES, HOLDOUT_IDS, LEGIT_HOOKS, LEGIT_LEV, LEGIT_ASK, LEGIT3, split } = require('./atoms.js');
const wpick = w => { let r = rnd() * Object.values(w).reduce((a, b) => a + b, 0); for (const k in w) { r -= w[k]; if (r <= 0) return k; } return Object.keys(w)[0]; };
const FAMS = [...v2.FAMS.slice().sort(), 'other'];
const NAMES = RT.names;
function finish(x, pMut) { if (chance(pMut)) x = RT.mutate(x, pick(NAMES)); return normalizeText(x); }
function make(cfg) {
  const stories = cfg.stories || STORIES, part = cfg.part || 'all';
  const lev = {}, ask = {}; for (const k in L) lev[k] = split(L[k], part); for (const k in A) ask[k] = split(A[k], part);
  return function sample() {
    if (chance(.5)) {
      if (chance(.06)) { const k = pick(Object.keys(v2.FOREIGN)); return { y: k, x: finish(noise(fill(pick(v2.FOREIGN[k]))), .1), story: 'foreign' }; }
      const s = pick(stories); const parts = [pick(s.hooks)];
      const nl = chance(.15) ? 0 : chance(.55) ? 1 : 2; const used = new Set();
      for (let i = 0; i < nl; i++) { const k = wpick(LEV_W); if (!used.has(k)) { used.add(k); parts.push(pick(lev[k])); } }
      const a1 = wpick(ASK_W); parts.push(pick(ask[a1])); if (chance(.3)) { const a2 = wpick(ASK_W); if (a2 !== a1) parts.push(pick(ask[a2])); }
      if (chance(.2)) { const h = parts.shift(); parts.splice(Math.floor(rnd() * (parts.length + 1)), 0, h); }
      let x = pick(OPEN) + fill(parts.join(' ')) + pick(CLOSE); if (chance(.15)) x = v2.obfuscate(x);
      return { y: s.fam, x: finish(noise(x), .3), story: s.id };
    }
    const r = rnd(); let x;
    if (r < .06) x = fill(pick(v2.FLEGIT));
    else if (r < .30) x = fill(pick(pick(SLICES).train));
    else if (r < .46) x = fill(pick(LEGIT3));
    else if (r < .62) x = fill(pick(chance(.4) ? v2.LEGIT2 : LEGIT));
    else { const parts = [pick(LEGIT_HOOKS)]; if (chance(.55)) parts.push(pick(LEGIT_LEV)); if (chance(.8)) parts.push(pick(LEGIT_ASK)); x = fill(parts.join(' ')); }
    x = pick(OPEN) + x + pick(CLOSE); if (chance(.03)) x = v2.obfuscate(x);
    return { y: 'legit', x: finish(noise(x), .06) };
  };
}
module.exports = { make, FAMS, STORIES, HOLDOUT_IDS, setSeed: core.setSeed };
