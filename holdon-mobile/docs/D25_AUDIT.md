# D25 audit: multimodal gaps and issue register (2026-12-28)

Scope: what HoldOn could and could not take as input before D25. Severity: S1 blocks the directive's core promise, S2 material, S3 minor.

| ID | Sev | Area / files | Root cause | Expected | Actual (before) | Correction | Verification |
|---|---|---|---|---|---|---|---|
| I-01 | S1 | intake (none) | Only text and URLs were accepted (`/v1/deeplink`, `/v1/hei`) | Screenshots and documents are investigated | A screenshot or PDF could not be submitted at all | `lib/intake/` image, screenshot, document modules + `POST /v1/investigate` | `test/intake.test.js` (23 tests), API checks in `test/test.js` |
| I-02 | S1 | OCR | No OCR in the service | OCR with per-word confidence, boxes, traceability | none | `py/image_ocr.py` (tesseract TSV, preprocessing variants, orientation verified by OCR score) | clear/dark/jpeg/tiny/rotated/blurry/blank tests |
| I-03 | S1 | file safety | No upload validation existed because nothing was uploaded | Magic-byte typing, size/pixel/zip limits, executables refused, never executed | n/a | `validate.js`, `run.js` (isolated python `-I`, argv only, 0700 temp dir, timeout, output cap, minimal env) | validation, zip-bomb, traversal, disguised-exe tests |
| I-04 | S1 | document parsing | no PDF/DOCX/XLSX parsing | text per page, tables, links, metadata, scanned-page OCR, hidden sheets, formulas | none | `documents.js` + `py/doc_extract.py` | pdf/docx/xlsx/csv/json/zip tests |
| I-05 | S2 | prompt injection | OCR/document text could carry instructions to AI | reported as evidence, never obeyed | n/a (new surface) | `indicators.injectionAttempts`, pipeline finding, `instructions_in_content_followed: 0` | injection image test |
| I-06 | S2 | honesty of vision | no vision model in the sandbox | explicit capability limitation | n/a | `vision.js` adapter returns `not_configured`; real providers implemented but UNVERIFIED LIVE | vision tests with injected providers |
| I-07 | S2 | false structure from bad OCR | blurry OCR produced a "chat" with garbage | refuse to extract when unreadable | observed during build: chat_blurry.png was classified as a conversation | reliability gate (`unreadable_low_confidence`, nothing extracted) | blurry test |
| I-08 | S2 | rotated screenshots | tesseract psm 3 auto-rotates, so rotation scores tied (found while building) | orientation chosen by comparable scores | wrong rotation picked | psm 6 scoring across 4 rotations, accepted only when clearly better | rotated test (270 ccw restored) |
| I-09 | S2 | header detection | dark-mode header merged with bubbles | title bar separated from messages | header missed | full-width band test (`span`) + page background | chat_dark test |
| I-10 | S2 | disguised DOS/PE file | PE check needed a valid PE header | any `MZ` file refused | a bare `MZ` blob was accepted as text (found by the API test) | refuse any `MZ` start | API test |
| I-11 | S3 | monolithic verdict risk | verdict logic is in HEI | no second verdict engine | n/a | pipeline delegates to HEI/UTFI/DeepLink and only adds labelled multimodal findings | pipeline tests |
| I-12 | S3 | jobs | in-memory queue (pre-existing) | persistent queue | unchanged | NOT fixed; documented | n/a |

Not in scope of D25 code (carried forward): HEI search adapters unverified live; DeepLink weights uncalibrated; production non-`--no-sandbox` browser; per-category fraud modules; multilingual evaluation sets; Yoruba/Igbo/Hausa OCR models are not installed (tesseract here has 21 languages, none of them Nigerian).
