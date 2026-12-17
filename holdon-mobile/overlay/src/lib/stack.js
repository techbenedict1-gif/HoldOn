/* Learned decision layer. Looks at ALL the evidence together (model, rules, structure, links, numbers, safety phrases) and learns how much to trust each.
   Trained with a penalty 4x higher for accusing an honest message than for missing a scam. */
const E = require('./engine'), { tactics } = require('./tactics');
const RULE_IDS = E.RULES.map(r => r.id), ASK = ['pay', 'cred', 'access', 'docs', 'fee', 'channel', 'click'], LEV = ['urgency', 'authority', 'fear', 'greed', 'sympathy', 'scarcity', 'secrecy', 'proof'];
const logit = p => Math.log(Math.max(1e-4, Math.min(1 - 1e-4, p)) / (1 - Math.max(1e-4, Math.min(1 - 1e-4, p))));
const NAMES = ['ml', 'mlTop', 'rules', 'tactics', 'safe', 'links', 'maxLink', 'phoneRisk', 'len', 'caps', 'digits', ...RULE_IDS.map(i => 'r:' + i), ...ASK.map(i => 'a:' + i), ...LEV.map(i => 'l:' + i), 'ask&lever', 'ask&pressure', 'cred&unsafe', 'nAsks', 'nLevers'];
function vector(r, t, ml, text) {
  const pressure = t.levers.some(l => ['fear', 'secrecy', 'authority'].includes(l.id)), up = (text.match(/[A-Z]/g) || []).length, letters = (text.match(/[A-Za-z]/g) || []).length || 1;
  return [ml ? logit(ml.scam) / 8 : 0, ml ? ml.topP : 0, r.score / 100, t.score / 100, t.safe / 3, Math.min(r.links.length, 3) / 3, Math.max(0, ...r.links.map(l => l.score)) / 100, r.phones.some(p => p.risky) ? 1 : 0, Math.log(1 + text.length) / 7, up / letters, (text.match(/\d/g) || []).length / Math.max(1, text.length),
    ...RULE_IDS.map(id => (r.hits.some(h => h.r.id === id) ? 1 : 0)), ...ASK.map(id => (t.asks.some(a => a.id === id) ? 1 : 0)), ...LEV.map(id => (t.levers.some(l => l.id === id) ? 1 : 0)),
    t.asks.length && t.levers.length ? 1 : 0, t.asks.length && pressure ? 1 : 0, t.asks.some(a => a.id === 'cred') && !t.safe ? 1 : 0, t.asks.length / 3, t.levers.length / 3];
}
const sigmoid = z => 1 / (1 + Math.exp(-z));
function predictStack(S, v) { let z = S.b; for (let i = 0; i < v.length; i++) z += S.w[i] * v[i]; return sigmoid(z); }
module.exports = { vector, predictStack, NAMES };
