/* Unit economics. Every number below is an ASSUMPTION you should replace with your own measurements. Only the Web Risk price is from the vendor.
   node scripts/economics.js */
const A = {
  webRiskPerCall: 0.0005, webRiskFreePerMonth: 100000,        // Google Web Risk list price: $0.50 per 1,000 after 100,000 free calls a month (verified)
  ownDeepCheck: 0.00007,                                       // DNS + registration lookup + page fetch, bandwidth and compute (estimate)
  paidShareOfDeep: 0.25,                                       // fraction of deep checks that still need a paid provider after cache and own checks (estimate)
  cacheHit: 0.6,                                               // fraction of deep checks answered from cache (estimate; grows with users)
  storeFee: 0.15,                                              // app-store commission for small developers (check current terms)
  serverFixed: 120,                                            // hosting, monitoring, email, per month (estimate)
  deepPerFreeUser: 4, deepPerPaidUser: 40, scansPerUser: 120, lookupsPerUser: 200,
  plusPrice: 1.99, bizPrice: 3, telcoPer1k: 0.5, telcoCogsPer1k: 0.012 // telecom price is a placeholder to test in pilots
};
const dollars = x => '$' + Math.round(x).toLocaleString('en-US');
function consumer(mau, conv, bizSeats = 0) {
  const paid = mau * conv, free = mau - paid;
  const deep = free * A.deepPerFreeUser + paid * A.deepPerPaidUser, fresh = deep * (1 - A.cacheHit);
  const paidCalls = fresh * A.paidShareOfDeep, billable = Math.max(0, paidCalls - A.webRiskFreePerMonth);
  const cogs = deep * A.ownDeepCheck * (1 - A.cacheHit) + billable * A.webRiskPerCall + mau * (A.scansPerUser * 5e-6 + A.lookupsPerUser * 1e-6) + A.serverFixed;
  const revenue = paid * A.plusPrice * (1 - A.storeFee) + bizSeats * A.bizPrice;
  return { mau, paid, revenue, cogs, margin: revenue - cogs, costPerFreeUser: (cogs / mau) };
}
console.log('CONSUMER (per month)'); console.log('MAU'.padEnd(10), 'conv'.padEnd(6), 'paid'.padEnd(8), 'revenue'.padEnd(10), 'cost'.padEnd(10), 'margin'.padEnd(10), 'cost/user');
for (const [m, c] of [[10000, .02], [100000, .02], [100000, .04], [1000000, .02], [1000000, .04], [5000000, .03]]) { const r = consumer(m, c); console.log(String(m).padEnd(10), (c * 100 + '%').padEnd(6), String(r.paid).padEnd(8), dollars(r.revenue).padEnd(10), dollars(r.cogs).padEnd(10), dollars(r.margin).padEnd(10), '$' + r.costPerFreeUser.toFixed(4)); }
console.log('\nBREAK-EVEN: at 1.99/month a Plus user nets', '$' + (A.plusPrice * (1 - A.storeFee)).toFixed(2), 'after store fees. Free users cost about $0.001 to $0.003 a month each, so one paying user covers hundreds of free users.');
console.log('\nTELECOM (illustrative; price per 1,000 messages scored = $' + A.telcoPer1k + ')'); console.log('messages/month'.padEnd(18), 'revenue'.padEnd(12), 'cost'.padEnd(10), 'margin');
for (const n of [10e6, 50e6, 200e6, 1e9]) { const rev = n / 1000 * A.telcoPer1k, cost = n / 1000 * A.telcoCogsPer1k + A.serverFixed * 3; console.log(String(n.toLocaleString('en-US')).padEnd(18), dollars(rev).padEnd(12), dollars(cost).padEnd(10), dollars(rev - cost)); }
console.log('\nThe consumer numbers depend on conversion and retention you have not measured. The telecom numbers depend on signing carriers, which takes quarters, not days. Measure both in pilots before you plan around them.');
