/* End-to-end tests with fake vendors and no network.  node test/test.js */
const crypto = require('crypto'), { createApp } = require('../server');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL:', m); } };
let T = Date.now(); let txtToken = null;
const fakeFetch = async (url, o = {}) => {
  url = String(url); const J = b => ({ ok: true, status: 200, json: async () => b, text: async () => (typeof b === 'string' ? b : JSON.stringify(b)), headers: { get: () => null } });
  if (url.includes('cloudflare-dns.com') && /type=TXT/.test(url)) return J({ Status: 0, Answer: txtToken ? [{ data: '"' + txtToken + '"' }] : [] });
  if (url.includes('cloudflare-dns.com')) return J({ Status: 0, Answer: /type=MX/.test(url) ? [] : [{ data: '1.2.3.4' }] });
  if (url.includes('rdap.org/domain') && url.includes('takedown-test')) return J({ events: [{ eventAction: 'registration', eventDate: new Date(Date.now() - 2 * 864e5).toISOString() }], entities: [{ roles: ['registrar'], vcardArray: ['vcard', [['fn', {}, 'text', 'Example Registrar Ltd']]], entities: [{ roles: ['abuse'], vcardArray: ['vcard', [['email', {}, 'text', 'abuse@registrar.example']]] }] }] });
  if (url.includes('rdap.org/ip/')) return J({ name: 'EXAMPLE-HOSTING', entities: [{ roles: ['abuse'], vcardArray: ['vcard', [['email', {}, 'text', 'abuse@hosting.example']]] }] });
  if (url.includes('rdap.org')) return J({ events: [{ eventAction: 'registration', eventDate: new Date(Date.now() - (url.includes('evil') ? 3 : 2000) * 864e5).toISOString() }] });
  if (url.includes('evil')) return { ok: true, status: 200, headers: { get: () => null }, text: async () => '<title>PayPal Login</title><form action="https://collector.example.net/x"><input type="password" name="p"><input name="cvv"></form>' };
  return { ok: true, status: 200, headers: { get: () => null }, text: async () => '<title>Hello</title><p>Welcome</p>' };
};
const env = { ADMIN_KEY: 'adminadminadmin', RATE_DISABLE: '1' };
const app = createApp({ dataDir: null, env, fetchImpl: fakeFetch, lookup: async () => [{ address: '93.184.216.34' }], now: () => T });
(async () => {
  await new Promise(r => app.server.listen(0, r)); const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (method, p, body, h = {}) => { const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json', ...h }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch (e) {} return { status: r.status, j }; };
  // auth
  ok((await call('POST', '/v1/scan', { text: 'hi there friend' })).status === 401, 'scan without key is 401');
  const dev = (await call('POST', '/v1/register')).j.key; const H = { 'x-api-key': dev };
  ok(!!dev, 'device registers');
  // scanning
  const scam = (await call('POST', '/v1/scan', { text: 'FirstTrust Alert: your account is restricted. Confirm your BVN and OTP within 2 hours at http://firsttrust-secure-login.top/verify or it will be closed.' }, H)).j;
  ok(scam.score >= 70 && scam.family === 'Bank impersonation' && scam.reasons.length, 'scam scored high with family and reasons');
  ok(scam.tactics && scam.tactics.asks.length > 0, 'tactics explained');
  const legit = (await call('POST', '/v1/scan', { text: 'Dinner at my place on Friday? Reply YES to confirm.' }, H)).j;
  ok(scam.unified && ['language', 'context'].every(m => scam.unified.modules.some(x => x.id === m && x.ran && x.ok)), 'unified analysis: language and context modules ran during the real /v1/scan request');
  ok(scam.unified && scam.unified.evidence.supporting.length > 0 && ['likely_harmful', 'suspicious'].includes(scam.unified.outcome), 'unified verdict carries supporting evidence for a scam (' + (scam.unified && scam.unified.outcome) + ')');
  ok(legit.unified && legit.unified.evidence.unknowns.length > 0 && /never evidence/.test(legit.unified.evidence.note), 'unified output lists what is unknown and states indicators are not proof');
  const cv = (await call('POST', '/v1/scan', { text: 'Please send the fee now', history: [{ from: 'them', text: 'You have won a prize' }] }, H)).j; ok(cv.unified && cv.unified.modules.some(x => x.id === 'conversation' && x.ok), 'conversation module runs when history is supplied');
  ok(legit.score < 40, 'legit scored low (' + legit.score + ')');
  // free for everyone: no quotas, no paid providers, no payment routes
  for (let i = 0; i < 6; i++) { const r = await call('POST', '/v1/scan', { url: 'https://unknown-site-' + i + '.com/page', deep: true }, H); ok(r.status === 200 && r.j.deep && !r.j.deep.skipped, 'deep check ' + i + ' runs with no quota'); }
  ok((await call('GET', '/v1/billing/plans')).status === 404 && (await call('POST', '/v1/billing/paystack/webhook', {})).status === 404, 'there are no plans or payment routes');
  const who = (await call('GET', '/v1/me', null, H)).j; ok(who.free === true && !who.invoice && !who.quota, 'accounts carry no invoice or quota');
  // community: emerging scam from many independent devices
  const tpl = n => 'Hello dear, you are selected for the Dangote youth empowerment grant. Send ' + n + '00 naira for form to 0803' + (1000000 + n) + ' and visit grant-dangote-youth.top/apply now';
  const devices = []; for (let i = 0; i < 6; i++) devices.push((await call('POST', '/v1/register', null, { 'x-forwarded-for': '10.' + (i + 1) + '.0.1' })).j.key);
  for (const [i, k] of devices.entries()) { T += 4 * 864e5 * 0; await call('POST', '/v1/report', { text: tpl(i + 1), label: 'scam' }, { 'x-api-key': k }); }
  const strat = (await call('GET', '/v1/strategies', null, H)).j; ok(strat.campaigns.length >= 0, 'strategies endpoint answers');
  const single = (await call('POST', '/v1/register')).j.key; for (let i = 0; i < 10; i++) await call('POST', '/v1/report', { text: 'Spam by one person ' + i + ' http://spam-by-one.top', urls: ['spam-by-one.top'], label: 'scam' }, { 'x-api-key': single });
  let feed = (await call('GET', '/v1/feed?since=0', null, H)).j; ok(!feed.items.some(x => x.v === 'spam-by-one.top'), 'one reporter alone cannot publish an indicator (anti-poisoning)');
  // age the reporters so their credibility rises, then more independent reports
  for (const k of devices) { const rid = k.slice(0, 16); }
  const clusters = app.svc.em.list(); ok(clusters.length >= 1, 'reports were clustered into campaigns (' + clusters.length + ')');
  T += 4 * 864e5; for (const [i, k] of devices.entries()) await call('POST', '/v1/report', { text: tpl(i + 1), label: 'scam' }, { 'x-api-key': k });
  feed = (await call('GET', '/v1/feed?since=0', null, H)).j; ok(feed.items.some(x => x.v === 'grant-dangote-youth.top'), 'six independent, established reporters publish a new scam domain to the feed');
  const hex = crypto.createHash('sha256').update('domain:grant-dangote-youth.top').digest('hex'); const rep = (await call('GET', '/v1/rep/prefix/domain/' + hex.slice(0, 5), null, H)).j; ok(rep.entries.some(e => e.h === hex && e.s >= 70), 'privacy-preserving reputation lookup finds it by hash prefix only');
  const fresh = (await call('POST', '/v1/scan', { text: 'Claim your reward today at http://grant-dangote-youth.top/new' }, H)).j; ok(fresh.score >= 90 && fresh.reasons.some(r => /independent people/.test(r)), 'a brand-new message with that domain is blocked from community intelligence alone (' + fresh.score + ')');
  // trusted sources: telecom tenant
  const ten = (await call('POST', '/admin/api/tenants', { name: 'TestTel', type: 'telco' }, { 'x-admin-key': env.ADMIN_KEY })).j; const TH = { 'x-api-key': ten.key };
  ok((await call('POST', '/admin/api/tenants', { name: 'x' })).status === 401, 'admin endpoints need the admin key');
  ok((await call('POST', '/v1/telco/sms/score', { messages: [{ id: 1, text: 'hi' }] }, H)).status === 403, 'consumer key cannot use the telecom API');
  const batch = (await call('POST', '/v1/telco/sms/score', { policy: 'balanced', messages: [{ id: 'a', sender: '+2348012345678', text: 'GTBank: your account is blocked. Send your OTP and BVN now to reopen it.' }, { id: 'b', sender: 'MTN', text: 'Your data bundle of 5GB has been activated. Dial *131# to check balance.' }, { id: 'c', sender: 'BigStore', text: 'Sale ends Sunday! 30% off everything in store and on our app.' }] }, TH)).j;
  ok(batch.results[0].action === 'block' && batch.results[1].action === 'allow' && batch.results[2].action === 'allow', 'telecom batch: scam blocked, legit allowed (' + batch.results.map(r => r.action + ':' + r.score).join(', ') + ')');
  for (let i = 0; i < 4; i++) await call('POST', '/v1/telco/sms/score', { messages: [{ id: i, sender: '+23480000000' + i, text: 'Dear user your Dangote grant of 500000 naira is ready. Pay 2000 naira at grant-dangote-youth.top/apply and call 0803000000' + i }] }, TH);
  const camp = (await call('GET', '/v1/telco/campaigns', null, TH)).j; ok(camp.campaigns.length >= 1, 'telecom sees emerging campaigns');
  const fb = []; for (let i = 0; i < 20; i++) { fb.push({ label: 'scam', score: 70 + i }); fb.push({ label: 'safe', score: 5 + i }); } ok((await call('POST', '/v1/telco/feedback', { items: fb }, TH)).j.stored === 40, 'telecom feedback stored');
  const cal = (await call('GET', '/v1/telco/calibration?fpr=0.01', null, TH)).j; ok(cal.recommended && cal.recommended.threshold >= 30, 'calibration recommends an operating point');
  const ov = (await call('GET', '/admin/api/overview', null, { 'x-admin-key': env.ADMIN_KEY })).j; ok(typeof ov.accounts === 'number' && ov.revenue === undefined, 'admin overview has no money fields');
  // safety: SSRF guard
  const intel = require('../lib/intel'); let blocked = false; try { await intel.safeUrl('http://169.254.169.254/latest/meta-data'); } catch (e) { blocked = true; } ok(blocked, 'page scanner refuses private and metadata addresses');
  const pg = intel.analyzeHtml('<title>PayPal Login</title><form action="https://collector.example.net/x"><input type="password"><input name="cvv"></form>', 'https://evil.top/a'); ok(pg.score >= 70, 'page analyzer flags credential-harvesting page (' + pg.score + ')');

  // ---------- due process ----------
  const brig = []; for (let i = 0; i < 6; i++) brig.push((await call('POST', '/v1/register', null, { 'x-forwarded-for': '10.99.0.' + (i + 1) })).j.key);
  T += 4 * 864e5; for (const k of brig) await call('POST', '/v1/report', { text: 'Join now brigade campaign visit http://brigade-same-network.top today friend', urls: ['brigade-same-network.top'], label: 'scam' }, { 'x-api-key': k }); for (const k of brig) await call('POST', '/v1/report', { text: 'Join now brigade campaign visit http://brigade-same-network.top today friend', urls: ['brigade-same-network.top'], label: 'scam' }, { 'x-api-key': k });
  feed = (await call('GET', '/v1/feed?since=0', null, H)).j; ok(!feed.items.some(x => x.v === 'brigade-same-network.top'), 'six accounts from one network cannot publish a listing (brigading guard)');
  for (const [i, k] of devices.entries()) await call('POST', '/v1/report', { text: 'Official portal notice number ' + i + ' visit http://portal.example.gov.ng/pay now', urls: ['portal.example.gov.ng'], label: 'scam' }, { 'x-api-key': k });
  T += 4 * 864e5; for (const [i, k] of devices.entries()) await call('POST', '/v1/report', { text: 'Official portal notice number ' + i + ' visit http://portal.example.gov.ng/pay now', urls: ['portal.example.gov.ng'], label: 'scam' }, { 'x-api-key': k });
  feed = (await call('GET', '/v1/feed?since=0', null, H)).j; ok(!feed.items.some(x => x.v === 'portal.example.gov.ng'), 'government domains are never listed, even if many people report them');
  // appeal by the owner of a listed domain
  const ap = (await call('POST', '/v1/appeal', { kind: 'domain', value: 'grant-dangote-youth.top', contact: 'owner@example.com', reason: 'This is my legitimate youth programme' }, H)).j; ok(ap.id && /holdon-verify=/.test(ap.instructions), 'owner can open an appeal and gets verification steps');
  const unv = (await call('POST', '/v1/appeal/' + ap.id + '/verify', {}, H)).j; ok(unv.verified === false, 'appeal is not verified without the DNS record');
  txtToken = ap.instructions.match(/holdon-verify=\S+/)[0].replace(/\.$/, '');
  const ver = (await call('POST', '/v1/appeal/' + ap.id + '/verify', {}, H)).j; ok(ver.verified === true && ver.status === 'held', 'DNS proof plus benign independent checks holds the listing (' + ver.status + ')');
  feed = (await call('GET', '/v1/feed?since=0', null, H)).j; ok(!feed.items.some(x => x.v === 'grant-dangote-youth.top'), 'held listing is removed from the feed while a person reviews it');
  const rep2 = (await call('GET', '/v1/rep/prefix/domain/' + hex.slice(0, 5), null, H)).j; ok(!rep2.entries.some(e => e.h === hex), 'held listing no longer appears in reputation lookups');
  const aH = { 'x-admin-key': env.ADMIN_KEY }; ok((await call('POST', '/admin/api/appeals/' + ap.id + '/resolve', { outcome: 'remove', note: 'Owner verified, programme is real' }, aH)).j.ok, 'a person resolves the appeal in favour of the owner');
  const tr = (await call('GET', '/v1/transparency')).j; ok(tr.appeals.total >= 1 && tr.appeals.listingsRemoved >= 1 && tr.safeguards.length >= 5, 'public transparency report is available without a key');
  // telecom safeguards
  const dTok = (await call('POST', '/admin/api/tenants', { name: 'TelcoB', type: 'telco' }, aH)).j.key; const TB = { 'x-api-key': dTok };
  ok((await call('POST', '/v1/telco/senders', { senders: [{ id: 'GTBANK', brand: 'gtbank' }] }, TB)).j.registered === 1, 'operator registers verified sender IDs');
  const vb = (await call('POST', '/v1/telco/sms/score', { messages: [{ id: 'v', sender: 'GTBANK', text: 'GTBank: your account is blocked. Send your OTP and BVN now to reopen it.' }, { id: 'n', sender: '+2348099999999', text: 'GTBank: your account is blocked. Send your OTP and BVN now to reopen it.' }] }, TB)).j.results;
  ok(vb[0].action === 'allow' && vb[0].score <= 49, 'a registered, verified sender is never blocked by content alone'); ok(vb[1].action === 'block' && vb[1].evidence.length >= 2 && vb[1].decisionId, 'an unregistered sender with a scam is blocked only with two kinds of evidence, and the decision is recorded');
  const dec = (await call('GET', '/v1/telco/decisions/' + vb[1].decisionId, null, TB)).j; ok(dec.action === 'block' && dec.evidence.length >= 2 && !dec.indicatorKeys, 'decision record is retrievable for audit');
  ok((await call('GET', '/v1/telco/decisions/' + vb[1].decisionId, null, TH)).status === 404, 'one operator cannot read another operator decisions');
  ok((await call('POST', '/v1/telco/decisions/' + vb[1].decisionId + '/reverse', { reason: 'subscriber complaint, real bank' }, TB)).j.reversed, 'operator can reverse a decision');
  ok((await call('GET', '/v1/transparency')).j.decisions.reversed >= 1, 'reversals are counted publicly');
  // expiry: listings die on their own
  T += 70 * 864e5; const fexp = (await call('GET', '/v1/feed?since=0', null, H)).j; ok(fexp.items.length === 0, 'all listings expire after their time limit unless refreshed (' + fexp.items.length + ' left)');
  // ---------- response executor ----------
  const hooks = []; const origFetch = app.svc.f; app.svc.f = async (u, o) => { if (String(u).includes('hooks.example')) { hooks.push(JSON.parse(o.body)); return { ok: true }; } return origFetch(u, o); };
  const ex = (await call('POST', '/admin/api/tenants', { name: 'ExecTel', type: 'telco' }, aH)).j; const EH = { 'x-api-key': ex.key };
  await call('POST', '/admin/api/tenants/' + ex.tenant.id + '/executor', { mode: 'shadow', webhookUrl: 'https://hooks.example/x', webhookSecret: 's3cret' }, aH);
  const scamMsg = { id: 'e1', sender: '+2348055550001', text: 'GTBank: your account is blocked. Send your OTP and BVN now to reopen it or you will lose your money.' };
  const sh = (await call('POST', '/v1/telco/sms/score', { messages: [scamMsg] }, EH)).j.results[0]; ok(sh.executor && sh.executor.some(x => x === 'block_message:planned') && hooks.length === 0, 'shadow mode plans actions but changes nothing and calls no webhook');
  await call('POST', '/admin/api/tenants/' + ex.tenant.id + '/executor', { mode: 'enforce' }, aH);
  const en = (await call('POST', '/v1/telco/sms/score', { messages: [{ ...scamMsg, id: 'e2', sender: '+2348055550002' }] }, EH)).j.results[0]; ok(en.executor.includes('block_message:done') && en.executor.includes('notify_operator:done') && hooks.length === 1, 'enforce mode acts: blocks, captures evidence and notifies the operator by signed webhook');
  const t0 = app.store.db.tenants[ex.tenant.id]; const evt = { state: 'scam', evidence: ['rules', 'model'], campaign: { id: 'c1', status: 'confirmed' }, indicators: [{ kind: 'domain', value: 'new-bad-site.top' }, { kind: 'domain', value: 'portal.example.gov.ng' }] };
  const pl = app.svc.exec.plan(evt); ok(pl.playbook === 'confirmed-campaign' && pl.actions.find(a => a.id === 'publish_indicator').targets.length === 1, 'protected government domains are never targeted by any action');
  const rr = await app.svc.exec.run(t0, evt); ok(rr.results.some(x => x.action === 'publish_indicator' && x.status === 'queued:needs-approval'), 'publishing an indicator to the whole network needs human approval');
  const pend = (await call('GET', '/admin/api/executor', null, aH)).j.approvals.filter(a => a.status === 'pending' && a.action === 'publish_indicator')[0]; ok((await call('POST', '/admin/api/executor/approvals/' + encodeURIComponent(pend.id) + '/approve', {}, aH)).j.ok, 'a person approves it');
  feed = (await call('GET', '/v1/feed?since=0', null, H)).j; ok(feed.items.some(x => x.v === 'new-bad-site.top') && !feed.items.some(x => x.v === 'portal.example.gov.ng'), 'approved indicator is published, protected one is not');
  let downgraded = 0; for (let i = 0; i < 70; i++) { const r2 = await app.svc.exec.run(t0, { state: 'scam', evidence: ['rules', 'model'], indicators: [] }); if (r2.results.some(x => x.status.startsWith('downgraded'))) downgraded++; } ok(downgraded > 0, 'circuit breaker downgrades blocks to quarantine when too many messages are being blocked (' + downgraded + ')');
  await call('POST', '/admin/api/executor/kill', { on: true }, aH); const ko = await app.svc.exec.run(t0, { state: 'scam', evidence: ['rules', 'model'], indicators: [] }); ok(ko.results.every(x => x.status === 'skipped:off'), 'global kill switch stops every action immediately'); await call('POST', '/admin/api/executor/kill', { on: false }, aH);
  const cn = app.svc.exec.plan({ state: 'verify', evidence: ['model'], indicators: [] }); ok(cn.actions.length === 1 && cn.actions[0].id === 'warn_user', 'a "can\'t tell" message only ever gets advice, never action');
  const td = (await call('POST', '/v1/takedown', { domain: 'takedown-test.top', evidence: { reasons: ['Imitates a bank login'], reports: 7 } }, H)).j; ok(td.reports.length === 2 && td.reports[0].to === 'abuse@registrar.example' && td.reports[1].to === 'abuse@hosting.example', 'takedown pack finds the registrar and hosting abuse contacts');
  ok((await call('POST', '/v1/takedown', { domain: 'www.cbn.gov.ng' }, H)).status === 422, 'takedown refuses protected services');
  const app2 = createApp({ dataDir: null, env: { ADMIN_KEY: 'x'.repeat(16) }, fetchImpl: fakeFetch }); await new Promise(r => app2.server.listen(0, r)); const b2 = 'http://127.0.0.1:' + app2.server.address().port;
  const k2 = (await (await fetch(b2 + '/v1/register', { method: 'POST' })).json()).key; let limited = 0; for (let i = 0; i < 15; i++) { const r = await fetch(b2 + '/v1/scan', { method: 'POST', headers: { 'x-api-key': k2, 'content-type': 'application/json' }, body: JSON.stringify({ text: 'hello there how are you' }) }); if (r.status === 429) limited++; } ok(limited > 0, 'rate limiter throttles a burst'); app2.close();
  { const u = await call('POST', '/v1/utfi', { text: 'Can you help me confirm something using the code that just arrived?' }, H); ok(u.status === 200 && u.j.version === 'utfi-0.1.0' && ['suspicious', 'likely_harmful'].includes(u.j.classification) && Array.isArray(u.j.evidence) && u.j.recommendations.length, 'utfi: structured report for an indirect credential request');
    const w = await call('POST', '/v1/utfi', { text: 'Someone is telling people to send their OTP. Please do not share your code with anyone.' }, H); ok(w.status === 200 && !['suspicious', 'likely_harmful'].includes(w.j.classification), 'utfi: a scam warning is not flagged');
    const c = await call('POST', '/v1/utfi', { messages: ['Hello, I am contacting you from the recruitment department.', 'Congratulations, you have been shortlisted.', 'Your appointment letter is ready.', 'Pay the processing fee before we release your appointment.'] }, H); ok(c.status === 200 && c.j.final.classification === 'likely_harmful' && c.j.per_message.length === 4, 'utfi: conversation progression');
    ok((await call('POST', '/v1/utfi', {}, H)).status === 400 && (await call('POST', '/v1/utfi', { messages: [] }, H)).status === 400, 'utfi: validates input'); }
  // DEEPLINK API (no network: target is refused by the SSRF guard)
  ok((await call('POST', '/v1/deeplink', { url: 'http://example.com' })).status === 401, 'deeplink needs a key');
  ok((await call('POST', '/v1/deeplink', { url: 'file:///etc/passwd' }, H)).status === 400, 'deeplink rejects non-http');
  const dj = await call('POST', '/v1/deeplink', { url: 'http://169.254.169.254/latest/meta-data/' }, H); ok(dj.status === 202 && dj.j.id, 'deeplink accepted');
  let dr; for (let k = 0; k < 40; k++) { dr = await call('GET', '/v1/deeplink/' + dj.j.id, null, H); if (dr.j.status === 'done') break; await new Promise(r => setTimeout(r, 50)); }
  ok(dr.j.status === 'done' && dr.j.result.classification === 'inconclusive' && dr.j.result.events.some(e => e.stage === 'guard'), 'metadata URL blocked by guard, reported honestly');
  ok(dr.j.result.safety.forms_submitted === 0 && typeof dr.j.remaining_units_today === 'number', 'safety counters + budget shown');
  const other = (await call('POST', '/v1/register')).j.key; ok((await call('GET', '/v1/deeplink/' + dj.j.id, null, { 'x-api-key': other })).status === 404, 'other tenant cannot read job');
  const dtx = await call('POST', '/v1/deeplink', { text: 'pay now at hxxp://127.0.0.1:9/x' }, H); ok(dtx.status === 202, 'link extracted from message text');
  // HEI API (text-only, no search provider, no links: must finish honestly without network)
  ok((await call('POST', '/v1/hei', { text: 'hi' })).status === 401, 'hei needs a key'); ok((await call('POST', '/v1/hei', {}, H)).status === 400, 'hei rejects empty body');
  const hj = await call('POST', '/v1/hei', { text: 'GTBank customer care: send your OTP now to unblock your account before 5pm.' }, H); ok(hj.status === 202 && hj.j.id, 'hei accepted');
  let hr; for (let k = 0; k < 60; k++) { hr = await call('GET', '/v1/hei/' + hj.j.id, null, H); if (hr.j.status === 'done' || hr.j.status === 'error') break; await new Promise(r => setTimeout(r, 50)); }
  ok(hr.j.status === 'done' && hr.j.report.confidence.calibrated === false && hr.j.report.safety.snippets_used_as_evidence === 0 && Array.isArray(hr.j.report.claims), 'hei report shape + honesty fields'); ok(hr.j.report.outcome !== 'verified_against_authoritative_sources', 'text alone is never "verified"');
  ok((await call('GET', '/v1/hei/' + hj.j.id, null, { 'x-api-key': other })).status === 404, 'hei job tenant-scoped');
  // D25 multimodal investigate API
  app.invTestOpts = { heiOpts: { research: false, crawl: false, lookup: async () => { throw new Error('offline'); }, timeout: 500 } };
  ok((await call('POST', '/v1/investigate', { text: 'hi' })).status === 401, 'investigate needs a key'); ok((await call('POST', '/v1/investigate', {}, H)).status === 400, 'investigate rejects empty body'); ok((await call('POST', '/v1/investigate', { files: [{ name: 'a' }] }, H)).status === 400, 'investigate rejects a file without data');
  const png = require('child_process').execFileSync('python3', ['-I', '-c', "import sys,io\nfrom PIL import Image,ImageDraw,ImageFont\nim=Image.new('RGB',(900,200),'white');d=ImageDraw.Draw(im);d.text((20,40),'Send NGN 5,000 to 0123456789 now at http://bad-pay.top/x',font=ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',30),fill='black');b=io.BytesIO();im.save(b,'PNG');sys.stdout.buffer.write(b.getvalue())"]);
  const ij = await call('POST', '/v1/investigate', { files: [{ name: 'pay.png', data_base64: png.toString('base64') }, { name: 'evil.exe', data_base64: Buffer.from('MZ' + 'x'.repeat(300)).toString('base64') }] }, H); ok(ij.status === 202 && ij.j.id, 'investigate accepted');
  let ir; for (let k = 0; k < 200; k++) { ir = await call('GET', '/v1/investigate/' + ij.j.id, null, H); if (ir.j.status === 'done' || ir.j.status === 'error') break; await new Promise(r => setTimeout(r, 100)); }
  ok(ir.j.status === 'done' && ir.j.report.indicators.some(i => i.type === 'account_number') && ir.j.report.inputs.length === 2 && ir.j.report.inputs[1].accepted === false && ir.j.report.safety.files_executed === 0, 'investigate report: OCR indicator found, executable rejected, nothing executed');
  ok((await call('GET', '/v1/investigate/' + ij.j.id, null, { 'x-api-key': other })).status === 404, 'investigate job tenant-scoped');
  console.log(`\n${pass} checks passed, ${fail} failed`); app.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e.stack); process.exit(2); });
