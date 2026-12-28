#!/usr/bin/env python3 -I
"""Licence-clean context model ('open'): trained ONLY on data HoldOn may redistribute: authored scam/legit examples (project-internal, synthetic) and NaijaSenti train tweets (CC BY 4.0) as ordinary-text negatives.
NOT trained on ExAIS or PsyScam (no stated licence). Those are evaluation-only for this model. Reads data/store/holdon_data.sqlite. Writes overlay/src/lib/context/context_model_open.json (threshold set later by tune_open.js on VALIDATION data)."""
import json, sqlite3, base64, hashlib, random, sys, numpy as np
sys.path.insert(0, 'tools/context'); from feat import feats, NB
from scipy.sparse import csr_matrix
from sklearn.linear_model import LogisticRegression
db = sqlite3.connect('data/store/holdon_data.sqlite'); random.seed(3)
grp = lambda x: int(hashlib.md5(' '.join(x.lower().split()[:4]).encode()).hexdigest(), 16) % 100
auth = db.execute("SELECT content,source_label FROM records WHERE source LIKE 'authored_%' AND source IN ('authored_en_pcm','authored_ng','authored_round2','authored_round3')").fetchall()
pos = [c for c, l in auth if l == 'scam' and grp(c) >= 20]; neg_auth = [c for c, l in auth if l != 'scam' and grp(c) >= 20]   # 20% of authored held out for validation
neg_nij = []
for lang in ('pcm', 'yo', 'ig', 'ha'):
    rows = [r[0] for r in db.execute("SELECT content FROM records WHERE source='naijasenti' AND source_split='train' AND leakage_flag=0 AND duplicate_group IS NULL AND language=?", (lang,))]
    random.shuffle(rows); neg_nij += rows[:4000]
# Real positives: NCSU public-gateway smishing (MIT). Exact group < 40 only (40-59 tunes the threshold, >= 60 is the final test); at most 3 messages per near-duplicate campaign so one campaign cannot dominate.
ncsu, per = [], {}
for c, g in db.execute("SELECT content, duplicate_group FROM records WHERE source='ncsu_sms_gateways'"):
    if grp(c) >= 40: continue
    if g: per[g] = per.get(g, 0) + 1
    if g and per[g] > 3: continue
    ncsu.append(c)
pos += ncsu
D = [(t, 1) for t in pos] + [(t, 0) for t in neg_auth] + [(t, 0) for t in neg_nij]
y = np.array([l for _, l in D]); rows, cols, vals = [], [], []
for k, (t, _) in enumerate(D):
    for i, v in feats(t, strip=True).items(): rows.append(k); cols.append(i); vals.append(v)
X = csr_matrix((vals, (rows, cols)), shape=(len(D), NB))
m = LogisticRegression(C=4, max_iter=3000, class_weight='balanced').fit(X, y)
w = m.coef_[0]; sc = float(np.abs(w).max() / 127); q = np.round(w / sc).astype(np.int8)
meta = {'version': '0.3.0-open', 'type': 'hashed-ngram logistic (word 1-2, char_wb 3-5, diacritics stripped), int8 weights', 'strip': True, 'nb': NB, 'scale': sc, 'bias': float(m.intercept_[0]), 'threshold': 0.3,
        'trained_on': {'n': len(D), 'positives': int(y.sum()), 'sources': ['authored scams (synthetic, project-internal), 80% group split', 'NCSU public-gateway smishing messages (MIT; VirusTotal/APWG-flagged, not human-verified), exact group <40, <=3 per campaign', 'authored legit (synthetic) 80% group split', 'NaijaSenti v1.0.0 TRAIN tweets, CC BY 4.0 (pcm/yo/ig/ha, <=4000 each, leakage and near-dups removed) as ordinary-text negatives'], 'held_out': '20% authored groups; NaijaSenti validation+test; ExAIS and PsyScam (eval only)'},
        'licence_status': 'trained only on redistributable data (project-internal + CC BY 4.0 NaijaSenti, attribution required); positives are SYNTHETIC, so recall on real scams must be checked on real held-out reports', 'w': base64.b64encode(q.tobytes()).decode()}
json.dump(meta, open('overlay/src/lib/context/context_model_open.json', 'w'))
print('ncsu positives', len(ncsu)); print('trained n', len(D), 'pos', int(y.sum()), 'neg_nij', len(neg_nij), 'neg_auth', len(neg_auth), 'nonzero', int((q != 0).sum()))
