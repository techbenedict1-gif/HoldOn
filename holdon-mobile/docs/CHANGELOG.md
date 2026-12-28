# CHANGELOG
## 2026-12-28 D26
Added lib/cases, lib/notify, lib/threatnet, PWA (manifest/icons/sw/offline/install-state), /v1/pwa/event, Kotlin Sentinel foundation. Tests: d26 (12), pwa (4).

## 2026-12-26 (evening) UTFI
- intent engine, UTFI report layer, shadow intent module, /v1/utfi, 16+4 tests, docs/UTFI_STATUS.md.


## D25 multimodal investigation (2026-12-28)
- Added `holdon-cloud/lib/intake/` (validate, run, image + `py/image_ocr.py`, screenshot, indicators, vision adapter, documents + `py/doc_extract.py`, compare, pipeline), `POST /v1/investigate` + `GET /v1/investigate/:id`, `/investigate` UI, `test/intake.test.js` (23), fixture generator `test/fixtures/make.py`.
- Docs: D25_AUDIT.md, MULTIMODAL_STATUS.md, COMPETITION_PACKAGE.md. V1 detector untouched (net.json md5 e0e883b1).

## D24 HEI
Added holdon-cloud/lib/hei/* (claims, planner, evidence, sources, lineage, compare, contradiction, research, robots, crawl, verdict, reviewer, index), POST /v1/hei + GET /v1/hei/:id, test/hei.test.js (20) + 6 API checks. DeepLink/UTFI/V1 unchanged.

## D23 lab
Added tools/lab/* (metrics, sets, models, run, weaknesses, compare, registry, cli, dashboard), tests/lab (8), docs/LAB_STATUS.md, docs/D23_AUDIT.md, docs/lab dashboards, data/lab reports. V1 unchanged.

## D22 DeepLink
Added holdon-cloud/lib/deeplink/* (urlx, guard, fetcher, staticx, jsx, brand, providers, risk, graph, orchestrator, browser, jobs), POST /v1/deeplink + GET /v1/deeplink/:id, admin/deeplink.html, test/deeplink.test.js (30), +7 cloud API checks. V1 unchanged (net.json e0e883b1, eval P0.97 R0.90 3/98).

## 2026-12-26
- Emoji corpus ingested (100% KB coverage, +10 Unicode 15.1 sequences); NC data locked out of train AND eval (store.js, pipeline default, registry, POS/parser OOD numbers withdrawn); smishguard (MIT) acquired + 40-case authored eval; discover.py (GitHub API unavailable -> --import); 4 manual-upload sources catalogued; store rebuilt (81,826 unique).

# CHANGELOG
## 1.4.0 (2026-12-24) emoji intelligence, capability report; 1.3.x dependency parser, factuality, kgraph v2; 1.2.0 relations/coref/kgraph v1; 1.1.0 trained POS + WSD rebuild.

## 2026-12-25 D17
- Data pipeline (dedup, near-dup, leakage flag, PII redaction), SQLite store, generated dashboard; registry entries for gemoji/NaijaSenti/FrequencyWords/MasakhaNER.
- Open licence-clean context model (shadow/opt-in) + tuning/eval tools; benign.js use(name); orchestrator.setContextModel.
- tests/lang/data_store.test.js.

## 2026-12-25 (later)
- Enron-Spam probe, formal-text finding, net_formal.json shadow veto, eval tools (tools/net/*), cloud sync copies net_formal.json, registry entries.

## 2026-12-25 (evening)
- Split bug fix (tools/lib/split.js), acquisition engine (tools/acquire), source catalogue/ledger/reports, NCSU smishing ingestion + eval, open context model v0.3, net_formal v2 shadow veto, candidate-net tools (tools/net/*), tests (split, acquire).
