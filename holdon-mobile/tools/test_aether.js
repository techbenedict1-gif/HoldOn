const A = require('../overlay/src/lib/aether.js'), model = require('../overlay/src/lib/model.json'), assert = require('assert');
(async () => {
  const c = await A.investigate([
    { text: 'GTBank: your account is blocked. Send your OTP and BVN now or call 08031234567.' },
    { text: 'This is the bank officer on 0803 123 4567. Transfer N50,000 to 0123456789 immediately and do not tell anyone or you will lose your money.' },
    { text: 'Mummy says please buy bread on your way home.' }], { model });
  assert(c.connections.some(x => x.kind === 'phone' && x.items.join() === 'E1,E2'), 'same phone links two items');
  assert(c.evidence[1].entities.some(x => x.kind === 'account number' && x.value === '0123456789'), 'account number found');
  assert(c.verdict === 'The evidence points to a scam' && c.strength === 'strong', c.verdict);
  assert(!c.evidence[2].alarm, 'ordinary message not accused');
  assert(/^[0-9a-f]{64}$/.test(c.evidence[0].sha256));
  assert(A.report(c).includes('COMPETING EXPLANATIONS'));
  const calm = await A.investigate([{ text: 'See you at school tomorrow.' }], { model }); assert(!/scam/i.test(calm.verdict), calm.verdict);
  assert((await A.investigate([], { model })).verdict === 'No evidence yet');
  console.log('AETHER investigator: all checks passed');
})().catch(e => { console.error(e.message); process.exit(1); });
