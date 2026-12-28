# HoldOn data dashboard (generated 2026-12-28 21:51 from data/store/holdon_data.sqlite)

Unique records **81,826** (read 138,107; exact duplicates removed 56,281 = 40.8%; records in near-duplicate groups 11,021; train/test leakage-flagged 711).
Tokens 1,514,939 | sentences (approx) 105,376 | vocabulary types 106,304 | SQLite 94.9 MB | PII-redacted records 304.

## Evidence tiers (never mixed)
- real-world, human-annotated for SENTIMENT only (no fraud label): 61,017
- real-world, automated scam flag (VirusTotal/APWG; not human-verified; includes promo spam): 14,282
- weakly labelled real-world (volunteer SPAM/HAM): 3,789
- synthetic (authored): 1,968
- research-labelled (victim reports, unverified): 730
- unverified: 40

## Languages
- ha: 22,222
- ig: 15,968
- yo: 15,085
- und: 14,282
- pcm: 8,785
- en: 5,484

## Sources and licences
- authored_dev: 178 records, licence: project-internal, redistributable: True
- authored_en_pcm: 751 records, licence: project-internal, redistributable: True
- authored_ng: 787 records, licence: project-internal, redistributable: True
- authored_round2: 60 records, licence: project-internal, redistributable: True
- authored_round3: 10 records, licence: project-internal, redistributable: True
- authored_sealed: 182 records, licence: project-internal, redistributable: True
- exais_funaab: 3,789 records, licence: none stated, redistributable: False
- naijasenti: 61,017 records, licence: CC BY 4.0, redistributable: True
- ncsu_sms_gateways: 14,282 records, licence: MIT, redistributable: True
- psyscam_d2: 730 records, licence: none stated, redistributable: False
- smishguard_adversarial: 40 records, licence: MIT, redistributable: True

## Risk labels as stored (source-assigned or synthetic; none human-verified for fraud)
- suspicious: 16,441
- synthetic_legitimate: 1,002
- synthetic_scam: 1,006
- unverified: 63,377

## Splits
- dev: 178
- sealed: 222
- test: 16,457
- train: 39,092
- unspecified: 18,801
- validation: 7,076

Licence coverage (records with a stated licence): 94.5%

**Training readiness:** NO record in the store is a human-verified real-world fraud/legitimate label; real-world fraud-task labels are weak or unverified

Target of 20,000,000 records: NOT reached; current unique records are as shown above.
