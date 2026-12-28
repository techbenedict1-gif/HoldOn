# HoldOn DeepLink (D22) status

Read-only URL investigation engine in `holdon-cloud/lib/deeplink/`. It never logs in, submits forms, executes downloads or follows instructions found on a page. No accuracy figure is claimed: there is no labelled URL corpus here and no calibration has been done. The weights in `risk.js` are hand-set.

## Implemented and tested (30 deeplink tests + 72 cloud API checks, all green)
| Area | File | Notes |
|---|---|---|
| URL extract/normalise | `urlx.js` | defang, shorteners, userinfo trick, punycode, obfuscated IP notation, open-redirect params |
| SSRF guard | `guard.js` | blocks loopback/RFC1918/link-local+metadata/CGNAT/ULA/IPv4-mapped/NAT64, metadata hostnames, odd ports; ALL DNS answers must be public |
| Safe fetch | `fetcher.js` | IP pinning (no re-resolve => no DNS rebinding), manual redirects with per-hop log, hop cap, streaming byte cap, timeouts, no cookies/auth, TLS facts, downloads detected not read |
| Page comprehension | `staticx.js` | visible text, forms and field classes (password/OTP/card/seed/BVN), off-site actions, hidden iframes, meta refresh, downloads, brand mentions, urgency/reward, prompt-injection detection, UTFI intent analysis of page text |
| Static JS | `jsx.js` | obfuscation, eval/atob, cloaking, anti-automation, fingerprinting, keylogger shape, exfil channels (Telegram/Discord), clipboard, wallet-drainer shape; bot-protection and obfuscation are context only |
| Brand/identity | `brand.js` | ~35 official domains (starter registry); lookalike characters, 1-edit, embedded brand, subdomain use. Design resemblance never used |
| Providers | `providers.js` | Safe Browsing, URLhaus, PhishTank, VirusTotal (env keys), RDAP, DoH; honest `not_configured/unavailable/error`; 6 h cache; attribution + timestamp. OpenPhish disabled (non-commercial) |
| Risk fusion | `risk.js` | explicit weights, independent-class rule, false-positive guard (unfamiliar domain alone never exceeds inconclusive), uncalibrated flag |
| Graph | `graph.js` | confirmed/strong/possible/weak/unverified, provenance, expiry; refuses person-type edges |
| Orchestrator | `orchestrator.js` | staged cost-ordered pipeline, hypotheses, conflicts, human-review flag, event timeline, budgets |
| Isolated browser | `browser.js` | Playwright + Chrome through a local guarded proxy (same SSRF policy, pinned IPs); non-GET aborted (no form submit/exfil), downloads/permissions/popups/dialogs refused, request cap, screenshot hash, tesseract OCR, cv2 QR decode |
| Jobs/budget | `jobs.js` | queue, concurrency, per-tenant daily units, deferral instead of refusal, `topUp` hook, result cache |
| API/dashboard | `server.js`, `admin/deeplink.html` | `POST /v1/deeplink`, `GET /v1/deeplink/:id` (tenant-scoped), page at `/deeplink` (page text rendered as plain text only) |

Tests cover: private/metadata/IPv6/decimal-octal-hex IPs, mixed DNS answers, rebinding pinning, redirect-to-private, redirect loop, size cap, timeout, shortener-style chain, download, bad schemes, homographs, fake bank login, benign unfamiliar site, same-site login, Cloudflare-style page, obfuscated script, seed phrase page, prompt injection, hidden iframe + Telegram exfil, provider failure/verified listing, graph rules, budgets, JS-built form via real browser, auto-submitted POST never reaching the server, metadata/private requests blocked inside the browser, request cap, screenshot+OCR.

## Partial / experimental
- Visual stage: screenshot hash, OCR, QR only. No logo/brand visual matching (deliberately: design alone is not evidence).
- 24 scam-type modules: not separate modules. Page text goes through UTFI intent analysis and the factor list; specific types (wallet drainer, tech-support alert, credential theft, malware delivery, reward bait) have shape detectors. Most of the 24 are NOT individually implemented.
- Brand registry is small; unknown brand means "unknown", not safe.
- Document/email/QR investigation: URLs extracted from text via `/v1/deeplink {text}`; QR decoded only from rendered screenshots. No PDF/attachment/email parsing yet.
- Feedback/learning loop: none built (so nothing can be poisoned). Conflict resolution is rule-based.
- Job store is in memory (lost on restart; resume = re-run, which is safe because nothing is mutating).

## Not implemented
Certificate Transparency lookups, ASN/hosting reputation, WHOIS history, favicon/page-hash clustering, live CAPTCHA handling (by design we do not bypass), per-user paid top-up billing, persistent queue, a labelled evaluation set, calibration.

## Security notes and limits
- Chrome runs `--no-sandbox` because the container is root. Production must run the browser stage in a disposable container/VM with no secrets.
- The guard resolves before connecting and pins the IP. Chrome is forced through the guarded proxy; direct network is not available to it.
- `allow` (loopback exceptions) is test-only and never set by server code.
- Bot challenges are reported as "limited inspection", not as risk.
- The SMS-trained V1 text detector is out-of-distribution on web prose; on page text it counts only when the intent engine found a real request.

## Dependencies / external services / cost
Node 22 only for guard/fetch/analysis. Optional: Playwright + Chrome, tesseract, python3+cv2. External (all optional): Safe Browsing, URLhaus, PhishTank, VirusTotal keys via env; RDAP and Cloudflare DoH keyless. Check each provider's terms before commercial use (VirusTotal free tier and Safe Browsing free tier are non-commercial). Costs: static-only investigations are CPU/bandwidth only; the browser stage is about 8 budget units vs 1 for fetch (default 60 units/tenant/day, env `DEEPLINK_DAILY_UNITS`). Dollar costs not estimated here because no hosting was measured.
