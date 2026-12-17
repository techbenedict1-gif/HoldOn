# Business plan notes (assumptions, not promises)

## The insight everything rests on
Scammers have unlimited stories, but every scam must (1) pull a lever (urgency, authority, fear, greed, sympathy, scarcity, secrecy, fake proof) and (2) make an ask that moves something irreversible (money, a code, access, documents, your attention). HoldOn defends those two choke points, so a story it has never seen still trips the detector. Measured on synthetic unseen stories, the model caught 96% of scams at a 1% false-alarm limit. That is a relative measure only: real traffic decides.

## Why 99% is the wrong target
"Accuracy" hides the base rate and the cost of mistakes. A telecom blocking a legitimate bank alert is worse than missing one scam. The right target is: recall at a fixed false-positive rate on the operator's own traffic. Message text alone has a ceiling (a friend asking for money for lunch looks like a family-emergency scam). Beating it needs context: sender reputation, link reputation, campaign membership, volume bursts and what other people reported an hour ago. That is why the cloud and the community matter more than the model. Current measured results on 214 hand-written messages from four sets (one blind): alarms are 100% precise (0 of 98 legitimate messages) and catch 56% of scams; counting gentle "verify" notices, 90% of scams get some notice and 7 of 98 legitimate messages get a gentle one. Telecom buyers and regulators care most that honest people are not blocked, so HoldOn is deliberately conservative: see `docs/RESPONSIBLE_AI.md`.

## Who pays
| Customer | Why they pay | Starting price (test it) |
|---|---|---|
| Telecom operators | Block fraud SMS before it reaches subscribers, fewer complaints and regulator pressure, a feed of live campaigns | $0.30 to $0.80 per 1,000 messages scored, or a flat monthly platform fee plus volume |
| Banks and fintechs | Stop customers authorising payments under pressure, shared threat feed | Per active user or per API call |
| Small businesses | Payment-change checks, lookalike-domain monitoring, team rules | $3 per person per month |
| Consumers | Deeper checks, family sharing | $1.99 per month, always with a free tier that is genuinely good |
Free users are the sensors: each report makes the feed better for everyone. They cost about $0.001 to $0.003 per month each, so one paying user covers hundreds of them (run `node scripts/economics.js`).

## What telecom operators will ask for (build in this order)
1. A 30-day **shadow pilot**: you score their traffic without blocking, they label a sample, you report precision and recall at their false-positive limit using `/v1/telco/calibration`.
2. Data protection: no message text stored, templates only, processing agreement, in-country hosting if required.
3. Latency and uptime targets (under 50 ms per message for the local path is realistic), a status page, a fallback when you are down.
4. An operator-side integration: an SMS firewall hook or a REST call per message batch, and a feedback loop from subscriber complaints.
5. Certification, audits and references. These take months. Start with one friendly regional operator or fintech.

## How it finds new scams on its own
Reports and operator traffic are clustered into campaigns. Growth, number of independent reporters and model uncertainty raise a campaign's score, and its links and numbers publish to the feed automatically. A human approves or rejects borderline campaigns in `/admin`, and those decisions teach the system whom to trust. Low-confidence messages (novel patterns) queue for labelling, and confirmed campaigns export as training data (`/admin/api/training`), so the model improves from real scams.

## Where it could fail (be ready)
Scammers will test your detector and adapt. Run `tools/leaveout.js` and the evaluation sets on every model change, add the misses to training, and keep rules for explainability. They will also try to poison reports, so keep the anti-poisoning limits and admin review. And any false block of a real message costs trust, so default to warning, block only on strong evidence, and give people a way to appeal.

## Cost control checklist
Local engine first. Cache everything. Own checks before paid APIs. Monthly cap per provider. Free quotas that degrade gracefully. Prefix lookups that cache at the edge. Batch telecom calls. Review the admin spend panel weekly.

## Trust is the product
Regulators, banks and operators will adopt a scam filter that can show it does not harm honest customers. HoldOn ships with a per-group fairness audit, expiring listings, appeals, verified-sender protection, two-signal blocking, decision audit trails and a public transparency report (`docs/RESPONSIBLE_AI.md`). Offer operators the audit tool to run on their own traffic during the shadow pilot: it turns "trust us" into evidence.

## From detection to disruption (lawfully)
Detecting a scam is half the value. The executor turns a confirmed campaign into action: block it for the operator's subscribers, publish its links and numbers to everyone, and prepare takedown reports addressed to the registrar and hosting provider that can actually switch the site off. HoldOn never hacks back or contacts scammers: that is illegal, dangerous and unnecessary. Start operators in shadow mode so they see what it would do before it does anything.
