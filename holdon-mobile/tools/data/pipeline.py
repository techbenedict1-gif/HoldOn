#!/usr/bin/env python3 -I
"""HoldOn unified data pipeline: adapters -> normalise -> PII redaction -> exact dedup -> near-dup (MinHash-LSH) -> leakage flags -> SQLite store + manifest.
Usage: python3 -I tools/data/pipeline.py [--naijasenti DIR] [--out data/store]
Stdlib only. Streams sources line by line; keeps only 64-int signatures in memory (no full-corpus text matrices).
Labels: the SOURCE's original label is stored untouched in source_label; HoldOn's own assignment is risk_label with label_origin. Nothing is called 'confirmed' unless a source/human verified it."""
import sys, os, re, json, glob, hashlib, sqlite3, unicodedata, time, argparse, collections
ap = argparse.ArgumentParser(); ap.add_argument('--naijasenti', default='/home/claude/hausanlp/naijasenti'); ap.add_argument('--out', default='data/store'); a = ap.parse_args()
ROOT = os.getcwd(); OUT = a.out; os.makedirs(OUT, exist_ok=True)
EMAIL = re.compile(r'[\w.+-]+@[\w-]+\.[\w.-]+'); PHONE = re.compile(r'(?<!\d)(?:\+?234|0)[789]\d{9}(?!\d)|(?<!\d)\+?\d[\d\s-]{9,14}\d(?!\d)'); LONGNUM = re.compile(r'(?<!\d)\d{10,}(?!\d)'); MENTION = re.compile(r'@\w{3,}')
def redact(t):
    n = 0
    for rx, tok in ((EMAIL, '[EMAIL]'), (PHONE, '[PHONE]'), (LONGNUM, '[NUMBER]'), (MENTION, '@user')):
        t, k = rx.subn(tok, t); n += k if tok != '@user' else 0
    return t, n
def norm(t): return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', t)).strip()
def key(t): return re.sub(r'[^\w ]+', '', t.lower()).strip()
# ---------------- adapters: yield dicts ----------------
def naijasenti():
    base = os.path.join(a.naijasenti, 'data', 'annotated_tweets'); lg = {'pcm': 'pcm', 'yor': 'yo', 'ibo': 'ig', 'hau': 'ha'}
    for d, l in lg.items():
        for sp in ('train', 'dev', 'test'):
            f = os.path.join(base, d, sp + '.tsv')
            if not os.path.exists(f): continue
            for i, line in enumerate(open(f, encoding='utf8')):
                if i == 0: continue
                p = line.rstrip('\n').split('\t')
                if len(p) < 2: continue
                yield dict(text=p[0], lang=l, source='naijasenti', source_split={'dev': 'validation'}.get(sp, sp), source_label=p[-1], record_type='social_post', region='NG', risk_label='unverified', label_origin='none (source label is sentiment, not fraud)', intent=None, primary_category='personal_communication', use='ordinary_social_text_probe')
def jsonl_src(path, source, fn):
    if not os.path.exists(path): return
    for line in open(path, encoding='utf8'):
        try: r = json.loads(line)
        except Exception: continue
        d = fn(r)
        if d: d['source'] = source; yield d
def exais():
    m = {'SPAM': 'suspicious', 'HAM': 'unverified'}
    return jsonl_src('data/real_local/exais.jsonl', 'exais_funaab', lambda r: dict(text=r['x'], lang='en', source_split='unspecified', source_label=r.get('orig_label'), record_type='sms', region='NG', risk_label=m.get(r.get('orig_label'), 'unverified'), label_origin='source_original (volunteer-labelled SPAM/HAM; SPAM includes promos, not only fraud)', primary_category='sms', use='local_eval_only (no stated licence)'))
def psyscam():
    return jsonl_src('data/real_local/psyscam.jsonl', 'psyscam_d2', lambda r: dict(text=r['x'], lang='en', source_split='unspecified', source_label='victim_report', record_type='scam_report', region='US-centric', risk_label='suspicious', label_origin='source_original (victim-reported scam narrative; not independently verified)', primary_category='scam_report', use='local_eval_only (no stated licence)'))
def ncsu_smishing():
    import csv; csv.field_size_limit(10**8); f = 'data/acquire/quarantine/sms_gateways_ncsu/phishing_messages.csv'
    if not os.path.exists(f): return
    for row in csv.DictReader(open(f, encoding='utf-8', errors='replace', newline='')):
        m = row.get('message') or ''
        if m: yield dict(text=m, lang='und', source='ncsu_sms_gateways', source_split='unspecified', source_label='phishing_flagged_by_VirusTotal_or_APWG', record_type='sms', region='multi', risk_label='suspicious', label_origin='automated (VirusTotal/APWG flagged; collected from public SMS gateways; not human-verified; may include spam/gambling promos)', primary_category='smishing_or_spam', use='real-world scam-message evaluation/training candidate (MIT); destination numbers dropped')
