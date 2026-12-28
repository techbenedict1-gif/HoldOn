#!/usr/bin/env python3
"""Trains the contextual-fusion logistic model on language-engine features. Train = data/train/*.jsonl features only.
C and the decision threshold are chosen on dev; sealed is evaluated once at the end. Writes overlay/src/lib/lang/data/fusion_model.json and models/fusion_report.json."""
import json, glob, numpy as np, sys
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, average_precision_score
def load(p): return [json.loads(l) for l in open(p)]
tr = sum([load(f) for f in sorted(glob.glob('data/lang/build/feat_*.jsonl')) if not f.endswith(('feat_dev.jsonl', 'feat_sealed.jsonl'))], [])
dv, se = load('data/lang/build/feat_dev.jsonl'), load('data/lang/build/feat_sealed.jsonl')
names = json.load(open('overlay/src/lib/lang/data/fusion_names.json')) if False else None
X = lambda r: np.array([x['f'] for x in r]); Y = lambda r: np.array([x['y'] for x in r])
Xt, yt, Xd, yd, Xs, ys = X(tr), Y(tr), X(dv), Y(dv), X(se), Y(se)
mu, sd = Xt.mean(0), Xt.std(0) + 1e-6
Z = lambda A: (A - mu) / sd
def ece(p, y, bins=10):
    e = 0
    for b in range(bins):
        m = (p >= b / bins) & (p < (b + 1) / bins + (b == bins - 1))
        if m.sum(): e += m.sum() / len(p) * abs(p[m].mean() - y[m].mean())
    return float(e)
def met(p, y, th):
    pr = p >= th; tp = int((pr & (y == 1)).sum()); fp = int((pr & (y == 0)).sum()); fn = int((~pr & (y == 1)).sum()); tn = int((~pr & (y == 0)).sum())
    P = tp / max(1, tp + fp); R = tp / max(1, tp + fn)
    return dict(threshold=round(float(th), 3), precision=round(P, 3), recall=round(R, 3), f1=round(2 * P * R / max(1e-9, P + R), 3), fpr=round(fp / max(1, fp + tn), 3), fnr=round(fn / max(1, fn + tp), 3), tp=tp, fp=fp, fn=fn, tn=tn)
best = None
for C in [0.01, 0.03, 0.1, 0.3, 1, 3]:
    m = LogisticRegression(C=C, max_iter=2000).fit(Z(Xt), yt); pd = m.predict_proba(Z(Xd))[:, 1]; a = roc_auc_score(yd, pd)
    print('C', C, 'dev AUC', round(a, 4)); best = (a, C, m) if best is None or a > best[0] else best
a, C, m = best; pd = m.predict_proba(Z(Xd))[:, 1]
# threshold: highest recall with dev FPR <= 2%
ths = np.linspace(0.05, 0.95, 91); ok = [t for t in ths if met(pd, yd, t)['fpr'] <= 0.02]; th = min(ok) if ok else 0.5
ps = m.predict_proba(Z(Xs))[:, 1]
def pack(p, y, th): return dict(auc=round(float(roc_auc_score(y, p)), 4), pr_auc=round(float(average_precision_score(y, p)), 4), ece=round(ece(p, y), 4), at_threshold=met(p, y, th), at_0_5=met(p, y, 0.5))
langs = sorted(set(r['lang'] for r in se)); per = {}
for L in langs:
    ix = np.array([r['lang'] == L for r in se]); per[L] = met(ps[ix], ys[ix], th) | dict(n=int(ix.sum()))
base = {}
for nm, rs, y in (('dev', dv, yd), ('sealed', se, ys)):
    p = np.array([r['p'] if r['p'] is not None else 0.5 for r in rs]); base[nm] = dict(auc=round(float(roc_auc_score(y, p)), 4), pr_auc=round(float(average_precision_score(y, p)), 4), at_0_85=met(p, y, 0.85), at_0_5=met(p, y, 0.5))
# ablation: drop language-id features
NAMES = json.load(open('/tmp/fusion_names.json')); li = [i for i, n in enumerate(NAMES) if n.startswith('lang_')]; keep = [i for i in range(len(NAMES)) if i not in li]
m2 = LogisticRegression(C=C, max_iter=2000).fit(Z(Xt)[:, keep], yt); ab = float(roc_auc_score(ys, m2.predict_proba(Z(Xs)[:, keep])[:, 1]))
# top weights
order = np.argsort(-np.abs(m.coef_[0]))[:15]
rep = dict(trained_on=dict(rows=len(tr), scam=int(yt.sum()), legit=int((1 - yt).sum()), files=sorted(glob.glob('data/train/*.jsonl'))), C=C, threshold_chosen_on_dev=round(float(th), 3), dev=pack(pd, yd, th), sealed=pack(ps, ys, th), sealed_per_language=per,
  existing_net_baseline=base, ablation_no_language_id_features_sealed_auc=round(ab, 4), top_weights=[[NAMES[i], round(float(m.coef_[0][i]), 3)] for i in order],
  caveats=['train data is AI-authored and template-like, with no group ids: dev/sealed numbers may differ on real traffic', 'sealed set is 182 messages: +-0.04 confidence on rates', 'pcm train rows are few (44)'])
json.dump(rep, open('models/fusion_report.json', 'w'), indent=1)
json.dump(dict(v=1, names=NAMES, w=[round(float(x), 5) for x in m.coef_[0]], b=round(float(m.intercept_[0]), 5), mu=[round(float(x), 5) for x in mu], sd=[round(float(x), 5) for x in sd], T=1, threshold=round(float(th), 3), note='logistic regression on language-engine features; trained by tools/lang/train_fusion.py'), open('overlay/src/lib/lang/data/fusion_model.json', 'w'), separators=(',', ':'))
print(json.dumps({k: rep[k] for k in ('C', 'threshold_chosen_on_dev', 'dev', 'sealed', 'existing_net_baseline', 'ablation_no_language_id_features_sealed_auc')}, indent=1)); print(json.dumps(per))
