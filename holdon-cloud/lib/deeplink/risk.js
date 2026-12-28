'use strict';
/* Risk fusion: explicit hand-set weights (NOT calibrated: no labelled URL corpus was available offline). Noisy-OR over factors, then guard rails:
   - an unfamiliar legitimate-looking domain with no concrete risk factor can never exceed "inconclusive";
   - "likely_harmful" needs >=2 independent evidence classes, or a verified threat-intel listing, or a credential/seed request sent off-site;
   - anti-bot / obfuscation / young domain alone are context, never proof.  The score is ordinal 0-100, not a probability. */
const W = {
  verified_listing: .9, unverified_listing: .3, offsite_credential_form: .6, seed_phrase_request: .6, insecure_credential_form: .2, credential_request_on_lookalike: .55, brand_lookalike_strong: .4, brand_lookalike_possible: .15,
  userinfo_trick: .35, ip_literal_with_credentials: .4, hidden_iframe: .15, exfil_channel: .45, keylogger_shape: .3, wallet_drainer_shape: .4, decode_then_exec: .12, cloaking: .15, fake_alert: .3, executable_download: .35, download_blocked: .12,
  page_text_harmful: .35, page_text_suspicious: .12, page_text_v1_only: .06, urgency_with_ask: .12, reward_bait: .1, young_domain: .1, young_certificate: .05, shortener_chain: .05, long_redirect_chain: .08, bad_tls: .08, prompt_injection_attempt: .25, otp_request_nonbank: .25, payment_request_lookalike: .45,
};
const CLASS = { verified_listing: 'intel', unverified_listing: 'intel', offsite_credential_form: 'behaviour', seed_phrase_request: 'behaviour', insecure_credential_form: 'behaviour', credential_request_on_lookalike: 'identity+behaviour', brand_lookalike_strong: 'identity', brand_lookalike_possible: 'identity', userinfo_trick: 'url', ip_literal_with_credentials: 'url', hidden_iframe: 'page', exfil_channel: 'script', keylogger_shape: 'script', wallet_drainer_shape: 'script', decode_then_exec: 'script_obfuscation', cloaking: 'script_obfuscation', fake_alert: 'script', executable_download: 'payload', download_blocked: 'payload', page_text_harmful: 'text', page_text_suspicious: 'text', page_text_v1_only: 'context', urgency_with_ask: 'text', reward_bait: 'text', young_domain: 'context', young_certificate: 'context', shortener_chain: 'context', long_redirect_chain: 'context', bad_tls: 'context', prompt_injection_attempt: 'page', otp_request_nonbank: 'behaviour', payment_request_lookalike: 'identity+behaviour' };
const WEAK = new Set(['context', 'script_obfuscation']);
function factors(inv) {
  const f = []; const add = (id, reason, extra) => f.push({ id, weight: W[id], class: CLASS[id], reason, ...extra });
  const st = inv.static, js = inv.js, br = inv.brand, urlf = (inv.input && inv.input.flags) || [], prov = inv.providers || [];
  const official = br && br.officialMatch && !st?.offsiteCredentialForm;
  for (const p of prov) if (p.status === 'ok') { if (p.verdict === 'listed' || p.verdict === 'listed_verified') add('verified_listing', `${p.provider} lists this URL`, { provider: p.provider }); else if (p.verdict === 'listed_unverified' || p.verdict === 'weak_listing') add('unverified_listing', `${p.provider} has an unverified/weak listing`, { provider: p.provider }); }
  if (urlf.includes('userinfo_in_url')) add('userinfo_trick', 'URL uses user@host form that disguises the real host');
  if (st) {
    if (st.offsiteCredentialForm) add('offsite_credential_form', 'a form asking for sensitive data posts to a different domain');
    if (st.requests.seedPhrase) add('seed_phrase_request', 'page asks for a wallet seed / recovery phrase or private key (no legitimate site does)');
    if (st.insecureCredentialForm) add('insecure_credential_form', 'sensitive form submits over plain HTTP');
    if (st.hiddenIframes.length) add('hidden_iframe', st.hiddenIframes.length + ' hidden iframe(s)');
    if (st.promptInjectionAttempt) add('prompt_injection_attempt', 'page contains text addressed to an AI/analyst (ignored; itself suspicious)');
    const asks = st.requests.credentials || st.requests.payment; if (asks && st.urgency) add('urgency_with_ask', 'urgent language together with a request for sensitive data');
    if (st.reward && asks) add('reward_bait', 'prize/reward bait together with a data request');
    if (st.downloadLinks.length) add('executable_download', st.downloadLinks.length + ' link(s) to installer/script/archive files (not downloaded)');
    const u = st.utfi; const intentBacked = !!(u && (u.acts || []).some(a => a.counted)); if (u && !intentBacked && ['likely_harmful', 'suspicious'].includes(u.classification)) add('page_text_v1_only', 'the SMS-trained text detector fired on page prose without any identified request or demand (that model is out-of-distribution for web copy, so this is context only)'); else if (u && u.classification === 'likely_harmful') add('page_text_harmful', 'UTFI intent analysis of the visible text: likely harmful'); else if (u && u.classification === 'suspicious') add('page_text_suspicious', 'UTFI intent analysis of the visible text: suspicious');
    if (br && br.strongest && ['strong', 'possible'].includes(br.strongest.level) && st.requests.credentials) add('credential_request_on_lookalike', `credentials requested on a domain resembling ${br.strongest.brand}`);
    if (br && br.strongest && br.strongest.level === 'strong' && st.requests.payment) add('payment_request_lookalike', `card/account data requested on a domain resembling ${br.strongest.brand}`);
    if (st.requests.otp && !official && !(br && br.strongest)) { /* an OTP box on an unknown brandless site is context only */ }
  }
  if (br && br.strongest) { if (br.strongest.level === 'strong') add('brand_lookalike_strong', br.strongest.evidence[0], { brand: br.strongest.brand }); else if (br.strongest.level === 'possible') add('brand_lookalike_possible', br.strongest.evidence[0], { brand: br.strongest.brand }); }
  if (urlf.includes('ip_literal_host') && st && st.requests.credentials) add('ip_literal_with_credentials', 'credential page served from a bare IP address');
  if (js) for (const x of js.findings) { if (x.id === 'exfil_channel') add('exfil_channel', x.reason); else if (x.id === 'keylogger_shape') add('keylogger_shape', x.reason); else if (x.id === 'wallet_drainer_shape') add('wallet_drainer_shape', x.reason); else if (x.id === 'decode_then_exec') add('decode_then_exec', x.reason); else if (['delayed_redirect', 'referrer_cloak', 'ua_cloak'].includes(x.id)) add('cloaking', x.reason); else if (x.id === 'fake_alert') add('fake_alert', x.reason); }
  if (inv.certAgeDays != null && inv.certAgeDays < 14 && inv.rdapAgeDays != null && inv.rdapAgeDays < 30) add('young_certificate', `first HTTPS certificate issued ${inv.certAgeDays} day(s) ago and no earlier history seen (weak: new legitimate sites look the same)`);
  if (inv.rdapAgeDays != null && inv.rdapAgeDays < 30) add('young_domain', `domain registered ${inv.rdapAgeDays} day(s) ago (young domains are common for both scams and new legitimate sites)`);
  if (inv.input && inv.input.isShortener) add('shortener_chain', 'link was behind a URL shortener'); if ((inv.hops || []).filter(h => h.status >= 300 && h.status < 400).length >= 4) add('long_redirect_chain', 'long redirect chain');
  const tls = inv.finalTls; if (tls && tls.authError) add('bad_tls', 'TLS certificate did not validate: ' + tls.authError);
  if (inv.downloadBlocked) add('download_blocked', 'the link serves a file download (blocked, not executed)');
  return f;
}
function fuse(inv) {
  const f = factors(inv), official = inv.brand && inv.brand.officialMatch && !(inv.static && inv.static.offsiteCredentialForm);
  const noisy = list => 1 - list.reduce((p, x) => p * (1 - x.weight), 1); let s = noisy(f); const classes = [...new Set(f.filter(x => !WEAK.has(x.class)).flatMap(x => x.class.split('+')))];
  const verifiedListing = f.some(x => x.id === 'verified_listing'), hardBehaviour = f.some(x => ['seed_phrase_request', 'offsite_credential_form', 'credential_request_on_lookalike', 'payment_request_lookalike'].includes(x.id));
  const mitig = []; if (official) { s *= .35; mitig.push('host is a known official domain for the brand it mentions'); }
  const coverage = coverageOf(inv); const unknowns = [];
  let outcome; if (verifiedListing || (hardBehaviour && classes.length >= 2) || (s >= .8 && classes.length >= 2)) outcome = 'likely_harmful'; else if (s >= .45 && classes.length >= 2 || (hardBehaviour)) outcome = 'suspicious'; else if (s >= .2) outcome = 'inconclusive'; else outcome = 'likely_legitimate';
  // false-positive guard: unfamiliar domain, no concrete factor, or only weak/contextual ones => never above inconclusive
  const concrete = f.filter(x => !WEAK.has(x.class)); if (!concrete.length && outcome !== 'likely_legitimate') outcome = 'inconclusive';
  if (outcome === 'likely_legitimate' && (coverage.level === 'low' || !official)) { outcome = f.length ? 'inconclusive' : (coverage.level === 'low' ? 'inconclusive' : 'likely_legitimate'); if (!f.length && coverage.level !== 'low') mitig.push('nothing concerning was found, but an unfamiliar domain is never declared verified-safe'); }
  if (!inv.final) { outcome = verifiedListing ? 'likely_harmful' : 'inconclusive'; unknowns.push('the page could not be retrieved, so its content was not analysed'); }
  if (inv.antiBot && !concrete.length) unknowns.push('the site showed a bot-protection/CAPTCHA step; this is common on legitimate sites and is not treated as a risk signal, but it limited what could be inspected');
  for (const p of inv.providers || []) if (p.status !== 'ok' && p.status !== 'disabled') unknowns.push(`${p.provider}: ${p.status}`);
  return { outcome, score: Math.round(s * 100), score_note: 'ordinal 0-100 from hand-set weights; NOT a probability and NOT calibrated', factors: f, independent_classes: classes, mitigating: mitig, coverage, unknowns };
}
function coverageOf(inv) { let n = 0, t = 6; if (inv.final) n += 2; if (inv.static && inv.static.textLength > 80) n++; if (inv.rendered) n++; if ((inv.providers || []).some(p => p.status === 'ok' && !['rdap', 'doh'].includes(p.provider))) n++; if (inv.js && inv.js.bytes) n++; const v = n / t; return { value: +v.toFixed(2), level: v >= .66 ? 'high' : v >= .4 ? 'medium' : 'low' }; }
module.exports = { fuse, factors, WEIGHTS: W };
