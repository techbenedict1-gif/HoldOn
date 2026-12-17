# Responsible AI: how HoldOn avoids punishing innocent people

A scam detector can do real harm. A wrong block can cut off a market seller's customers, delay a hospital message, or list an honest person's phone number as a scammer's. HoldOn is built around the principle that **a false accusation is worse than a missed scam**, and that people must always have a way to be heard.

## What we found, and fixed
Averages hide unfairness, so we audited by group (`node tools/fairness.js`). The first model blocked **54%** of honest informal sellers sharing account details, wrongly warned 17% to 21% of Pidgin and French speakers, and treated everyday crypto trading as suspicious. Fixes: (1) only strong evidence may raise an alarm, (2) ordinary commerce, delivery fees, receipts, "congratulations" and the word "crypto" alone no longer count as scam evidence, (3) the model was retrained with these groups as hard negatives, (4) a new gentle state, "Can't tell from the message alone", covers messages that honest people and scammers both send.

Result on 160 unseen-wording honest messages per group (2026-10-28):

| Group | Alarmed | Blocked | Gentle check |
|---|---|---|---|
| Informal sellers sharing account details | 0.0% | 0.0% | 58.1% |
| Peer-to-peer crypto traders | 0.0% | 0.0% | 0.6% |
| Friends and family asking for small help | 0.0% | 0.0% | 26.9% |
| Nigerian Pidgin speakers | 1.2% | 0.0% | 0.0% |
| French speakers | 0.0% | 0.0% | 0.0% |
| Spanish speakers | 0.0% | 0.0% | 0.0% |
| Swahili speakers | 0.0% | 0.0% | 0.0% |
| Faith groups and charities | 0.0% | 0.0% | 0.0% |
| Landlords, lenders and billers | 0.0% | 0.0% | 0.0% |
| Honest employers and job seekers | 0.0% | 0.0% | 12.5% |
| Genuine customer support | 0.0% | 0.0% | 0.6% |
| Government, health and safety notices | 0.0% | 0.0% | 0.6% |

Average alarm rate 0.1%, worst group 1.2%, blocked 0%. Scams in French, Spanish, Swahili and Pidgin are still caught at 22% (alarm level) so fairness does not mean ignoring them.

## The cost, stated plainly
Being careful means missing some alarms. On 214 hand-written messages (four sets, one blind): **alarms are 100% precise (0 of 98 legitimate messages) and catch 57% of scams**. Counting gentle notices, **86% of scams get some notice and 8 of 98 legitimate messages get a gentle one**. The rest comes from context the message alone cannot give: link reputation, campaign membership, sender reputation. That is why the cloud exists.

## Safeguards in the product
1. **Evidence, not vibes.** Alarms need real pressure (fear, secrecy, fake authority), a request for secrets or device access, or a scam-category rule plus an ask. The model alone can never raise an alarm.
2. **Blocking needs two independent kinds of evidence** (rules, structure, model, community, campaign, sender). One signal can only quarantine.
3. **A phone number or link is a clue, not a verdict.** Numbers are often spoofed, so the owner of a listed number may be innocent. A reputation hit on a number alone never blocks.
4. **Listings expire.** Numbers after 14 days, domains after 60, unless fresh independent reports renew them.
5. **Protected services are never listed:** emergency and short codes, government, military and education domains, major public services. Operators can register verified sender IDs that content alone can never block.
6. **Anti-poisoning:** one reporter cannot publish anything; reporters must come from at least two networks; new accounts carry little weight; reporters who disagree with outcomes lose weight.
7. **Appeals:** anyone can appeal a listing (`POST /v1/appeal`). Domain owners prove control with a DNS record. Control proves identity, not innocence, so a listing is only held automatically if independent checks also look benign. A person reviews every appeal.
8. **Audit trail:** every listing, delisting, block decision and appeal leaves a record. Operators can read and reverse their own decisions. A reversal counts as evidence against the signals that caused it.
9. **Transparency:** `GET /v1/transparency` publishes listing counts, appeal outcomes, reversal counts and the safeguards, with no key needed.
10. **The response executor has brakes.** It runs in off, shadow (plan only) or enforce mode. High-impact actions such as publishing a link to the whole network need a person's approval. A circuit breaker downgrades blocks to quarantine if too many recent decisions are blocks. A global kill switch stops everything. It can never target protected services or cleared appeals, never attacks or contacts scammers, and every action is logged and reversible.
11. **Fail open.** If the service is down or unsure, messages pass.

## What it still cannot promise
It cannot know intent from words alone. Honest sellers and fake sellers write the same message, so those get a gentle "verify" note, never an accusation. The audit uses synthetic and hand-written messages written by one person, so real rates will differ; run the audit on real, consented traffic before going live and publish the result. Add more groups (for example other African languages, informal lenders, political and health messages) and re-run it every release.

## Checklist before launch
- [ ] Re-run `tools/fairness.js` and `tools/eval.js` on real labelled data from each country you launch in.
- [ ] Add native-speaker reviewed slices for Hausa, Yoruba, Igbo, Swahili and French.
- [ ] Staff an appeals inbox with a response target (the dashboard shows open appeals).
- [ ] Publish your transparency report monthly.
- [ ] Get a lawyer to review data handling for Nigeria's NDPA 2023, GDPR and telecom rules.
