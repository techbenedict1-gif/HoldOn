# HoldOn Evidence Intelligence (HEI) status (D24)

Code: `holdon-cloud/lib/hei/`. Tests: `holdon-cloud/test/hei.test.js` (20) plus 6 HEI API checks in `test/test.js`. API: `POST /v1/hei` {text?, urls?} -> 202 job; `GET /v1/hei/:id` (tenant-scoped). No numeric accuracy is claimed: none has been measured for HEI.

## Status by capability
| Capability | Status | Notes |
|---|---|---|
| Claim extraction (`claims.js`) | Implemented, tested on fixtures | rule-based; typed claims, entities (money/date/phone/email/account/url/org/agency), dependencies. Not evaluated on a labelled claim corpus |
| Investigation planner (`planner.js`) | Implemented, tested | per-claim questions, authoritative sources, checks, support/contradict evidence, missing info, risk-adaptive depth and budget |
| Evidence store (`evidence.js`) | Implemented, tested | SQLite, hash + provenance + freshness; a record can only come from a real guarded retrieval or hashed integration response; quoted passage must exist in retrieved text; tamper detection; tenant-scoped |
| Source authentication (`sources.js`) | Implemented (starter lists) | explained factors, no numeric credibility; HTTPS/design/rank explicitly not evidence; official list = built-in ~35 brands + .gov/.edu rules + caller-supplied registry; news/fact-checker/social lists are small starter lists |
| Lineage / duplicate detection (`lineage.js`) | Implemented, tested | shingle Jaccard + simhash; copies count as one lineage |
| Comparison (`compare.js`) | Implemented, tested | exact value/link differences, containment-based copy detection, benign-explanation notes |
| Contradictions (`contradiction.js`) | Implemented, tested | authority, then recency, else preserved as unresolved; never first-seen |
| Research (`research.js`, `robots.js`) | Implemented; tested with FAKE search providers only | adapters for Brave (`BRAVE_API_KEY`) and SearXNG (`SEARXNG_URL`) are written but NOT tested against the live services (no network/keys here). Snippets never count as evidence; pages fetched through the guarded fetcher; robots.txt honoured; provider states explicit |
| Multi-page crawl (`crawl.js`) | Implemented, tested | page/depth/concurrency/deadline limits, same registrable domain only, externals listed not followed, robots, no form submission, no downloads |
| Verdict + independent reviewer (`verdict.js`, `reviewer.js`) | Implemented, tested | 7 outcomes, 6 separate dimensions, finding-basis labels; reviewer re-checks evidence records and can overrule (R1-R9). Both are deterministic rules: there is NO language model in the verdict path, so "two models disagreeing" is not claimed |
| HEI orchestrator + API | Implemented, tested | budget units, stop explanations, unresolved list, qualitative confidence only |

## Behaviour verified by tests (all on local fixtures)
Genuine announcement with official link -> verified within checks performed; fake bank page with off-site credential form -> confirmed_malicious (needs >=2 independent observed classes or a verified listing); unknown domain not malicious; HTTPS not authenticity; no search result is not falsity; search outage reported, never clean; copied announcement with changed account/link not verified; outdated low-authority source cannot override a current official one; current official denial -> contradicted; ten copies = one lineage; prompt injection ignored; budget stop explained; crawl obeys limits/robots; evidence cannot be invented.

## Known weaknesses found while building (honest)
- The SMS-trained V1 text detector alarmed on a genuine bank fee announcement. HEI shows this as informational and does not let it block verification unless a strong intent act exists. The lab already showed V1 over-alarms on formal/announcement text.
- The UTFI intent engine counts "transfer fee" as a weak transfer request; HEI ignores weak acts.
- A claim phrase-match is token overlap, not semantic entailment: a source can "support" by wording overlap while meaning something else. A semantic/NLI check is NOT implemented.
- Search-result quality, official-domain coverage and news lists are the main limit on real-world recall.

## Not implemented / blocked
Live search provider validation (blocked: no keys/network here); document, email, image and QR intake into HEI (the OCR/QR helpers exist only inside DeepLink browser); favicon/page-similarity, CT logs, ASN/passive DNS; persistent job queue (jobs are in-memory; evidence is persistent when `HEI_DB` is set); evaluation of HEI on labelled data (no accuracy figures exist); user-facing HEI UI (only API; DeepLink has a page); autonomous monitoring/research publishing; the 24 specialised detectors as separate modules (lab shows where they are needed).

## Configuration
`BRAVE_API_KEY` or `SEARXNG_URL` (search), `HEI_DB` (evidence SQLite path), `HEI_DAILY_UNITS` (default 90/tenant/day), DeepLink variables as in DEEPLINK_STATUS.md. Costs: each investigation is budgeted in units (search 2, page 1, DeepLink 3, browser 8); search API pricing depends on the provider chosen.
