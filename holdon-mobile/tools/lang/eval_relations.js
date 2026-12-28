const L = require('../../overlay/src/lib/lang'), g = require('../../data/lang/eval/relations_gold.json');
const grp = l => ['equivalent', 'near_equivalent', 'entails', 'entailed_by'].includes(l) ? 'same' : ['contradiction', 'converse'].includes(l) ? 'opp' : 'diff';
let ok = 0, cosOk = 0; const wrong = [];
// cosine baseline: threshold chosen a priori at 0.7 -> same, else diff (cosine cannot express opp)
for (const [a, b, y] of g.pairs) { const r = L.relate(a, b), p = grp(r.label); if (p === y) ok++; else wrong.push([a, b, y, r.label]); const c = L.similarity(a, b).score; const cp = c >= 0.7 ? 'same' : 'diff'; if (cp === y) cosOk++; }
const out = { n: g.pairs.length, relations_acc: +(ok / g.pairs.length).toFixed(3), cosine_baseline_acc: +(cosOk / g.pairs.length).toFixed(3), wrong };
require('fs').writeFileSync(__dirname + '/../../models/relations_eval.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
