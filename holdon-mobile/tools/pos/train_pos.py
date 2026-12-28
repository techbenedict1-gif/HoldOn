#!/usr/bin/env python3 -I
"""Averaged-perceptron UPOS tagger trained ONLY on UD English-EWT train (CC BY-SA 4.0). Evaluates on EWT dev/test only. GUM/LinES (CC BY-NC-SA) are NOT used even for evaluation (owner decision 2026-12-26).
usage: python3 -I tools/pos/train_pos.py <ewt_dir> <out_model.json> [--prune N]"""
import sys, json, random, collections
random.seed(7)
def read(path):
    S = []; cur = []
    for ln in open(path, encoding='utf8'):
        ln = ln.rstrip('\n')
        if not ln:
            if cur: S.append(cur); cur = []
        elif ln[0] != '#':
            f = ln.split('\t')
            if '-' in f[0] or '.' in f[0]: continue
            cur.append((f[1], f[3]))
    if cur: S.append(cur)
    return S
def norm(w):
    if w.isdigit() and len(w) == 4: return '!YEAR'
    if any(c.isdigit() for c in w): return '!DIGITS'
    if w.startswith('http') or w.startswith('www.'): return '!URL'
    return w.lower()
def feats(words, i, t1, t2):
    w = words[i]; n = norm(w); F = ['b', 'w=' + n, 's3=' + n[-3:], 's2=' + n[-2:], 's1=' + n[-1:], 'p1=' + n[:1], 'p2=' + n[:2], 't1=' + t1, 't1t2=' + t1 + '|' + t2, 't1w=' + t1 + '|' + n]
    F.append('cap=%d%d%d' % (w[:1].isupper(), w.isupper(), i == 0)); F.append('hy=%d' % ('-' in w))
    for d, nm in ((-1, 'm1'), (-2, 'm2'), (1, 'a1'), (2, 'a2')):
        j = i + d; x = norm(words[j]) if 0 <= j < len(words) else '!PAD'; F.append(nm + '=' + x)
        if abs(d) == 1: F.append(nm + 's3=' + x[-3:])
    return F
class P:
    def __init__(s, tags): s.tags = tags; s.w = collections.defaultdict(dict); s.tot = collections.defaultdict(dict); s.ts = collections.defaultdict(dict); s.i = 0
    def score(s, F):
        sc = dict.fromkeys(s.tags, 0.0)
        for f in F:
            for t, v in s.w.get(f, {}).items(): sc[t] += v
        return sc
    def upd(s, truth, guess, F):
        s.i += 1
        if truth == guess: return
        for f in F:
            wd = s.w[f]; tt = s.tot[f]; ts = s.ts[f]
            for t, d in ((truth, 1.0), (guess, -1.0)):
                tt[t] = tt.get(t, 0.0) + (s.i - ts.get(t, 0)) * wd.get(t, 0.0); ts[t] = s.i; wd[t] = wd.get(t, 0.0) + d
    def avg(s):
        out = {}
        for f, wd in s.w.items():
            r = {}
            for t, v in wd.items():
                tot = s.tot[f].get(t, 0.0) + (s.i - s.ts[f].get(t, 0)) * v; a = tot / s.i
                if abs(a) > 1e-3: r[t] = a
            if r: out[f] = r
        return out
def tag_sent(model, tagdict, words):
    t1, t2 = '!S', '!S'; out = []
    for i, w in enumerate(words):
        n = norm(w); t = tagdict.get(n)
        if t is None:
            F = feats(words, i, t1, t2); sc = {tt: 0.0 for tt in model['tags']}
            for f in F:
                for tt, v in model['w'].get(f, {}).items(): sc[tt] += v
            t = max(sc, key=lambda k: (sc[k], k))
        out.append(t); t2, t1 = t1, t
    return out
if __name__ == '__main__':
    d = sys.argv[1]; outp = sys.argv[2]; prune = float(sys.argv[sys.argv.index('--prune') + 1]) if '--prune' in sys.argv else 0
    tr = read(d + '/en_ewt-ud-train.conllu'); dev = read(d + '/en_ewt-ud-dev.conllu'); te = read(d + '/en_ewt-ud-test.conllu')
    cnt = collections.defaultdict(collections.Counter)
    for s in tr:
        for w, t in s: cnt[norm(w)][t] += 1
    tagdict = {w: c.most_common(1)[0][0] for w, c in cnt.items() if sum(c.values()) >= 20 and c.most_common(1)[0][1] / sum(c.values()) >= 0.97}
    tags = sorted({t for s in tr for _, t in s}); p = P(tags)
    for it in range(8):
        random.shuffle(tr); c = n = 0
        for s in tr:
            words = [w for w, _ in s]; t1, t2 = '!S', '!S'
            for i, (w, t) in enumerate(s):
                g = tagdict.get(norm(w))
                if g is None:
                    F = feats(words, i, t1, t2); sc = p.score(F); g = max(sc, key=lambda k: (sc[k], k)); p.upd(t, g, F); c += g == t; n += 1
                g = t if tagdict.get(norm(w)) is None and False else (tagdict.get(norm(w)) or g)
                t2, t1 = t1, t
        print('iter', it, 'train acc on non-dict tokens', round(c / max(n, 1), 4), flush=True)
    W = p.avg()
    if prune:
        W = {f: {t: v for t, v in r.items() if abs(v) >= prune} for f, r in W.items()}; W = {f: r for f, r in W.items() if r}
    model = {'tags': tags, 'w': W, 'tagdict': tagdict}
    def acc(S):
        c = n = 0
        for s in S:
            pr = tag_sent(model, tagdict, [w for w, _ in s])
            for (w, t), q in zip(s, pr): c += t == q; n += 1
        return round(c / n, 4), n
    res = {'ewt_dev': acc(dev), 'ewt_test': acc(te)}
    q = {f: {t: round(v, 2) for t, v in r.items()} for f, r in W.items()}
    json.dump({'tags': tags, 'tagdict': tagdict, 'w': q, 'meta': {'trained_on': 'UD English-EWT train (CC BY-SA 4.0)', 'prune': prune, 'results_gold_tokens': res}}, open(outp, 'w'), separators=(',', ':'))
    print(json.dumps(res)); print('features', len(W))
