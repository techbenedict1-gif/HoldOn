#!/usr/bin/env python3 -I
"""Dataset dashboard computed ONLY from data/store/holdon_data.sqlite and the filesystem. No hardcoded numbers. Writes docs/DATA_DASHBOARD.md and models/data_dashboard.json."""
import sqlite3, json, os, re, time, collections
db = sqlite3.connect('data/store/holdon_data.sqlite'); q = lambda s, *p: db.execute(s, p).fetchall()
tot = q('SELECT COUNT(*) FROM records')[0][0]
REAL = {'naijasenti', 'exais_funaab', 'psyscam_d2'}
def tier(src, risk, origin):
    if src.startswith('authored_'): return 'synthetic (authored)'
    if src == 'psyscam_d2': return 'research-labelled (victim reports, unverified)'
    if src == 'exais_funaab': return 'weakly labelled real-world (volunteer SPAM/HAM)'
    if src == 'naijasenti': return 'real-world, human-annotated for SENTIMENT only (no fraud label)'
    if src == 'ncsu_sms_gateways': return 'real-world, automated scam flag (VirusTotal/APWG; not human-verified; includes promo spam)'
    return 'unverified'
by_tier = collections.Counter(); toks = 0; sents = 0; vocab = set()
for src, risk, origin, content in db.execute('SELECT source,risk_label,label_origin,content FROM records'):
    by_tier[tier(src, risk, origin)] += 1; w = re.findall(r"\w+", content.lower()); toks += len(w); vocab.update(w); sents += max(1, len(re.findall(r'[.!?]+(?:\s|$)', content)))
lang = q('SELECT language,COUNT(*) FROM records GROUP BY 1 ORDER BY 2 DESC'); regions = q('SELECT region,COUNT(*) FROM records GROUP BY 1')
src = q('SELECT r.source,COUNT(*),s.licence,s.redistributable FROM records r LEFT JOIN sources s ON s.id=r.source GROUP BY 1')
risk = q('SELECT risk_label,COUNT(*) FROM records GROUP BY 1'); split = q('SELECT source_split,COUNT(*) FROM records GROUP BY 1')
ndup = q('SELECT COUNT(*) FROM records WHERE duplicate_group IS NOT NULL')[0][0]; leak = q('SELECT COUNT(*) FROM records WHERE leakage_flag=1')[0][0]
run = json.loads(q('SELECT stats FROM runs ORDER BY ts DESC LIMIT 1')[0][0]); read = sum(v for k, v in run.items() if k.startswith('read:')); exact = run.get('exact_dup_total', 0)
size = os.path.getsize('data/store/holdon_data.sqlite'); lic_known = sum(n for s, n, l, r in src if l and l != 'none stated'); pii = q('SELECT COUNT(*) FROM records WHERE pii_redactions>0')[0][0]
d = dict(generated=time.strftime('%Y-%m-%d %H:%M'), unique_records=tot, records_read=read, exact_duplicates_removed=exact, exact_duplicate_rate=round(exact / max(1, read), 4), near_duplicate_records=ndup, leakage_flagged=leak, tokens=toks, sentences_approx=sents, vocabulary_types=len(vocab), languages=dict(lang), regions=dict(regions), sources=[dict(source=s, records=n, licence=l, redistributable=bool(r)) for s, n, l, r in src], risk_labels=dict(risk), splits=dict(split), evidence_tiers=dict(by_tier), records_with_pii_redacted=pii, storage_bytes_sqlite=size, licence_coverage=round(lic_known / tot, 3), training_readiness=dict(fraud_task_real_verified_records=0, note='NO record in the store is a human-verified real-world fraud/legitimate label; real-world fraud-task labels are weak or unverified'))
os.makedirs('models', exist_ok=True); json.dump(d, open('models/data_dashboard.json', 'w'), indent=1)
L = [f"# HoldOn data dashboard (generated {d['generated']} from data/store/holdon_data.sqlite)", '', f"Unique records **{tot:,}** (read {read:,}; exact duplicates removed {exact:,} = {d['exact_duplicate_rate']:.1%}; records in near-duplicate groups {ndup:,}; train/test leakage-flagged {leak:,}).", f"Tokens {toks:,} | sentences (approx) {sents:,} | vocabulary types {len(vocab):,} | SQLite {size/1e6:.1f} MB | PII-redacted records {pii:,}.", '', '## Evidence tiers (never mixed)'] + [f'- {k}: {v:,}' for k, v in by_tier.most_common()] + ['', '## Languages'] + [f'- {k}: {v:,}' for k, v in lang] + ['', '## Sources and licences'] + [f"- {s}: {n:,} records, licence: {l}, redistributable: {bool(r)}" for s, n, l, r in src] + ['', '## Risk labels as stored (source-assigned or synthetic; none human-verified for fraud)'] + [f'- {k}: {v:,}' for k, v in risk] + ['', '## Splits'] + [f'- {k}: {v:,}' for k, v in split] + ['', f"Licence coverage (records with a stated licence): {d['licence_coverage']:.1%}", '', '**Training readiness:** ' + d['training_readiness']['note'], '', 'Target of 20,000,000 records: NOT reached; current unique records are as shown above.']
open('docs/DATA_DASHBOARD.md', 'w').write('\n'.join(L) + '\n'); print('\n'.join(L))
