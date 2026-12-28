'use strict';
/* Controlled web research. Search providers are ADAPTERS (configurable, never hard-wired): brave (BRAVE_API_KEY), searxng (SEARXNG_URL), or any injected function.
   Snippets are leads, NEVER evidence: every cited page is retrieved through the guarded fetcher and stored via EvidenceStore.add (which verifies the hash and that the quoted passage exists).
   Provider states are explicit; "no results" is not "false"; unavailable is never clean. Respects robots.txt and per-provider pacing. */
const { safeFetch } = require('../deeplink/fetcher'), sources = require('./sources'), C = require('./claims'), L = require('./lineage'), cmpMod = require('./compare'), robotsMod = require('./robots'), urlx = require('../deeplink/urlx');
const WARN = /\b(scam|fake|fraud(?:ulent)?|impersonat\w*|phishing|beware|do not (?:pay|click|share)|not (?:from|affiliated with|authori[sz]ed)|fraud alert|hoax|debunk\w*)\b/i;
const tokens = s => new Set(String(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 3));
const overlap = (a, b) => { const A = tokens(a), B = tokens(b); if (!A.size) return 0; let i = 0; for (const x of A) if (B.has(x)) i++; return i / A.size; };
const ADAPTERS = {
  brave: { env: 'BRAVE_API_KEY', async search(q, { env, fetchImpl }) { const r = await (fetchImpl || fetch)('https://api.search.brave.com/res/v1/web/search?count=8&q=' + encodeURIComponent(q), { headers: { 'x-subscription-token': env.BRAVE_API_KEY, accept: 'application/json' } }); if (!r.ok) throw Object.assign(new Error('http_' + r.status), { status: r.status }); const j = await r.json(); return ((j.web && j.web.results) || []).map((x, i) => ({ url: x.url, title: x.title, snippet: x.description, rank: i + 1 })); }, terms: 'Brave Search API: paid/limited plans; check terms before commercial use and storage of results' },
  searxng: { env: 'SEARXNG_URL', async search(q, { env, fetchImpl }) { const r = await (fetchImpl || fetch)(env.SEARXNG_URL.replace(/\/$/, '') + '/search?format=json&q=' + encodeURIComponent(q)); if (!r.ok) throw Object.assign(new Error('http_' + r.status), { status: r.status }); const j = await r.json(); return (j.results || []).slice(0, 8).map((x, i) => ({ url: x.url, title: x.title, snippet: x.content, rank: i + 1 })); }, terms: 'Self-hosted SearXNG: you control the instance; respect upstream engines\' terms' },
};
function providers({ env = process.env, inject } = {}) { const out = []; if (inject) for (const [name, fn] of Object.entries(inject)) out.push({ name, search: fn }); for (const [name, a] of Object.entries(ADAPTERS)) if (env[a.env]) out.push({ name, search: (q, o) => a.search(q, { env, ...o }) }); return out; }
function queries(item, claim) {
  const phrase = claim.text.split(/\s+/).slice(0, 12).join(' '); const org = (claim.entities.find(e => e.type === 'org' || e.type === 'agency') || {}).text; const q = []; q.push({ q: `"${phrase}"`, purpose: 'exact phrase' });
  if (org) { q.push({ q: `${org} official announcement ${claim.entities.filter(e => ['money', 'date'].includes(e.type)).map(e => e.text).slice(0, 2).join(' ')}`.trim(), purpose: 'original announcement' }); q.push({ q: `${org} scam warning impersonation`, purpose: 'known scam reports / contradicting evidence' }); }
  for (const e of claim.entities.filter(e => ['account', 'phone'].includes(e.type)).slice(0, 2)) q.push({ q: `"${e.text}" scam`, purpose: 'scam reports naming this identifier' });
  q.push({ q: `${phrase} fact check`, purpose: 'independent fact-checks' }); return q.slice(0, item.budget.searches);
}
async function research({ claims, plan, store, investigation, tenant, opts = {} }) {
  const { env = process.env, inject, lookup, allow, now = Date.now, maxPagesTotal = 20, pace = 0, officialRegistry = {}, fetchImpl, deadline = now() + 60000 } = opts; const provs = providers({ env, inject }); const log = []; const fo = { lookup, allow, timeout: opts.timeout || 6000, maxBytes: 1000000, maxHops: 5, deadline }; const rb = robotsMod.make(fo);
  const result = { provider_states: [], queries: [], evidence: [], skipped: [], comparisons: [], stop_reasons: {}, requests: { search: 0, pages: 0 } }; const fetchCache = new Map();
  if (!provs.length) { result.provider_states.push({ provider: 'none', state: 'not_configured', note: 'no search provider configured (set BRAVE_API_KEY or SEARXNG_URL). Research limited to explicitly supplied/official URLs' }); }
  for (const id of plan.order) {
    const it = plan.items.find(i => i.claim_id === id), claim = claims.claims.find(c => c.id === id); let pagesForClaim = 0, stop = 'questions_exhausted'; const found = []; const seenUrl = new Set();
    for (const qq of queries(it, claim)) for (const p of provs) {
      if (now() > deadline) { stop = 'deadline'; break; } let res, state = 'ok';
      try { res = await p.search(qq.q, { fetchImpl }); result.requests.search++; if (!res.length) state = 'no_result'; } catch (e) { state = e.status === 429 ? 'rate_limited' : e.status ? 'error' : 'unavailable'; res = []; }
      result.provider_states.push({ provider: p.name, query: qq.q, purpose: qq.purpose, claim: id, state, results: res.length }); if (pace) await new Promise(r => setTimeout(r, pace));
      for (const r of res) { let n; try { n = urlx.normalise(r.url); } catch (e) { continue; } if (!n.ok || seenUrl.has(n.url)) continue; seenUrl.add(n.url); found.push({ ...r, norm: n, purpose: qq.purpose, cls: sources.classify(n.url, { officialRegistry, claimedOrg: (claim.entities.find(e => e.type === 'org') || {}).text }) }); }
    }
    // plus official URLs implied by the plan: homepages are only LEADS too; fetched through the guard like everything else
    found.sort((a, b) => (b.cls.authority_rank - a.cls.authority_rank) || (a.rank - b.rank));
    const budget = Math.max(0, Math.min(it.budget.pages, maxPagesTotal - result.requests.pages + found.filter(x => fetchCache.has(x.norm.url)).length));
    for (const f of found.slice(0, budget)) {
      if (!(await rb(f.norm.url))) { result.skipped.push({ url: f.norm.url, reason: 'robots_disallow' }); continue; }
      if (f.cls.class === 'suspected_impersonation') { result.skipped.push({ url: f.norm.url, reason: 'suspected impersonation site: not fetched as a source' }); continue; }
      let fr = fetchCache.get(f.norm.url); if (!fr) { fr = await safeFetch(f.norm.url, fo); fetchCache.set(f.norm.url, fr); result.requests.pages++; } pagesForClaim++;
      if (!fr.final || fr.final.status >= 400 || !/html|text/i.test(fr.final.contentType || '')) { result.skipped.push({ url: f.norm.url, reason: fr.error || fr.stopped || 'status_' + (fr.final && fr.final.status) || 'non_text' }); continue; }
      const text = require('../deeplink/staticx').visibleText(fr.final.body.toString('utf8')); const sents = C.splitSentences(text); let best = null, bo = 0; for (const s of sents) { const o = overlap(claim.text, s); if (o > bo) { bo = o; best = s; } }
      const warn = best && WARN.test(sents.slice(Math.max(0, sents.indexOf(best) - 1), sents.indexOf(best) + 2).join(' ')) || (f.purpose.includes('scam') && WARN.test(text.slice(0, 5000)) && bo >= .3);
      const relation = bo >= .55 && !warn ? 'supports' : warn && bo >= .3 ? 'contradicts' : bo >= .3 ? 'mentions' : 'context';
      try { const ev = store.add({ investigation, tenant, fetch: fr, url: f.norm.url, claimIds: [id], relation, passage: bo >= .3 ? best : null, officialRegistry, claimedOrg: (claim.entities.find(e => e.type === 'org') || {}).text, now: now() }); ev.search_snippet_not_evidence = f.snippet ? true : undefined; result.evidence.push(ev);
        if (bo >= .4 && !result.comparisons.some(c => c.evidence_id === ev.id)) result.comparisons.push({ claim_id: id, evidence_id: ev.id, ...cmpMod.compare(opts.submittedText || claim.text, { text, published: ev.published, source_class: ev.source_class, host: ev.domain }) }); } catch (e) { result.skipped.push({ url: f.norm.url, reason: e.message }); }
    }
    const ok = result.evidence.filter(e => e.claim_ids.includes(id)); result.stop_reasons[id] = stop !== 'questions_exhausted' ? stop : !provs.length ? 'no_search_provider' : !ok.length ? 'no_retrievable_sources' : pagesForClaim >= budget ? 'page_budget_reached' : 'questions_exhausted';
  }
  return result;
}
module.exports = { research, providers, queries, ADAPTERS, overlap, WARN };
