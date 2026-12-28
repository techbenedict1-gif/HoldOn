#!/usr/bin/env python3 -I
"""Dataset acquisition/ingest: parse -> privacy-screen -> normalise -> exact+near dedup -> write quarantined jsonl + stats.
Output goes to data/real_local/ (NOT bundled: licences unverified). Originals are kept untouched in the source dirs; labels preserved verbatim in `orig_label`.
usage: python3 -I tools/acquire/ingest.py"""
import csv, glob, hashlib, json, re, sys, io, collections, zipfile
csv.field_size_limit(1<<24)
OUT = 'data/real_local/'
PHONE = re.compile(r'(?<!\d)(?:\+?\d[\d\s().-]{7,}\d)(?!\d)'); MAIL = re.compile(r'[\w.+-]+@[\w-]+\.[\w.-]+'); ACC = re.compile(r'\b\d{10,16}\b')
def scrub(t):
    n = 0
    for rx, tag in ((MAIL, '[EMAIL]'), (PHONE, '[PHONE]'), (ACC, '[NUM]')):
        t, k = rx.subn(tag, t); n += k
    return t, n
def norm(t): return re.sub(r'\s+', ' ', t).strip()
def key(t): return hashlib.sha1(re.sub(r'[^a-z0-9]', '', t.lower()).encode()).hexdigest()
def finish(name, recs, meta):
    seen = {}; out = []; dup = 0; conflict = 0
    for r in recs:
        k = key(r['x'])
        if not k or len(r['x']) < 3: meta['rejected_short'] = meta.get('rejected_short', 0) + 1; continue
        if k in seen:
            dup += 1
            if seen[k]['orig_label'] != r['orig_label']: conflict += 1; seen[k]['label_conflict'] = True
            continue
        seen[k] = r; out.append(r)
    with open(OUT + name + '.jsonl', 'w') as f:
        for r in out: f.write(json.dumps(r, ensure_ascii=False) + '\n')
    meta.update(records_raw=len(recs), records_kept=len(out), exact_duplicates=dup, label_conflicts=conflict, labels=dict(collections.Counter(r['orig_label'] for r in out)),
                redactions=sum(r.get('redacted', 0) for r in out)); return meta
# ExAIS (FUNAAB). Cols: type,direction,...,label(idx 6),text(idx 7..). Text may contain commas.
recs = []; z = zipfile.ZipFile('/home/claude/real/SMS-Spam-Dataset/ExAIS_SMS Spam Dataset.zip')
for n in sorted(z.namelist()):
    if not n.endswith('.csv'): continue
    for row in csv.reader(io.StringIO(z.read(n).decode('latin-1'))):
        if len(row) < 8 or row[6] not in ('SPAM', 'HAM', 'Spam', 'Ham', 'spam', 'ham'): continue
        t = ','.join(row[7:]).strip().rstrip(','); t, k = scrub(norm(t))
        recs.append({'x': t, 'orig_label': row[6].upper(), 'direction': row[1], 'src': 'exais_funaab', 'redacted': k})
m1 = finish('exais', recs, {'id': 'exais_funaab_sms', 'note': 'label SPAM = unsolicited/promotional/service spam, NOT necessarily fraud; includes outgoing messages'})
recs = []
for row in csv.DictReader(open('/home/claude/real/PsyScam/data/D2.csv', encoding='utf-8', errors='replace')):
    t, k = scrub(norm(row['description'] or '')); recs.append({'x': t, 'orig_label': 'SCAM_REPORT', 'scam_type': row['scam_type'], 'pts': row['PTs'], 'src': 'psyscam_d2', 'redacted': k})
m2 = finish('psyscam', recs, {'id': 'psyscam_d2', 'note': 'victim-submitted scam REPORTS (positives only, may mix narrative with scam text); partial public subset'})
print(json.dumps([m1, m2], indent=1))
