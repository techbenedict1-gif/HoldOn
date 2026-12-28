# D23 audit and implementation matrix (verified from source this session)

| Area | Status | Where | Gap |
|---|---|---|---|
| V1 detector (rules, tactics, hashed net, MLP, AETHER) | Implemented, frozen | `overlay/src/lib/detect.js` | over-alarms on casual Nigerian text (lab finding); uncalibrated |
| Orchestrator + shadow vetoes | Implemented, shadow | `orchestrator.js` | context veto passes the lab gate but awaits owner approval |
| UTFI (intent, report, conversation) | Partial | `lang/intent.js`, `utfi.js` | no calibration; no labelled Yoruba/Igbo/Hausa scam data; no OCR/NLI |
| Language engine (lexicon, POS, parser, emoji) | Implemented | `lang/*` | multilingual SCAM classification beyond EN/Pidgin not evidenced |
| Data store + acquisition engine | Implemented | `tools/data`, `tools/acquire` | 81,826 records, mostly tweets; few real labelled sets |
| DeepLink (guard, fetch, static/JS, brand, providers, risk, graph, browser, jobs) | Implemented v1 | `holdon-cloud/lib/deeplink` | weights uncalibrated; in-memory jobs; `--no-sandbox` dev browser; ~35 brands; no CT/ASN/WHOIS |
| Cloud API | Implemented | `holdon-cloud/server.js` | no persistence for jobs |
| **Evaluation lab** | **New this stage** | `tools/lab` | see LAB_STATUS.md |
| Document/email/image intelligence | Missing (only OCR/QR on rendered screenshots) | `deeplink/browser.js` | PDF/DOCX/XLSX/EML parsers not built |
| 24 fraud modules | Missing as separate modules | | only shape detectors in DeepLink |
| Voice/call, continuous-learning loop, expanded graph, multilingual models | Missing | | |

Duplicates noted: older `tools/eval.js`/`eval_store.js` overlap partly with the lab (kept; the lab supersedes them for model comparison). Licence constraints: NC data excluded; provider free tiers (Safe Browsing, VirusTotal) are non-commercial.
