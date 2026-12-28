// Baseline probe of the 10 acceptance tests (A-J) against the EXISTING engine. Honest: records what current APIs return.
const L = require('../../overlay/src/lib/lang');
const S = L.semantic;
const r = {};
const j = x => JSON.stringify(x);
// A word sense
try { r.A = ['The bank approved the loan.','The boat reached the bank.','The pilot banked the aircraft.'].map(s => { const t = L.syntax.tagSentence(s).filter(x => x.type === 'word'); const i = t.findIndex(x => /^bank/.test(x.text.toLowerCase())); const w = S.wsd(t, i); return j(w).slice(0, 160); }); } catch (e) { r.A = 'ERR ' + e.message; }
// B/C similarity
const pairs = [['She purchased a car.','She bought an automobile.'],['She purchased a car.','She sold her car.'],['The company approved the transaction.','The company did not approve the transaction.']];
r.B_C = pairs.map(p => { try { return [p[0], p[1], S.similarity(p[0], p[1]).score]; } catch (e) { return 'ERR ' + e.message; } });
// D coref
try { r.D = L.discourse.analyzeMessage('Daniel called Peter because he needed help.', null) && Object.keys(L.analyzeMessage('Daniel called Peter because he needed help.').discourse); } catch (e) { r.D = 'ERR ' + e.message; }
// E/I graph
r.E_I = { graphExports: Object.keys(L.graph), hasTripleStore: !!(L.graph.addFact || L.graph.query) };
// F contradiction / G reported speech / J security
const a = L.analyzeMessage('Someone told me never to share my password.'); r.G = j(a.acts).slice(0,300);
const b = L.analyzeMessage('Never share your password.'); r.G2 = j(b.acts).slice(0,300);
console.log(JSON.stringify(r, null, 1));
