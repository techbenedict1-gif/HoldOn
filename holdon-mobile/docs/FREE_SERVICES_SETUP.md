# Free services for HoldOn: what each does, where to get it, how to switch it on

Set these as environment variables on the machine that runs `holdon-cloud` (never in frontend code). Anything not set simply reports "not_configured"; nothing is faked.
Key/pricing/terms facts below were checked by web search on 2026-12-28; the services themselves were never called from the build sandbox. Re-read each service's terms before relying on it. HoldOn may be offered commercially, so check each service allows that.

## No account needed (already on by default)
| Service | What HoldOn learns | Code |
|---|---|---|
| RDAP via rdap.org | domain age, registrar | `lib/deeplink/providers.js` (`rdap`) |
| Cloudflare DNS-over-HTTPS | does the domain resolve, has mail | `doh` |
| crt.sh certificate logs (https://crt.sh) | when the first HTTPS certificate was issued | `crtsh` (new) |
| Internet Archive Wayback (https://archive.org/help/wayback_api.php) | does the site have any archived history | `wayback` (new) |

## Free key (checked against current pages on 2026-12-28)
| Service | Link | Steps | Env var | Catch |
|---|---|---|---|---|
| Google Safe Browsing | https://developers.google.com/safe-browsing/v4/get-started | 1) Google account. 2) https://console.cloud.google.com -> create project. 3) APIs & Services -> Library -> enable "Safe Browsing API". 4) Credentials -> Create credentials -> API key. 5) Copy it. | `GSB_API_KEY` | Free but NON-COMMERCIAL ONLY (https://developers.google.com/safe-browsing/v4/usage-limits). Commercial use must use Google's Web Risk API instead (check its pricing). |
| URLhaus / abuse.ch | https://auth.abuse.ch/ | 1) Open the link, sign in with Google, GitHub, X or LinkedIn. 2) Connect at least one login provider, click Save profile. 3) In the "Optional" section click Generate Key. 4) Copy the Auth-Key. API docs: https://urlhaus.abuse.ch/api/ | `URLHAUS_AUTH_KEY` | Key is mandatory since 30 June 2025. Read the abuse.ch terms for commercial use. |
| Brave Search API | https://api-dashboard.search.brave.com | 1) Sign up (a credit card is required). 2) Pick the Search plan. 3) Create an API key in the dashboard. | `BRAVE_API_KEY` | Brave dropped its old free plan in Feb 2026; you now get about $5 of free credit per month (roughly 1,000 searches), then $5 per 1,000. Check https://brave.com/search/api before relying on it. |
| PhishTank | https://phishtank.org/api_info.php | Optional app key; registration has been closed at times. HoldOn works without it. | `PHISHTANK_APP_KEY` | May be unavailable. |
| VirusTotal | https://www.virustotal.com/gui/join-us | Sign up, copy the key from your profile. | `VT_API_KEY` | Free key is non-commercial only. |

## Free, self-hosted (no key, you run it)
| Service | Link | Steps | Env vars |
|---|---|---|---|
| SearXNG (web research) | https://docs.searxng.org/admin/installation.html | Install with Docker, enable the JSON output format in `settings.yml`. | `SEARXNG_URL=http://localhost:8080` |
| Ollama + a vision model (image understanding) | https://ollama.com/download | Install, then `ollama pull qwen2.5vl:7b` (about 6 GB) or `qwen2.5vl:3b` (about 3.2 GB). Needs that much free RAM or GPU memory; screenshots never leave your server. | `OLLAMA_URL=http://localhost:11434` `VISION_MODEL=qwen2.5vl:7b` |
| Tesseract language packs (Yoruba, Igbo, Hausa, Swahili OCR) | https://github.com/tesseract-ocr/tessdata | Download `yor.traineddata`, `ibo.traineddata`, `hau.traineddata`, `swa.traineddata` into the Tesseract tessdata folder. Then pass `langs: "eng+yor"` etc. | none |

## After setting keys: verify live
Nothing above was run live in the build sandbox. After configuring, run one real investigation and read the "providers" lines in the report: each shows `ok`, `not_configured`, `unavailable` or `error`.
