# HoldOn AI: CosmosHack 2026 package

Everything below is what exists in this repository. No partnerships, certifications, customer adoption, or accuracy figures are claimed, because none exist or have been measured.

## 1. Product overview
HoldOn helps ordinary people check a suspicious screenshot, document, message or link before they act. It reads the material (OCR for images and scanned pages, safe parsing for PDF/Word/Excel), extracts the facts a scammer relies on (links, account numbers, amounts, phone numbers, transaction references), investigates the links and claims, and shows its evidence, what it could not check, and what to do. It says "could not tell" instead of guessing, and sends consequential, ambiguous cases to a human.

## 2. Architecture
`input -> file validation -> extraction (OCR / screenshot parsing / document parsing) -> language & context -> indicator extraction -> investigation engines (UTFI intent analysis, DeepLink page investigation, HEI claim research and reviewed verdict) -> correlation & relationship graph -> assessment -> report`. Each stage is a separate function timed and isolated by the pipeline runner; a failing stage degrades the report instead of crashing it. Uploaded content is data, never instructions; files are never executed; parsers run in isolated helper processes with timeouts.

## 3. What is innovative (and what is not)
- Evidence-first, traceable output: every extracted fact points back to the original file hash, page/line, OCR confidence and box.
- It refuses to invent: unreadable images yield no structure; chat roles are labelled as a low-confidence convention; documents are never called genuine because they are well-formed.
- Independent reviewer on the verdict (HEI) that can overrule the proposer; deterministic verdict path, no LLM required.
- Prompt-injection hostile content is reported as manipulation evidence.
- Not innovative: tesseract OCR and standard parsers are off-the-shelf. The value is the integration and the honesty rules.

## 4. Demo scripts (all runnable offline except where noted)
**Demo A: screenshot investigation.** Open `/investigate`, upload a chat screenshot in which "GTBank support" says the account is suspended and asks for a transfer plus a link. Show: stages, the OCR text with confidence, the extracted link/account/amount with their source box, the inferred-vs-direct graph, the verdict and "what to do". Then upload a blurry version to show "unable to read reliably" instead of a guess. Fixtures: `node -e` / `python3 -I holdon-cloud/test/fixtures/make.py <dir>` (synthetic).
**Demo B: website investigation.** Paste a message containing a link in the same page (text box). The engines run DeepLink (redirects, TLS, forms, brand mismatch) and the HEI claim research. Needs network access for live pages; offline, show the fixture-driven behaviour in `test/deeplink.test.js` and `test/hei.test.js` and the honest "unable to reach" output.
**Demo C: document investigation.** Upload the two PDFs `letter.pdf` (asks for a fee, odd domain) and `letter_v2.pdf` (says no fee, official domain). Show the conflict report (fee and link/date conflicts) and the statement that it cannot say which is genuine. Upload `budget.xlsx` to show the hidden sheet and the wrong total, and a scanned PDF to show page-referenced OCR.

## 5. Measured results (what was actually measured)
- Automated tests, offline: intake 23/23, cloud API 84/84 checks, DeepLink 30, HEI 20; V1 detector unchanged (precision 0.97, recall 0.90 on the repo's own eval set, 3 of 98 false alarms; this is the pre-existing text benchmark, not a multimodal result).
- Pipeline speed on synthetic fixtures: see `MULTIMODAL_STATUS.md` (about 0.1 to 1.5 s per input).
- Not measured: OCR accuracy on real screenshots, verdict accuracy on real multimodal cases, vision-model quality, load behaviour.

## 6. Limitations
See `MULTIMODAL_STATUS.md` ("Honest limits") and `D25_AUDIT.md` (carried-forward items).

## 7. Roadmap (not built)
Labelled real screenshot/document evaluation set in the evaluation lab; live verification of search and vision providers with real keys; Nigerian-language OCR models; persistent job queue; production-hardened browser sandbox; per-category fraud modules; calibration of DeepLink weights; owner decision on enforcing the open-context veto.
