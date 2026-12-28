#!/usr/bin/env python3 -I
"""Trains the benign-context model (hashed word/char n-gram logistic regression). Positives: existing authored train scams + real scam reports (60% group split).
Negatives: authored legit + real ordinary Nigerian SMS (60% group split). 40% real groups are held out for evaluation and never trained on.
Reads /tmp/v1scores.jsonl (made by tools/context/export_v1.js). Writes overlay/src/lib/context/context_model.json"""
import json, hashlib, base64, sys, numpy as np
sys.path.insert(0, 'tools/context'); from feat import feats, NB
from scipy.sparse import csr_matrix
from sklearn.linear_model import LogisticRegression
R = [json.loads(l) for l in open('/tmp/v1scores.jsonl')]
grp = lambda x: int(hashlib.md5(' '.join(x.lower().split()[:4]).encode()).hexdigest(), 16) % 100
D = [r for r in R if r['set'] == 'train' or (r['set'] == 'exais' and r['y'] == 'legit' and grp(r['x']) < 60) or (r['set'] == 'psy' and grp(r['x']) < 60)]
y = np.array([1 if r['y'] == 'scam' else 0 for r in D]); rows, cols, vals = [], [], []
for k, r in enumerate(D):
    for i, v in feats(r['x']).items(): rows.append(k); cols.append(i); vals.append(v)
X = csr_matrix((vals, (rows, cols)), shape=(len(D), NB))
m = LogisticRegression(C=4, max_iter=3000, class_weight='balanced').fit(X, y)
w = m.coef_[0]; sc = float(np.abs(w).max() / 127); q = np.round(w / sc).astype(np.int8)
meta = {'version': '0.1.0', 'type': 'hashed-ngram logistic (word 1-2, char_wb 3-5), int8 weights', 'nb': NB, 'scale': sc, 'bias': float(m.intercept_[0]), 'threshold': 0.3,
        'trained_on': {'n': len(D), 'positives': int(y.sum()), 'sources': ['authored train (AI-written)', 'ExAIS/FUNAAB real SMS 60% group split (legit only)', 'PsyScam real reports 60% group split'], 'held_out': '40% of real groups + dev + sealed'},
        'licence_status': 'TRAINED ON DATA WITHOUT A STATED LICENCE (ExAIS, PsyScam): ship in shadow mode only until the authors permit use', 'w': base64.b64encode(q.tobytes()).decode()}
json.dump(meta, open('overlay/src/lib/context/context_model.json', 'w'))
print('trained', len(D), 'pos', int(y.sum()), 'scale', sc, 'nonzero', int((q != 0).sum()))
