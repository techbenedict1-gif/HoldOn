## What it does
| Piece | What it does | Cost behaviour |
|---|---|---|
| `POST /v1/scan` | Scores text, a link or a number. Returns reasons, family, the lever and the ask, and a `novel` flag. | Local engine only: about $0.000005 |
| Deep checks (`deep:true`) | HoldOn's own checks (DNS, registration age, page structure, with an SSRF guard) | Free, no paid services |
| `/v1/report` + clustering | Each report is normalised, clustered by similarity, and counted by independent, credibility-weighted reporters | Cheap |
| New-scam discovery | A cluster becomes `emerging` at 3 weighted reporters and `confirmed` at 12 (or by an admin). Its links and numbers publish to `/v1/feed` automatically | Free |
| Suspicion graph | Risk spreads from known-bad links and numbers to new ones seen alongside them | Free |
| `/v1/rep/prefix/...` | Truecaller-style reputation with privacy: the phone sends 5 hash characters, so the server never learns which link or number was checked | Cacheable |
| `/v1/telco/*` | Batch SMS scoring with block, quarantine or allow, active campaigns, number reputation, and calibration against the operator's own labels | $0.00001 per message |
| Due process | Expiring listings, appeals with DNS ownership proof, protected services, verified sender IDs, two-signal blocking, decision audit and reversal, public transparency report | Free |
| Response executor | Playbooks turn detections into actions (warn, quarantine, block, notify the operator by signed webhook, capture evidence, publish an indicator, prepare a takedown). Modes: off, shadow, enforce. Approval queue, circuit breaker, kill switch | Free |
| Takedown packs | `POST /v1/takedown` finds the registrar and hosting abuse contacts through RDAP and drafts an evidence-backed abuse report for a person to send | About $0.00005 |

## Anti-poisoning (scammers will attack your reports)
One reporter, however many reports, cannot publish anything. New devices carry low weight (0.2 to 0.4). Weight grows with account age and with agreement with the final consensus. Indicators need 3 independent reporters and a safe-to-scam vote ratio under 30%. Well-known domains and official brand domains are never published. Telecom and business accounts carry fixed higher weight. You can approve or reject any campaign in `/admin`.

## Before production
Put it behind HTTPS (Cloud Run, Fly, Render or a VPS with Caddy). Replace `lib/store.js` with Postgres or Firestore. Set `DATA_DIR` on a persistent disk. Rotate `ADMIN_KEY`. Add monitoring. Have a lawyer review your privacy policy and any telecom data agreement (Nigeria's NDPA 2023, GDPR where relevant).
