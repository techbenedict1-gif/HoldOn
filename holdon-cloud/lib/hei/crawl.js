'use strict';
/* Controlled multi-page website investigation (extends DeepLink; reuses its guarded fetcher + static analysis).
   Limits: maxPages, maxDepth, same-registrable-domain only (external hosts are LISTED and brand-assessed, never fetched here), request budget, concurrency, deadline, robots.txt honoured.
   Never logs in, never submits forms, never downloads files, no CAPTCHA bypass. Priority pages: contact, pricing, terms, privacy, apply/application, about, payment. */
const { safeFetch } = require('../deeplink/fetcher'), sx = require('../deeplink/staticx'), jsx = require('../deeplink/jsx'), urlx = require('../deeplink/urlx'), brand = require('../deeplink/brand'), robotsMod = require('./robots'), C = require('./claims');
const KINDS = [['contact', /contact|reach-us|support|help/i], ['pricing', /pric|fees?|plans?|rates?|cost/i], ['terms', /terms|conditions|tos\b/i], ['privacy', /privacy/i], ['apply', /apply|application|register|signup|sign-up|enrol|portal|loan|job|career/i], ['about', /about|who-we-are|company/i], ['payment', /pay|checkout|donat|invoice|billing/i]];
const kindOf = (u, text = '') => (KINDS.find(([, re]) => re.test(new URL(u).pathname) || re.test(text)) || [])[0] || 'other';
async function crawl(startUrl, o = {}) {
  const { maxPages = 8, maxDepth = 2, lookup, allow, timeout = 5000, maxBytes = 800000, deadline = Date.now() + 40000, concurrency = 2, respectRobots = true } = o; const fo = { lookup, allow, timeout, maxBytes, maxHops: 5 };
  const rb = respectRobots ? robotsMod.make(fo) : async () => true; const start = urlx.normalise(startUrl); if (!start.ok) return { error: 'bad_url' };
  const seen = new Set(), q = [{ url: start.url, depth: 0, kind: 'start' }], pages = [], skipped = [], external = new Map(); let requests = 0, rootReg = start.registrable;
  const take = () => { q.sort((a, b) => (a.kind === 'other') - (b.kind === 'other') || a.depth - b.depth); return q.shift(); };
  async function visit(it) {
    if (!(await rb(it.url))) { skipped.push({ url: it.url, reason: 'robots_disallow' }); return; } requests++;
    const r = await safeFetch(it.url, { ...fo, deadline }); if (!r.final) { pages.push({ url: it.url, kind: it.kind, depth: it.depth, error: r.error || r.stopped, hops: r.hops.length }); return; }
    const f = r.final; if (it.depth === 0) { const fr = urlx.normalise(f.url); if (fr.ok) rootReg = fr.registrable; }
    const rec = { url: f.url, requested: it.url, kind: it.kind, depth: it.depth, status: f.status, hops: r.hops.map(h => ({ url: h.url, status: h.status })), sha256: f.sha256, bytes: f.bytes, truncated: f.truncated };
    if (f.downloadBlocked) { rec.download_blocked = true; pages.push(rec); return; } if (!/html/i.test(f.contentType || '')) { rec.skipped = 'non-html'; pages.push(rec); return; }
    const html = f.body.toString('utf8'), st = sx.analyseHtml(html, f.url), js = jsx.analyseJs(st.scripts.map(s => s.code), { pageHost: new URL(f.url).hostname });
    const text = st.visibleText, ents = { money: [...new Set([...text.matchAll(C.RE.money)].map(m => m[0]))].slice(0, 15), phone: [...new Set([...text.matchAll(C.RE.phone)].map(m => m[0]))].slice(0, 10), email: [...new Set([...text.matchAll(C.RE.email)].map(m => m[0]))].slice(0, 10), account: [...new Set([...text.matchAll(C.RE.account)].map(m => m[0]))].slice(0, 10) };
    const desc = (html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i) || [])[1] || '', h1 = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '';
    Object.assign(rec, { title: st.title, purpose_text: [st.title, desc, h1.replace(/<[^>]+>/g, ' ')].filter(Boolean).join(' | ').slice(0, 300), text: text.slice(0, 20000), text_sha256: require('crypto').createHash('sha256').update(text).digest('hex'), entities: ents, forms: st.forms, sensitive_requests: st.sensitiveClasses, requests: st.requests, hidden_iframes: st.hiddenIframes.length, brand_mentions: st.brandMentions, script_findings: js.findings.map(x => x.id), prompt_injection_attempt: st.promptInjectionAttempt, tls: f.tls ? { issuer: f.tls.issuer, valid: f.tls.authorized, error: f.tls.authError, validTo: f.tls.validTo } : null, last_modified: f.headers && f.headers['last-modified'] || null });
    pages.push(rec);
    // discover links (internal queued by priority; external recorded, not followed)
    for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) { let u; try { u = new URL(m[1], f.url); } catch (e) { continue; } if (!/^https?:$/.test(u.protocol)) continue; const lt = m[2].replace(/<[^>]+>/g, ' ').slice(0, 60); const n = urlx.normalise(u.href); if (!n.ok) continue;
      if (n.registrable === rootReg) { const key = n.url.split('#')[0]; if (!seen.has(key) && it.depth < maxDepth && !/\.(png|jpe?g|gif|svg|css|js|pdf|zip|apk|exe|mp4|woff2?)(\?|$)/i.test(u.pathname)) { seen.add(key); q.push({ url: key, depth: it.depth + 1, kind: kindOf(key, lt) }); } } else external.set(n.host, (external.get(n.host) || 0) + 1); }
  }
  seen.add(start.url);
  while (q.length && pages.length + 0 < maxPages && requests < maxPages + 4 && Date.now() < deadline) { const batch = []; while (batch.length < concurrency && q.length && pages.length + batch.length < maxPages) batch.push(take()); await Promise.all(batch.map(visit)); }
  const stop = !q.length ? 'no_more_internal_links' : pages.length >= maxPages ? 'page_budget_reached' : Date.now() >= deadline ? 'deadline' : 'request_budget_reached';
  const okPages = pages.filter(p => p.title !== undefined); const claimedOrgs = [...new Set(okPages.flatMap(p => p.brand_mentions || []))];
  const ext = [...external].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([h, n]) => { const r = urlx.normalise('http://' + h); const b = r.ok ? brand.assess(h, r.registrable, [], '') : null; return { host: h, links: n, brand_relation: b && b.strongest ? { brand: b.strongest.brand, level: b.strongest.level } : null, followed: false }; });
  return { start: start.url, root_domain: rootReg, pages, skipped, stop_reason: stop, requests, limits: { maxPages, maxDepth, concurrency, same_domain_only: true, robots: respectRobots }, claimed_organisations: claimedOrgs, contact: { phones: [...new Set(okPages.flatMap(p => p.entities.phone))], emails: [...new Set(okPages.flatMap(p => p.entities.email))] }, payment_instructions: okPages.filter(p => p.entities.account.length || p.kind === 'payment').map(p => ({ url: p.url, accounts: p.entities.account, amounts: p.entities.money.slice(0, 5) })), external_hosts: ext, kinds_found: [...new Set(pages.map(p => p.kind))], safety: { forms_submitted: 0, logins: 0, downloads: 0 } };
}
module.exports = { crawl, kindOf };
