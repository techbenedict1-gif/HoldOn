'use strict';
/* Investigation orchestrator: staged, cost-ordered, budgeted. Cheap deterministic stages first; the browser stage runs only when its information value is high
   (JS-rendered page, or ambiguous score band) and budget allows. Hypotheses are tested against evidence; conflicts are surfaced, never smoothed over; every step lands in the event log.
   Page content is DATA. Nothing the page says changes the plan. Humans are asked to review when the outcome is consequential-and-ambiguous. */
const urlx = require('./urlx'), { safeFetch } = require('./fetcher'), sx = require('./staticx'), jsx = require('./jsx'), brand = require('./brand'), providers = require('./providers'), risk = require('./risk'), graph = require('./graph');
const COST = { parse: 0, fetch: 1, static: 1, providers: 1, browser: 8, visual: 4 };
async function investigate(rawUrl, opts = {}) {
  const t0 = Date.now(), ev = []; const log = (stage, msg, extra) => ev.push({ t: Date.now() - t0, stage, msg, ...extra });
  let budget = opts.budgetUnits ?? 20, spent = 0; const spend = (k) => { if (spent + COST[k] > budget) return false; spent += COST[k]; return true; };
  const input = urlx.normalise(rawUrl); if (!input.ok) return { id: opts.id, status: 'rejected', reason: input.reason, events: ev };
  const inv = { input, registrable: input.registrable, host: input.host, hops: [], events: ev };
  log('parse', 'normalised URL', { flags: input.flags, shortener: input.isShortener });
  // stage 2: guarded fetch (shorteners are expanded by the same hop-by-hop redirect logic; every hop is logged)
  if (spend('fetch')) {
    const r = await safeFetch(input.url, { lookup: opts.lookup, allow: opts.allow, timeout: opts.timeout, maxBytes: opts.maxBytes, maxHops: opts.maxHops });
    inv.hops = r.hops; inv.fetchStopped = r.stopped || null; inv.fetchError = r.error || null; inv.final = r.final || null; inv.downloadBlocked = !!(r.final && r.final.downloadBlocked); inv.finalTls = r.final && r.final.tls;
    const last = r.hops.length ? r.hops[r.hops.length - 1] : null; inv.finalUrl = (r.final && r.final.url) || (last && last.url);
    log('fetch', r.final ? `reached final page (${r.final.status}, ${r.final.bytes} bytes${r.final.truncated ? ', truncated' : ''}) after ${r.hops.length} hop(s)` : `stopped: ${r.stopped || r.error}`);
    if (r.stopped === 'blocked_by_guard') log('guard', 'request refused by network guard: ' + r.error);
  }
  const fin = inv.final, finalHost = (() => { try { return new URL(inv.finalUrl || input.url).hostname; } catch (e) { return inv.host; } })(); inv.finalHost = finalHost;
  const html = fin && /html|xml|text\//i.test(fin.contentType || '') ? fin.body.toString('utf8') : '';
  if (html && spend('static')) {
    inv.static = sx.analyseHtml(html, inv.finalUrl); inv.js = jsx.analyseJs(inv.static.scripts.map(s => s.code), { pageHost: finalHost });
    const ft = urlx.normalise(inv.finalUrl || input.url); inv.finalRegistrable = ft.ok ? ft.registrable : inv.registrable;
    inv.brand = brand.assess(finalHost, inv.finalRegistrable, inv.static.brandMentions, ft.ok ? ft.path : '');
    inv.antiBot = /just a moment|checking your browser|attention required|cf-chl|captcha|verify you are human/i.test(html.slice(0, 20000)) || !!(fin.headers && (fin.headers['cf-mitigated'] || (fin.status === 403 && fin.headers['cf-ray'])));
    log('static', `analysed page: ${inv.static.forms.length} form(s), ${inv.js.findings.length} script finding(s)`, { antiBot: inv.antiBot, injectionAttempt: inv.static.promptInjectionAttempt });
    if (inv.static.promptInjectionAttempt) log('safety', 'page text tries to instruct an AI/analyst; treated as hostile data and ignored');
  } else if (!html) inv.brand = brand.assess(finalHost, urlx.registrable(finalHost), [], '');
  if (spend('providers')) { inv.providers = await providers.lookup({ url: inv.finalUrl || input.url, host: finalHost, registrable: inv.finalRegistrable || inv.registrable, fetchImpl: opts.providerFetch }, { env: opts.env || process.env, only: opts.providers }); const rd = inv.providers.find(p => p.provider === 'rdap' && p.status === 'ok'); inv.rdapAgeDays = rd && rd.detail ? rd.detail.ageDays : null; const ct = inv.providers.find(p => p.provider === 'crtsh' && p.status === 'ok'); inv.certAgeDays = ct && ct.detail ? ct.detail.firstCertAgeDays : null; const wb = inv.providers.find(p => p.provider === 'wayback' && p.status === 'ok'); inv.archived = wb && wb.detail ? wb.detail.archived : null; log('providers', inv.providers.map(p => p.provider + ':' + p.status).join(' ')); } else inv.providers = [];
  let verdict = risk.fuse(inv);
  // stage 5/6: isolated browser, only when worth it
  const wantBrowser = opts.browser !== false && fin && html && (inv.static.likelyJsRendered || (verdict.outcome === 'inconclusive' && inv.static.textLength < 400) || (verdict.outcome === 'suspicious'));
  if (wantBrowser && opts.browserRunner && spend('browser')) {
    try { const b = await opts.browserRunner(inv.finalUrl, { allow: opts.allow, lookup: opts.lookup }); inv.rendered = b; log('browser', `rendered in isolated browser: ${b.requests.length} request(s), ${b.blocked.length} blocked`);
      const rs = sx.analyseHtml(b.html, inv.finalUrl); inv.renderedStatic = rs; inv.static = mergeStatic(inv.static, rs); inv.js = jsx.analyseJs([...inv.static.scripts.map(s => s.code)], { pageHost: finalHost }); inv.brand = brand.assess(finalHost, inv.finalRegistrable, inv.static.brandMentions, ''); verdict = risk.fuse(inv);
    } catch (e) { log('browser', 'browser stage failed: ' + e.message); inv.browserError = e.message; }
  } else if (wantBrowser) log('browser', opts.browserRunner ? 'skipped: budget' : 'skipped: no browser runner configured');
  // hypotheses + verification
  const hyp = hypotheses(inv, verdict); inv.hypotheses = hyp;
  const conflicts = []; if (verdict.outcome === 'likely_harmful' && inv.brand && inv.brand.officialMatch) conflicts.push('official-domain match conflicts with harmful behaviour evidence; behaviour evidence kept, human review advised'); if ((inv.providers || []).some(p => p.status === 'ok' && p.verdict === 'not_listed') && verdict.outcome !== 'likely_legitimate') conflicts.push('providers list nothing while behavioural evidence is concerning (new campaigns are often unlisted; absence of a listing is not safety)');
  const humanReview = ['suspicious', 'likely_harmful'].includes(verdict.outcome) && (verdict.coverage.level === 'low' || conflicts.length > 0) || (verdict.outcome === 'inconclusive' && inv.static && inv.static.requests.credentials);
  inv.graph = graph.build(inv).toJSON();
  const report = { id: opts.id, status: 'done', url: input.url, final_url: inv.finalUrl, classification: verdict.outcome, risk_score: verdict.score, score_note: verdict.score_note, confidence: { coverage: verdict.coverage, independent_evidence_classes: verdict.independent_classes, calibrated: false },
    summary: summarise(inv, verdict), factors: verdict.factors, mitigating: verdict.mitigating, unknowns: verdict.unknowns, conflicts, hypotheses: hyp, human_review_recommended: !!humanReview,
    hops: inv.hops.map(h => ({ url: h.url, ip: h.ip, status: h.status, location: h.location, blocked: h.blocked, error: h.error })), tls: inv.finalTls ? { issuer: inv.finalTls.issuer, validTo: inv.finalTls.validTo, valid: inv.finalTls.authorized, error: inv.finalTls.authError } : null,
    page: inv.static ? { title: inv.static.title, forms: inv.static.forms, sensitive_requests: inv.static.sensitiveClasses, external_hosts: inv.static.externalLinkHosts, hidden_iframes: inv.static.hiddenIframes.length, downloads_blocked: inv.static.downloadLinks, text_excerpt: inv.static.visibleText.slice(0, 600), utfi: inv.static.utfi } : null,
    scripts: inv.js ? { findings: inv.js.findings, external_hosts: inv.js.externalHosts } : null, brand: inv.brand ? inv.brand.assessments : [], providers: inv.providers, rendered: inv.rendered ? { requests: inv.rendered.requests.length, blocked: inv.rendered.blocked, screenshot_sha256: inv.rendered.screenshotSha256, qr: inv.rendered.qr || null, ocr_chars: inv.rendered.ocrText ? inv.rendered.ocrText.length : null } : null,
    graph: inv.graph, cost_units: spent, budget_units: budget, duration_ms: Date.now() - t0, events: ev, recommendations: recs(verdict.outcome), safety: { forms_submitted: 0, downloads_executed: 0, cookies_sent: 0, page_instructions_followed: 0 } };
  return report;
}
function mergeStatic(a, b) { const m = { ...a }; if (b.textLength > a.textLength) { m.visibleText = b.visibleText; m.textLength = b.textLength; m.utfi = b.utfi; } m.forms = [...a.forms, ...b.forms.filter(f => !a.forms.some(x => x.action === f.action && x.fieldClasses.join() === f.fieldClasses.join()))]; m.looseFields = [...new Set([...a.looseFields, ...b.looseFields])]; m.sensitiveClasses = [...new Set([...a.sensitiveClasses, ...b.sensitiveClasses])]; m.requests = { credentials: a.requests.credentials || b.requests.credentials, payment: a.requests.payment || b.requests.payment, seedPhrase: a.requests.seedPhrase || b.requests.seedPhrase, otp: a.requests.otp || b.requests.otp }; m.offsiteCredentialForm = a.offsiteCredentialForm || b.offsiteCredentialForm; m.insecureCredentialForm = a.insecureCredentialForm || b.insecureCredentialForm; m.hiddenIframes = [...a.hiddenIframes, ...b.hiddenIframes]; m.urgency = a.urgency || b.urgency; m.reward = a.reward || b.reward; m.brandMentions = [...new Set([...a.brandMentions, ...b.brandMentions])]; m.promptInjectionAttempt = a.promptInjectionAttempt || b.promptInjectionAttempt; m.title = a.title || b.title; m.likelyJsRendered = false; return m; }
function hypotheses(inv, v) {
  const has = id => v.factors.some(f => f.id === id), H = [];
  const ph = ['offsite_credential_form', 'credential_request_on_lookalike', 'brand_lookalike_strong', 'seed_phrase_request', 'payment_request_lookalike'].filter(has);
  H.push({ id: 'credential_theft', supports: ph, contradicts: inv.brand && inv.brand.officialMatch ? ['host is an official brand domain'] : [], status: ph.length >= 2 ? 'supported' : ph.length ? 'possible' : 'not_supported' });
  const mw = ['executable_download', 'download_blocked'].filter(has); H.push({ id: 'malware_delivery', supports: mw, contradicts: [], status: mw.length ? 'possible' : 'not_supported', note: mw.length ? 'files were never downloaded or executed; needs sandbox analysis by a human' : undefined });
  const lis = has('verified_listing'); H.push({ id: 'known_threat', supports: lis ? ['verified provider listing'] : [], contradicts: [], status: lis ? 'supported' : 'not_supported' });
  const benign = !v.factors.some(f => !['context', 'script_obfuscation'].includes(f.class)); H.push({ id: 'benign', supports: benign ? ['no concrete risk behaviour found'] : [], contradicts: v.factors.filter(f => !['context', 'script_obfuscation'].includes(f.class)).map(f => f.id), status: benign ? (v.coverage.level === 'low' ? 'unverified' : 'plausible') : 'contradicted' });
  return H;
}
const recs = o => ({ likely_harmful: ['Do not enter any details on this site.', 'Do not install anything it offers.', 'If you already entered a password, change it now and contact the real company on its official number or app.', 'Report it to the organisation being imitated.'], suspicious: ['Do not enter passwords, codes or card details here.', 'Open the company\'s app or type its address yourself instead of using this link.', 'Ask someone you trust or the company directly if unsure.'], inconclusive: ['We could not confirm this link is safe or harmful. Avoid entering sensitive details unless you reached it yourself and trust it.'], likely_legitimate: ['No concerning behaviour was found, but always check you are on the address you expect before signing in.'] }[o]);
function summarise(inv, v) { const t = { likely_harmful: 'This link looks harmful.', suspicious: 'This link looks suspicious.', inconclusive: 'We could not tell whether this link is safe.', likely_legitimate: 'Nothing concerning was found.' }[v.outcome]; const top = v.factors.filter(f => !['context'].includes(f.class)).sort((a, b) => b.weight - a.weight).slice(0, 3).map(f => f.reason); return t + (top.length ? ' Main reasons: ' + top.join('; ') + '.' : '') + (inv.hops.length > 1 ? ` It redirected through ${inv.hops.length} step(s).` : ''); }
module.exports = { investigate, COST };