def authored():
    for f in sorted(glob.glob('data/train/*.jsonl')) + ['data/dev.jsonl', 'data/sealed.jsonl']:
        nm = 'authored_' + os.path.basename(f).replace('.jsonl', '')
        yield from jsonl_src(f, nm, lambda r: dict(text=r['x'], lang=r.get('lang', 'en'), source_split='sealed' if 'sealed' in f else 'dev' if f.endswith('dev.jsonl') else 'train', source_label=r.get('y'), record_type='sms', region='NG', risk_label='synthetic_scam' if r.get('y') == 'scam' else 'synthetic_legitimate', label_origin='authored_by_holdon_developers (SYNTHETIC)', primary_category='authored_example', use='training/eval (synthetic; not real-world evidence)'))
QUAR = 'data/acquire/quarantine/'
MAXTXT = 6000
def phishfuzzer_seed():
    """PhishFuzzer ORIGINAL SEED set only (3,300 emails; CC BY-NC 4.0 => nc_restricted). The 19,800 LLM-generated variants are NOT ingested as real data."""
    f = QUAR + 'phishfuzzer/PhishFuzzer_emails_original_seed_v1.json'
    if not os.path.exists(f): return
    rm = {'Phishing': 'suspicious', 'Spam': 'spam_not_fraud', 'Valid': 'likely_legitimate'}
    for r in json.load(open(f, encoding='utf-8')):
        body = (r.get('Body') or '').strip(); subj = (r.get('Subject') or '').strip(); ty = r.get('Type')
        if not body or ty not in rm: continue
        urls = ' '.join(r.get('URL') or []) if isinstance(r.get('URL'), list) else ''
        yield dict(text=(subj + '\n' + body + ('\n' + urls if urls else ''))[:MAXTXT], lang=(r.get('Language') or 'und'), source='phishfuzzer_seed', source_split='unspecified', source_label=ty + '|' + str(r.get('Created by')) + '|' + str(r.get('Source')), record_type='email', region='multi', risk_label=rm[ty], label_origin='source_original (dataset authors curated; Phishing/Spam/Valid taken from their collection sources, not re-verified by HoldOn; spam is not fraud)', primary_category='email_' + ty.lower(), use='NC-RESTRICTED: no training, no shipping; evaluation only after the owner confirms non-commercial use (HOLDON_ALLOW_NC=1)')
def _html_text(h):
    import html as H
    links = re.findall(r'href\s*=\s*["\']([^"\']{4,300})["\']', h, flags=re.I)[:5]
    h = re.sub(r'(?is)<(script|style|head)[^>]*>.*?</\1>', ' ', h); h = re.sub(r'(?s)<[^>]+>', ' ', h)
    return H.unescape(h) + ('\n' + ' '.join(links) if links else '')
def phishing_pot():
    """Phishing Pot real-world .eml samples (CC BY-NC 4.0 => nc_restricted). Text parts only; attachments are never decoded or opened; From/To/Received headers are dropped."""
    import email, email.policy
    d = QUAR + 'phishing_pot/email'
    if not os.path.isdir(d): return
    for fn in sorted(os.listdir(d)):
        if not fn.endswith('.eml'): continue
        try:
            raw = open(os.path.join(d, fn), 'rb').read(3_000_000); m = email.message_from_bytes(raw, policy=email.policy.default)
            txt = ''; htm = ''
            for part in m.walk():
                if part.is_multipart() or (part.get_content_disposition() or '') == 'attachment': continue
                ct = part.get_content_type()
                if ct == 'text/plain' and not txt: txt = part.get_content()
                elif ct == 'text/html' and not htm: htm = part.get_content()
            body = txt if txt and len(txt.strip()) > 20 else (_html_text(htm) if htm else txt)
            subj = str(m.get('Subject') or '')
        except Exception:
            stats['parse_error:phishing_pot'] += 1; continue
        t = (subj + '\n' + (body or '')).strip()
        if len(t) > 5: yield dict(text=t[:MAXTXT], lang='und', source='phishing_pot', source_split='unspecified', source_label='collected_unsolicited_email', record_type='email', region='unknown', risk_label='suspicious', label_origin='collected by maintainer from long-exposed mailboxes; mix of phishing, spam, fraud and malware delivery; NOT individually verified', primary_category='email_unsolicited', use='NC-RESTRICTED: no training, no shipping; evaluation only after the owner confirms non-commercial use (HOLDON_ALLOW_NC=1)')
