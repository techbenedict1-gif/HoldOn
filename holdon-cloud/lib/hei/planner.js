'use strict';
/* Investigation planner: per claim, what must be verified, with which authoritative sources, which technical checks, what would support/contradict, what is missing. Depth adapts to risk. */
const brand = require('../deeplink/brand');
const GOV = { cbn: 'cbn.gov.ng', firs: 'firs.gov.ng', jamb: 'jamb.gov.ng', nafdac: 'nafdac.gov.ng', ncc: 'ncc.gov.ng', efcc: 'efcc.gov.ng', inec: 'inecnigeria.org', waec: 'waecdirect.org', nysc: 'nysc.gov.ng' };
const DEPTH = { shallow: { searches: 2, pages: 2, crawl_pages: 0 }, standard: { searches: 5, pages: 6, crawl_pages: 6 }, deep: { searches: 10, pages: 14, crawl_pages: 14 } };
function plan(claimSet, { riskHint = 'unknown', maxDepth = 'deep' } = {}) {
  const items = claimSet.claims.map(c => {
    const byId = Object.fromEntries(claimSet.claims.map(x => [x.id, x])); const own = c.entities.filter(e => e.type === 'org' || e.type === 'agency').map(e => e.normalised); const orgs = [...new Set(own.concat(own.length ? [] : c.depends_on.flatMap(d => (byId[d] ? byId[d].entities : []).filter(e => e.type === 'org' || e.type === 'agency').map(e => e.normalised))))]; const urls = c.entities.filter(e => e.type === 'url'); const acct = c.entities.filter(e => e.type === 'account'); const phones = c.entities.filter(e => e.type === 'phone');
    const officialDomains = [...new Set(orgs.flatMap(o => (brand.BRANDS[o] || []).concat(GOV[o] ? [GOV[o]] : [])))];
    const risk = (c.types.includes('payment_instruction') ? 3 : 0) + (c.types.includes('link_instruction') ? 2 : 0) + (c.types.includes('authority_identity') ? 1 : 0) + (c.types.includes('offer_promise') ? 1 : 0) + (c.types.includes('deadline_threat') ? 1 : 0) + (riskHint === 'harmful' ? 2 : riskHint === 'suspicious' ? 1 : 0);
    const depth = risk >= 4 ? 'deep' : risk >= 2 ? 'standard' : 'shallow'; const questions = []; const checks = []; const support = [], contra = [], missing = [];
    if (orgs.length && (c.types.includes('authority_identity') || c.types.includes('offer_promise') || c.types.includes('requirement'))) { questions.push(`Did ${orgs.join('/')} publish this announcement or offer? (exact phrase + official domain)`); support.push('same statement on an official domain of the organisation'); contra.push('official notice warning of impersonation/scam using this wording', 'official page showing different terms'); if (!officialDomains.length) missing.push('no official domain known for ' + orgs.join('/') + ': needs a trusted institutional reference'); }
    if (urls.length) { for (const u of urls) checks.push({ tool: 'deeplink', target: u.normalised, why: 'inspect destination, redirects, forms, TLS, domain age' }); questions.push('Is the linked domain an official domain of the claimed organisation?'); support.push('link host on the official-domain list'); contra.push('lookalike/homograph domain, off-site credential form'); }
    if (acct.length) { questions.push('Is this account number published by the organisation as a payment destination?'); checks.push({ tool: 'compare', target: acct.map(a => a.normalised), why: 'compare with account details on official pages' }); support.push('same account on the official payment page'); contra.push('different account on official page', 'scam reports naming the account'); missing.push('account holder name cannot be verified without a bank lookup'); }
    if (phones.length) { questions.push('Is this phone number listed on the official contact page?'); checks.push({ tool: 'crawl', target: 'contact page', why: 'cross-reference contact information' }); }
    if (c.types.includes('deadline_threat') || c.time_sensitive) questions.push('Is the stated deadline/date consistent with the source and still current?');
    if (c.types.includes('legal_regulatory')) questions.push('Does the cited regulation/agency exist and say this? (primary text)');
    if (!questions.length) questions.push('Is this statement supported or contradicted by authoritative sources? (exact phrase search, fact-checkers)');
    return { claim_id: c.id, depth, risk, questions, authoritative_sources: officialDomains.length ? officialDomains : ['(none known: search for official domain from institutional references)'], technical_checks: checks, would_support: support, would_contradict: contra, missing_information: missing, time_sensitive: c.time_sensitive, depends_on: c.depends_on, budget: DEPTH[depth] };
  });
  const order = items.slice().sort((a, b) => b.risk - a.risk).map(i => i.claim_id); const total = items.reduce((a, i) => ({ searches: a.searches + i.budget.searches, pages: a.pages + i.budget.pages }), { searches: 0, pages: 0 });
  return { items, order, requested_budget: total };
}
module.exports = { plan, DEPTH };
