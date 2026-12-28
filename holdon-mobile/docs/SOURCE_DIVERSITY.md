# Source diversity and concentration (generated from the catalogue, ledger and SQLite store; no hand-written numbers)

## Sources by acquisition status
- acquired+usable: 8
- acquired, QUARANTINED (licence to_verify): 7
- blocked/failed: 5
- acquired, QUARANTINED (licence noncommercial): 2
- never attempted: 2
- acquired, QUARANTINED (licence unknown): 1

## Independent upstream origins (mirrors/aggregators collapsed)
- AGGREGATOR of 14 upstream datasets (Enron, UCI, ExAIS, Mendeley, Super, SpamHunter, SMS Gateways, Smishtank...) - NOT independent of them: smish_dt
- Ali et al. 2025 (primary): hf_moz_smishing
- ExAIS 2015: exais_funaab
- Kor-Smishing 2024: kor_smishing
- LDC EWT web text: ud_ewt
- Mendeley Data (primary): mendeley_financial_scams_bn_en
- Metsis et al. 2006 Enron-Spam (Enron emails + SpamAssassin/Honeypot/BG spam): enron_spam
- Mishra & Soni 2022 (primary): mendeley_sms_phishing_mishra
- NCSU 2023 public-gateway SMS: sms_gateways_ncsu
- OpenSubtitles: frequencywords
- Phishing Pot (rf-peixoto) (original collection): phishing_pot
- RevisedIndian 2018: revised_indian_sms
- SmishGuard (Zimbabwe generator) (original collection): smishguard
- SpamHunter 2022: spamhunter
- Super Dataset 2024 (merges earlier sets): spstudy_super
- Toth, Gruschka, Bisztray 2026 (original seed emails + LLM variants): phishfuzzer
- Vrbancic 2020: phishing_dataset_url_features
- aggregate of older corpora (MIRROR): zenodo_phishing_email_curated
- github/gemoji: gemoji
- news-african: masakhaner
- openphish_community: openphish_community
- phishtank_feed: phishtank_feed
- twitter-2019-2021/naijasenti: naijasenti
- uci_sms_spam: uci_sms_spam
- urlhaus_recent: urlhaus_recent

## Records in the HoldOn store by source (unique after exact + normalised dedup)
| source | records | share | licence |
|---|---|---|---|
| naijasenti | 61017 | 74.6% | CC BY 4.0 |
| ncsu_sms_gateways | 14282 | 17.5% | MIT |
| exais_funaab | 3789 | 4.6% | none stated |
| authored_ng | 787 | 1.0% | project-internal |
| authored_en_pcm | 751 | 0.9% | project-internal |
| psyscam_d2 | 730 | 0.9% | none stated |
| authored_sealed | 182 | 0.2% | project-internal |
| authored_dev | 178 | 0.2% | project-internal |
| authored_round2 | 60 | 0.1% | project-internal |
| smishguard_adversarial | 40 | 0.0% | MIT |
| authored_round3 | 10 | 0.0% | project-internal |

## Concentration by evidence role
- real, ordinary text (sentiment labels only): 61017 (74.6%)
- real, weak/automated scam flag: 14282 (17.5%)
- real, no stated licence (eval only/provisional): 4559 (5.6%)
- synthetic/authored: 1968 (2.4%)

## Missing / weak categories (honest gaps)
- real LEGITIMATE short SMS with a usable licence (only ExAIS HAM, unlicensed)
- real long-form phishing/BEC emails with a stated licence (none acquired; Enron-Spam is not a fraud label)
- real Nigerian-language scam messages (none)
- real mobile-money smishing (an AfricaNLP 2025 dataset exists on Hugging Face - host blocked here)
- URL/threat feeds (PhishTank/URLhaus/OpenPhish/UCI: network host blocked)
- real legitimate banking/OTP/delivery notifications (none)

Target independence: >=5 genuinely independent sources per category. Currently: real scam SMS = 1 independent licensed source (NCSU); real legitimate SMS = 0 licensed.
