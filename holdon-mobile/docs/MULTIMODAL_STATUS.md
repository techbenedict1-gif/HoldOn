# Multimodal investigation (D25): status

Honest labels: **BUILT+TESTED** (automated tests pass offline), **BUILT, NOT LIVE-VERIFIED** (code complete, needs an external key/service that was unavailable), **NOT BUILT**.

## What exists
| Capability | Status | Where |
|---|---|---|
| File validation (magic bytes, size, pixels, zip entries/ratio/traversal, executables refused) | BUILT+TESTED | `holdon-cloud/lib/intake/validate.js` |
| Image intake: decode, EXIF orientation, rotation verified by OCR score, preprocessing variants, tesseract words with confidence and boxes, QR decode, quality metrics, sha256 of original | BUILT+TESTED | `image.js`, `py/image_ocr.py` |
| Screenshot parsing: bubbles, side (alignment only), title bar, timestamps, kind from visible cues (chat / bank receipt / payment confirmation / investment ad / job offer / email), indicators with provenance | BUILT+TESTED on synthetic screenshots | `screenshot.js`, `indicators.js` |
| Vision-language adapter (Anthropic format and OpenAI-compatible) | BUILT, NOT LIVE-VERIFIED | `vision.js` (`ANTHROPIC_API_KEY`+`VISION_MODEL`, or `VISION_URL`+`VISION_KEY`+`VISION_MODEL`); without them: explicit `not_configured` limitation |
| PDF (embedded text per page, tables, link annotations, active-content flags, scanned-page OCR), DOCX, XLSX (hidden sheets, formulas, wrong totals), CSV/JSON/TXT, ZIP one level | BUILT+TESTED | `documents.js`, `py/doc_extract.py` |
| Two-document conflict comparison | BUILT+TESTED | `compare.js` |
| Modular pipeline with per-stage timing and graceful degradation | BUILT+TESTED | `pipeline.js` |
| API `POST /v1/investigate`, `GET /v1/investigate/:id` (tenant-scoped, per-tenant daily units) | BUILT+TESTED | `server.js` |
| UI `/investigate`: upload, progress, stages, OCR/evidence viewer, interactive relationship graph (direct vs inferred), history, JSON export, print | BUILT; smoke-tested headless with a mocked API (no JS errors); not user-tested | `admin/investigate.html` |

## Measured (synthetic fixtures, this sandbox, offline, 5 runs each, whole pipeline incl. engines): median wall time
chat screenshot 1.19 s, bank receipt 1.14 s, scanned PDF (1 page OCR) 1.51 s, text PDF 0.19 s, DOCX 0.11 s, XLSX 0.13 s. Process RSS about 190 MB after the run. These are speed numbers on invented, clean images; they say nothing about accuracy on real screenshots.

## Honest limits
- **No accuracy figures exist.** There is no labelled real screenshot/document set, so OCR accuracy and verdict quality on real-world inputs are unmeasured. Test images are synthetic and clean.
- OCR is not visual understanding. Logos, edited pixels and forged layouts are not assessed without a vision model, and a vision model's output is labelled unverified and never changes the verdict.
- Chat roles: "left/right" is measured; "device owner / other party" is a low-confidence convention unless an app text cue is present. No names or identities are inferred.
- OCR languages installed: English plus 20 others; **no Yoruba, Igbo, Hausa or Swahili models**. Pidgin/English text is read with the English model.
- The verdict is the existing deterministic HEI/UTFI/DeepLink logic (starter lists, uncalibrated weights). Web research needs `BRAVE_API_KEY` or `SEARXNG_URL` (not live-verified).
- Handwriting, photos of screens at angles, very long scrolling captures, and encrypted PDFs are not supported (encrypted PDFs are refused). Only the first frame of GIF/TIFF is read. Legacy .doc/.xls/.ppt are refused.
- Jobs are in memory (no persistence across restarts). Uploaded bytes are held only for the job's life and never written outside a private temp dir that is deleted after parsing.
- Needs `tesseract`, `pdftoppm`, and python3 with Pillow, numpy, opencv, pytesseract, pypdf, pdfplumber, python-docx, openpyxl on the host.

## Investigation battery (added after D25 delivery)
12 hand-written text cases run through the full pipeline offline (verification engines unreachable, so content analysis only): 5 of 5 scam-style messages (phishing, fake investment, fake job, impersonation, Pidgin) came out "highly suspicious"; 0 of 7 legitimate or benign messages (real job ad, official bank notice, treasury-bill news, raffle chat, school fees, shop sale, dinner plan) were accused; all 7 came out "inconclusive" because nothing could be verified online. This is a regression check on a tiny hand-written set, NOT an accuracy estimate. Locked in as a test in `holdon-cloud/test/intake.test.js` (24/24 pass).
