# D26 STATUS — Complete Platform Transformation (2026-12-28)

Labels: **BUILT+TESTED** (automated tests executed here) · **BUILT, UNVERIFIED LIVE** (code exists, external/real-device check outstanding) · **NOT BUILT**.

## Audit (before this work)
Root PWA: 17-line service worker, single SVG icon, naive install button (hid itself after a click; no `appinstalled`, no standalone detection). Cloud: scan/intake/HEI/DeepLink/lab existed (D20–D25); no case store, no push, no reporter. Android starter: notification listener, DNS VPN, call screening, app auditor existed; no queue, no permission centre, no boot recovery, no WorkManager.

## Engine map
| Engine | State |
|---|---|
| Intelligence / Language Engine | BUILT+TESTED (D18–D25, V1 detector frozen) |
| Investigator | BUILT+TESTED (D24/D25 pipeline; `POST /v1/cases/:id/investigate`) |
| Evidence Engine | BUILT+TESTED (`lib/cases`: SHA-256, originals 0400 write-once, versioning, hash-chained audit, redaction of text/csv/json copies, delete) |
| Evidence Dossier PDF + ZIP | BUILT+TESTED (reportlab, founder attribution kept separate from case identities; ZIP verified against SHA256SUMS) |
| Reporter | BUILT+TESTED (state machine; "submitted" needs explicit user attestation; downloading a PDF never submits). No official reporting channel is bundled or verified. |
| Watchtower | BUILT+TESTED (dedupe, prefs, quiet hours, rate limits, grouping, retry/backoff, expired-subscription removal, generic lock-screen payload). RFC 8291/8292 push validated against an independent decryptor and a local mock endpoint. **Live delivery to FCM/Mozilla/Apple: BUILT, UNVERIFIED LIVE** (hosts blocked here). |
| Threat Network | BUILT+TESTED (facade over Emerging/DueProcess; official domains refused; no accusations) |
| PWA (manifest, icons, SW, offline page, install button, update flow) | BUILT+TESTED: unit tests + headless Chrome run (SW registered, shell cached, offline reload served). `beforeinstallprompt` prompt and real install on a device: **not tested** (headless). |
| PWA install analytics | BUILT+TESTED (`POST /v1/pwa/event`, enum only, per-IP rate limit, in-memory aggregate counters, `GET /v1/pwa/stats` with API key). Counters reset on restart. |
| Sentinel (Android) | Kotlin written (`HoldOnLocalEventQueue`, `HoldOnPermissionManager`, `HoldOnBootRecovery`, `HoldOnBackgroundWorker`, `HoldOnDeviceSecurityMonitor`) on top of existing listener/VPN/call-screening. **NOT COMPILED, NOT RUN** (no Android toolchain; no Gradle project file in `android-starter`; WorkManager dependency must be added). No device tests. |
| Response engine (quarantine, VPN blocking beyond existing DNS filter) | NOT BUILT (DNS filter pre-exists) |
| Model routing layer, audio transcription, video frame analysis, Guardian | NOT BUILT |
| Cases UI, Permission Centre UI, evidence inspect/correct UI, PDF share UIs, admin RBAC views | NOT BUILT (APIs exist) |
| Notification-event web-push subscription UI in the root PWA | NOT BUILT (API + service-worker handlers exist) |

## Install button behaviour (as implemented)
State is derived every time from: standalone display-mode / `navigator.standalone` / android-app referrer, `getInstalledRelatedApps()` if present, and whether a captured `beforeinstallprompt` exists. Nothing is written to localStorage. Re-evaluated on `appinstalled`, `visibilitychange`, `pageshow`, `focus`, display-mode change. Button hides only when installed; otherwise it shows, using the native prompt if available and browser-specific manual steps if not. Uninstall is not detected explicitly; the button returns when the page is next opened in a browser. Note: `getInstalledRelatedApps()` only reports apps listed in `related_applications`, which the manifest does not declare, so it is a no-op until a native app exists.

## Service worker
Versioned cache `holdon-v3`; never caches `/v1`, `/admin`, `/api`, Authorization-bearing requests or unlisted cross-origin hosts. Updates wait until the user confirms. **Background Sync is not implemented**: there is no queued offline write in the root app, so adding it would be a fake feature.

## Environment variables
`VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT`, `PUSH_ENDPOINT_HOSTS`, `DATA_DIR` (cases + `vapid.json`), plus earlier ones (`HEI_DB`, vision/search keys). To report install events from the PWA set `window.HOLDON_CLOUD` to the API origin (not set by default).

## Outstanding / needs real devices
Install flow on Android Chrome, iOS Safari, desktop Edge/Chrome; push delivery through real browser push services; compile and run the Kotlin; battery behaviour; permission revocation detection; Play policy review for `QUERY_ALL_PACKAGES` and notification access. Features needing Device Owner (silent app removal, forced settings) are not attempted.
