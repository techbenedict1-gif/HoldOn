# Acquisition report (generated 2026-12-26T13:26:05Z from data/acquire/ledger.jsonl; every row is a ledger fact)

Catalogue sources: 25 | acquired (bytes retrieved + sha256 recorded): 9 | attempted but not acquired: 14 | never attempted: 2

| id | category | adapter | licence status | last status | attempts | sha256 | upstream origin |
|---|---|---|---|---|---|---|---|
| naijasenti | social_text_multilingual | git | open | acquired | 1 | d04b779636ac | twitter-2019-2021/naijasenti |
| gemoji | knowledge_emoji | git | open | acquired | 1 | a673c0377587 | github/gemoji |
| ud_ewt | linguistic_treebank | git | open | acquired | 1 | 93f8e14e1cbd | LDC EWT web text |
| enron_spam | email_spam_ham | git | eval_only | acquired | 1 | e306921c83f7 | Metsis et al. 2006 Enron-Spam (Enron emails + SpamAssassin/Honeypot/BG spam) |
| exais_funaab | sms_spam_ham | git | unknown | acquired | 1 | 473245bd61e3 | ExAIS 2015 |
| frequencywords | language_frequency | git | open | acquired | 1 | 4c8b5a2807f3 | OpenSubtitles |
| masakhaner | ner_african | git | eval_only | acquired | 1 | 38f723ead141 | news-african |
| smish_dt | smishing_phishing | git | to_verify | quarantined | 1 |  | AGGREGATOR of 14 upstream datasets (Enron, UCI, ExAIS, Mendeley, Super, SpamHunter, SMS Gateways, Smishtank...) - NOT independent of them |
| spamhunter | smishing_phishing | git | to_verify | quarantined | 1 |  | SpamHunter 2022 |
| sms_gateways_ncsu | smishing_phishing | git | open | acquired | 2 | 5ea77d3fe964 | NCSU 2023 public-gateway SMS |
| spstudy_super | smishing_phishing | git | to_verify | quarantined | 1 |  | Super Dataset 2024 (merges earlier sets) |
| kor_smishing | smishing_phishing | git | to_verify | quarantined | 1 |  | Kor-Smishing 2024 |
| revised_indian_sms | smishing_phishing | git | to_verify | quarantined | 1 |  | RevisedIndian 2018 |
| phishing_dataset_url_features | url_features | git | to_verify | quarantined | 1 |  | Vrbancic 2020 |
| uci_sms_spam | sms_spam_ham | http | open | blocked | 1 |  | uci_sms_spam |
| phishtank_feed | url_threat_feed | http | eval_only | failed | 1 |  | phishtank_feed |
| urlhaus_recent | url_threat_feed | http | open | blocked | 1 |  | urlhaus_recent |
| openphish_community | url_threat_feed | http | eval_only | blocked | 1 |  | openphish_community |
| phishfuzzer | email_phishing | git | noncommercial | excluded_noncommercial | 2 |  | Toth, Gruschka, Bisztray 2026 (original seed emails + LLM variants) |
| phishing_pot | email_phishing | git | noncommercial | excluded_noncommercial | 3 |  | Phishing Pot (rf-peixoto) (original collection) |
| smishguard | sms_synthetic | git | open | acquired | 3 | 6d27c4ff3b2f | SmishGuard (Zimbabwe generator) (original collection) |
| mendeley_sms_phishing_mishra | scam_sms | manual | open | failed | 1 |  | Mishra & Soni 2022 (primary) |
| mendeley_financial_scams_bn_en | scam_sms | manual | to_verify | never_attempted | 0 |  | Mendeley Data (primary) |
| hf_moz_smishing | scam_sms | manual | to_verify | quarantined | 1 |  | Ali et al. 2025 (primary) |
| zenodo_phishing_email_curated | phish_email | manual | to_verify | never_attempted | 0 |  | aggregate of older corpora (MIRROR) |

## Failures and blocks (never silently dropped)
- 2026-12-25T06:34:10Z smish_dt: quarantined cloned for licence inspection only; set licence_status in the catalogue after human review
- 2026-12-25T06:34:12Z spamhunter: quarantined cloned for licence inspection only; set licence_status in the catalogue after human review
- 2026-12-25T06:34:13Z sms_gateways_ncsu: quarantined cloned for licence inspection only; set licence_status in the catalogue after human review
- 2026-12-25T06:34:14Z spstudy_super: quarantined cloned for licence inspection only; set licence_status in the catalogue after human review
- 2026-12-25T06:34:15Z kor_smishing: quarantined cloned for licence inspection only; set licence_status in the catalogue after human review
- 2026-12-25T06:34:16Z revised_indian_sms: quarantined cloned for licence inspection only; set licence_status in the catalogue after human review
- 2026-12-25T06:34:17Z phishing_dataset_url_features: quarantined cloned for licence inspection only; set licence_status in the catalogue after human review
- 2026-12-25T10:07:06Z uci_sms_spam: blocked network: <urlopen error Tunnel connection failed: 403 Forbidden (agent proxy: no rule or network setting allows this host)> (not retried, no workaround attempted)
- 2026-12-25T10:07:06Z phishtank_feed: failed network: <urlopen error [Errno -2] Name or service not known> (not retried, no workaround attempted)
- 2026-12-25T10:07:06Z urlhaus_recent: blocked network: <urlopen error Tunnel connection failed: 403 Forbidden (agent proxy: no rule or network setting allows this host)> (not retried, no workaround attempted)
- 2026-12-25T10:07:06Z openphish_community: blocked network: <urlopen error Tunnel connection failed: 403 Forbidden (agent proxy: no rule or network setting allows this host)> (not retried, no workaround attempted)
- 2026-12-26T08:31:14Z phishfuzzer: quarantined cloned for licence inspection only; set licence_status in the catalogue after human review
- 2026-12-26T08:32:18Z phishing_pot: quarantined cloned for licence inspection only; set licence_status in the catalogue after human review
- 2026-12-26T08:32:19Z smishguard: quarantined cloned for licence inspection only; set licence_status in the catalogue after human review
- 2026-12-26T13:22:55Z phishing_pot: quarantined cloned for licence inspection only; set licence_status in the catalogue after human review
- 2026-12-26T13:22:55Z smishguard: quarantined cloned for licence inspection only; set licence_status in the catalogue after human review
- 2026-12-26T13:26:05Z mendeley_sms_phishing_mishra: failed adapter manual has no automatic fetch; use register
- 2026-12-26T13:26:05Z hf_moz_smishing: quarantined quarantine: licence to_verify (needs human clarification before any use)
