const MODEL = (require('./model.json').default || require('./model.json'));

const E = require('./engine');
const D = require('./detect');

/** Full assessment of a message: rules + trained model. Runs entirely on the device. */
const analyze = text => D.assess(String(text || ''), MODEL);
const analyzeURL = u => E.analyzeURL(u);
const analyzePhone = (n, home, claim) => E.analyzePhone(n, home, claim);
const pwScore = p => E.pwScore(p);
const extractLinks = t => E.extractLinks(t);
const STAGES = E.STAGES;
const FAMILIES = E.FAMS;
const setHome = h => { E.setHome(h); D.clearCache(); };
const setBlock = b => { E.setBlock(b); D.clearCache(); };
const blockMatch = (k, v) => E.blockMatch(k, v);
const modelInfo = { n: MODEL.n, trained: MODEL.trained, classes: MODEL.classes.length };

/** Maps a scam family name to the classifier's class label, so user corrections can retrain the model. */
const FAM_TO_CLASS = { 'Bank impersonation': 'bank', 'Fake investment': 'invest', 'Crypto wallet trap': 'wallet', 'Romance or long-con friendship': 'romance', 'Fake job or task offer': 'job', 'Family emergency impersonation': 'family', 'Tech support and remote access': 'tech', 'Police, tax or government threat': 'gov', 'Fake delivery or fee text': 'delivery', 'Prize or giveaway': 'prize', 'Predatory loan': 'loan', 'Boss or supplier impersonation': 'boss', 'Blackmail': 'sextort', 'Scholarship or grant scam': 'scholar', 'Overpayment or fake payment proof': 'overpay', 'Fake charity': 'charity', 'Fake customer care': 'support' };
/** Removes emails and long digit runs (phone, account, card numbers) before anything is shared. */
const redact = t => String(t || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<email>').replace(/\d{6,}/g, m => '#'.repeat(m.length)).slice(0, 600);

/** Which pieces of evidence drove the score? Removes each one in turn and measures the drop. Plain-language, no jargon. */
function explain(r) {
  const out = []; const base = r.score;
  for (const h of r.hits.slice(0, 5)) { const t = String(r.text || '').split(h.match).join(' '); const s = D.assess(t, MODEL).score; out.push({ label: h.r.t, delta: base - s }); }
  return out.filter(o => o.delta >= 3).sort((a, b) => b.delta - a.delta).slice(0, 4);
}

module.exports.explain = explain;
module.exports.analyze = analyze;
module.exports.analyzeURL = analyzeURL;
module.exports.analyzePhone = analyzePhone;
module.exports.pwScore = pwScore;
module.exports.extractLinks = extractLinks;
module.exports.STAGES = STAGES;
module.exports.FAMILIES = FAMILIES;
module.exports.setHome = setHome;
module.exports.setBlock = setBlock;
module.exports.blockMatch = blockMatch;
module.exports.modelInfo = modelInfo;
module.exports.FAM_TO_CLASS = FAM_TO_CLASS;
module.exports.redact = redact;
module.exports.__esModule = true;