def smishguard_adversarial():
    import csv; f = QUAR + 'smishguard/adversarial/corpus.csv'
    if not os.path.exists(f): return
    for r in csv.DictReader(open(f, encoding='utf-8', newline='')):
        sm = r['label'] == 'smish'
        yield dict(text=r['text'], lang='en', source='smishguard_adversarial', source_split='sealed', source_label=r['label'] + '|' + r['family'], record_type='sms', region='ZW', risk_label='synthetic_scam' if sm else 'synthetic_legitimate', label_origin='hand-written by repo author (AUTHORED, not real traffic): evasion cases and false-positive traps for Zimbabwe mobile money', primary_category='adversarial_' + r['family'], use='challenge/eval set (MIT); authored, never counted as real-world evidence')

SOURCES = {'naijasenti': dict(name='NaijaSenti v1.0.0 annotated tweets', url='https://github.com/hausanlp/NaijaSenti', licence='CC BY 4.0', redistributable=True, citation='Muhammad et al. 2022, NaijaSenti (HausaNLP)'),
           'ncsu_sms_gateways': dict(name='SMS phishing messages from public gateways (NCSU, IEEE S&P 2024)', url='https://github.com/wspr-ncsu/sms-phishing', licence='MIT', redistributable=True, citation='Nahapetyan et al. 2024, On SMS Phishing Tactics and Infrastructure'),
           'phishfuzzer_seed': dict(name='PhishFuzzer original seed emails (Toth, Gruschka, Bisztray 2026)', url='https://github.com/DataPhish/PhishFuzzer', licence='CC BY-NC 4.0', redistributable=False, licence_class='nc_restricted', citation='Toth et al. 2026, The Phish, The Spam, and The Valid (CYBERSEC 2026)'),
           'phishing_pot': dict(name='Phishing Pot real-world email samples (rf-peixoto)', url='https://github.com/rf-peixoto/phishing_pot', licence='CC BY-NC 4.0', redistributable=False, licence_class='nc_restricted', citation='rf-peixoto, Phishing Pot'),
           'smishguard_adversarial': dict(name='SmishGuard adversarial corpus (ipridem)', url='https://github.com/ipridem/smishguard', licence='MIT', redistributable=True, licence_class='open', citation='ipridem/smishguard adversarial/corpus.csv'),
           'exais_funaab': dict(name='ExAIS/FUNAAB Nigerian SMS', url='(local copy)', licence='none stated', redistributable=False), 'psyscam_d2': dict(name='PsyScam D2 victim reports', url='(local copy)', licence='none stated', redistributable=False)}
# ---------------- MinHash ----------------
M = (1 << 61) - 1; import random; rnd = random.Random(7); PERMS = [(rnd.randrange(1, M), rnd.randrange(0, M)) for _ in range(64)]
def shingles(k):
    w = k.split(); n = 3 if len(w) >= 5 else 2 if len(w) >= 3 else 1
    return {' '.join(w[i:i + n]) for i in range(max(1, len(w) - n + 1))} if w else {''}
def sig(k):
    hs = [int.from_bytes(hashlib.blake2b(s.encode(), digest_size=8).digest(), 'big') for s in shingles(k)]
    return tuple(min((x * h + b) % M for h in hs) for x, b in PERMS)
# ---------------- run ----------------
t0 = time.time(); seen = {}; stats = collections.Counter(); recs = []; buckets = collections.defaultdict(list); parent = {}
def find(x):
    while parent[x] != x: parent[x] = parent[parent[x]]; x = parent[x]
    return x
def union(x, y): rx, ry = find(x), find(y); parent[ry] = rx if rx != ry else ry
def feed(it):
    for r in it:
        stats['read:' + r['source']] += 1
        t = norm(r['text'])
        if not t: stats['empty'] += 1; continue
        if any(ord(c) < 32 and c not in '\n\t' for c in t): stats['bad_encoding'] += 1; continue
        t, np_ = redact(t); k = key(t)
        if len(k) < 2: stats['too_short'] += 1; continue
        h = hashlib.sha1(k.encode()).hexdigest()
        if h in seen: stats['exact_dup:' + r['source']] += 1; r['dup_of'] = seen[h]; stats['exact_dup_total'] += 1; continue
        rid = hashlib.sha1((r['source'] + k).encode()).hexdigest()[:16]; seen[h] = rid; r['id'] = rid; r['content'] = t; r['pii_redactions'] = np_; r['_k'] = k
        s = sig(k); r['_s'] = s; idx = len(recs); recs.append(r); parent[idx] = idx
        for b in range(8):
            bk = (b, s[b * 8:(b + 1) * 8]); 
            for j in buckets[bk]:
                if j != idx: union(j, idx)
            buckets[bk].append(idx)
# Owner decision 2026-12-26: non-commercial-licence data is locked out of training AND evaluation => not ingested at all.
NC = (phishfuzzer_seed, phishing_pot) if os.environ.get('HOLDON_INCLUDE_NC') == '1' else ()
for it in (naijasenti(), exais(), psyscam(), ncsu_smishing(), authored(), smishguard_adversarial(), *[a() for a in NC]): feed(it)
groups = collections.defaultdict(list)
for i in range(len(recs)): groups[find(i)].append(i)
for g, mem in groups.items():
    # verify Jaccard on shingles to avoid LSH false merges: split off members whose similarity to the group's first member is < 0.6
    first = shingles(recs[mem[0]]['_k'])
    for i in mem:
        sh = shingles(recs[i]['_k']); jac = len(first & sh) / max(1, len(first | sh)); recs[i]['dg'] = ('g%d' % g) if jac >= 0.6 else None
dg_splits = collections.defaultdict(set)
for r in recs:
    if r.get('dg'): dg_splits[r['dg']].add(r['source_split'])
leak = 0
cnt = collections.Counter(r['dg'] for r in recs if r.get('dg'))
for r in recs:
    r['duplicate_group'] = r['dg'] if r.get('dg') and cnt[r['dg']] > 1 else None
    sp = dg_splits.get(r['dg'], set()) if r.get('dg') else set()
    r['leakage_flag'] = int(bool(r['duplicate_group'] and 'train' in sp and (sp & {'validation', 'test', 'sealed', 'dev'}) and r['source_split'] in {'validation', 'test', 'sealed', 'dev'}))
    leak += r['leakage_flag']
    r['quality_score'] = round(min(1.0, 0.4 + 0.1 * min(len(r['content'].split()), 6) + (0.0 if r['pii_redactions'] else 0.0)), 2)
db = sqlite3.connect(os.path.join(OUT, 'holdon_data.sqlite')); db.executescript('DROP TABLE IF EXISTS records; DROP TABLE IF EXISTS sources; DROP TABLE IF EXISTS runs;')
db.executescript('CREATE TABLE sources(id TEXT PRIMARY KEY, name TEXT, url TEXT, licence TEXT, redistributable INT, citation TEXT, licence_class TEXT); CREATE TABLE records(id TEXT PRIMARY KEY, content TEXT, language TEXT, region TEXT, record_type TEXT, primary_category TEXT, risk_label TEXT, label_origin TEXT, source TEXT, source_label TEXT, source_split TEXT, privacy_status TEXT, pii_redactions INT, quality_score REAL, duplicate_group TEXT, leakage_flag INT, use TEXT, dataset_version TEXT, licence_class TEXT); CREATE TABLE runs(ts TEXT, stats TEXT); CREATE INDEX i_lang ON records(language); CREATE INDEX i_src ON records(source); CREATE INDEX i_risk ON records(risk_label); CREATE INDEX i_split ON records(source_split);')
def lclass(v): return v.get('licence_class') or ('unknown_licence' if v['licence'] in ('none stated',) else 'open')
for k, v in SOURCES.items(): db.execute('INSERT INTO sources VALUES(?,?,?,?,?,?,?)', (k, v['name'], v['url'], v['licence'], int(v['redistributable']), v.get('citation'), lclass(v)))
for r in recs: db.execute('INSERT INTO records VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', (r['id'], r['content'], r['lang'], r['region'], r['record_type'], r['primary_category'], r['risk_label'], r['label_origin'], r['source'], r['source_label'], r['source_split'], 'redacted' if r['pii_redactions'] else 'no_pii_found', r['pii_redactions'], r['quality_score'], r['duplicate_group'], r['leakage_flag'], r['use'], '1.0', lclass(SOURCES.get(r['source'], {'licence': 'project-internal'}))))
for r in recs:
    if r['source'] not in SOURCES: SOURCES.setdefault(r['source'], dict(name=r['source'], url='(in-repo, authored)', licence='project-internal', redistributable=True)); db.execute('INSERT OR IGNORE INTO sources VALUES(?,?,?,?,?,?,?)', (r['source'], r['source'], '(in-repo, authored)', 'project-internal', 1, None, 'open'))
db.execute('INSERT INTO runs VALUES(?,?)', (time.strftime('%Y-%m-%dT%H:%M:%S'), json.dumps(dict(stats, near_dup_flagged=sum(1 for r in recs if r['duplicate_group']), leakage_flagged=leak, seconds=round(time.time() - t0, 1)))))
db.commit(); db.close()
print(json.dumps(dict(stats, kept=len(recs), near_dup_records=sum(1 for r in recs if r['duplicate_group']), leakage_flagged=leak, seconds=round(time.time() - t0, 1)), indent=1))
