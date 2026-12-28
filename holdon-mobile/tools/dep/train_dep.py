# Arc-standard transition dependency parser, averaged perceptron, trained on UD English-EWT TRAIN only (CC BY-SA 4.0).
# Projective sentences only (non-projective skipped, counted). Usage: python3 -I train_dep.py <ewt_dir> <out.json> [epochs]
import sys, json, glob, random, numpy as np
ewt, out = sys.argv[1], sys.argv[2]; EP = int(sys.argv[3]) if len(sys.argv) > 3 else 6
def read(path):
    S, cur = [], []
    for line in open(path, encoding='utf8'):
        line = line.rstrip('\n')
        if not line:
            if cur: S.append(cur); cur = []
        elif line[0] != '#':
            c = line.split('\t')
            if '-' in c[0] or '.' in c[0]: continue
            cur.append((c[1].lower(), c[3], int(c[6]), c[7].split(':')[0]))
    if cur: S.append(cur)
    return S
def proj(S):
    h = [0] + [t[2] for t in S]
    for i in range(1, len(h)):
        a, b = sorted((i, h[i]))
        for k in range(a + 1, b):
            x = k
            while x != 0 and x != h[i] and x != i: x = h[x]
            if x != h[i] and x != i and x != 0: return False if False else _chk(h, i, k)
    return True
def _chk(h, i, k):
    x = k
    while x != 0:
        if x == h[i]: return True
        x = h[x]
    return h[i] == 0
def isproj(S):
    h = [0] + [t[2] for t in S]
    for i in range(1, len(h)):
        a, b = sorted((i, h[i]))
        for k in range(a + 1, b):
            if not _chk(h, i, k): return False
    return True
files = {k: glob.glob(f'{ewt}/*-ud-{k}.conllu')[0] for k in ('train', 'dev', 'test')}
train_all = read(files['train']); train = [s for s in train_all if isproj(s)]
print('train sents', len(train_all), 'projective', len(train))
labels = sorted({t[3] for s in train for t in s}); L = {l: i for i, l in enumerate(labels)}
ACTS = ['S'] + ['L:' + l for l in labels] + ['R:' + l for l in labels]; NA = len(ACTS)
def feats(stack, bufi, n, W, T, lm, rm, lml, rml):
    g = lambda a, i: ('<N>' if i is None else ('ROOT' if i == 0 else a[i - 1]))
    s0 = stack[-1] if stack else None; s1 = stack[-2] if len(stack) > 1 else None; s2 = stack[-3] if len(stack) > 2 else None
    b = lambda k: bufi + k if bufi + k <= n else None
    b0, b1, b2, b3 = b(0), b(1), b(2), b(3)
    w = lambda i: g(W, i); t = lambda i: g(T, i)
    tl = lambda i: t(lm.get(i)) if i is not None and i in lm else '<N>'; tr = lambda i: t(rm.get(i)) if i is not None and i in rm else '<N>'
    ll = lambda i: lml.get(i, '<N>') if i is not None else '<N>'; rl = lambda i: rml.get(i, '<N>') if i is not None else '<N>'
    d = min(abs(s0 - s1), 6) if s0 is not None and s1 is not None else -1
    f = ['b', 's0w=' + w(s0), 's0t=' + t(s0), 's0wt=' + w(s0) + t(s0), 's1w=' + w(s1), 's1t=' + t(s1), 's1wt=' + w(s1) + t(s1), 's2t=' + t(s2),
         'b0w=' + w(b0), 'b0t=' + t(b0), 'b0wt=' + w(b0) + t(b0), 'b1w=' + w(b1), 'b1t=' + t(b1), 'b2t=' + t(b2), 'b3t=' + t(b3), 'b1wt=' + w(b1) + t(b1),
         's0t_s1t=' + t(s0) + t(s1), 's0w_s1w=' + w(s0) + w(s1), 's0wt_s1t=' + w(s0) + t(s0) + t(s1), 's0t_s1wt=' + t(s0) + w(s1) + t(s1), 's0w_s1t=' + w(s0) + t(s1), 's0t_s1w=' + t(s0) + w(s1),
         's0t_b0t=' + t(s0) + t(b0), 's0w_b0w=' + w(s0) + w(b0), 's0wt_b0t=' + w(s0) + t(s0) + t(b0), 's0t_b0wt=' + t(s0) + w(b0) + t(b0), 's0w_b0t=' + w(s0) + t(b0), 's0t_b0w=' + t(s0) + w(b0),
         's1t_b0t=' + t(s1) + t(b0), 's0t_b0t_b1t=' + t(s0) + t(b0) + t(b1), 's1t_s0t_b0t=' + t(s1) + t(s0) + t(b0), 's2t_s1t_s0t=' + t(s2) + t(s1) + t(s0), 's0t_b0t_b1t_b2t=' + t(s0) + t(b0) + t(b1) + t(b2),
         's0t_lmt=' + t(s0) + tl(s0), 's0t_rmt=' + t(s0) + tr(s0), 's1t_lmt=' + t(s1) + tl(s1), 's1t_rmt=' + t(s1) + tr(s1), 's0t_lml=' + t(s0) + ll(s0), 's0t_rml=' + t(s0) + rl(s0), 's1t_rml=' + t(s1) + rl(s1), 's1t_lml=' + t(s1) + ll(s1),
         'b0t_lmt=' + t(b0) + (tl(b0) if b0 in lm else '<N>'), 's0t_s1t_d=' + t(s0) + t(s1) + str(d), 's0w_d=' + w(s0) + str(d), 's1t_s0t_rmt=' + t(s1) + t(s0) + tr(s1)]
    return f
def valid(stack, bufi, n):
    v = []
    if bufi <= n: v.append(0)
    if len(stack) >= 3: v.extend(range(1, 1 + len(labels)))
    if len(stack) >= 2 and (stack[-2] != 0 or bufi > n): v.extend(range(1 + len(labels), NA))
    return v
def oracle_states(S):
    n = len(S); H = [0] + [t[2] for t in S]; D = [''] + [t[3] for t in S]; W = [t[0] for t in S]; T = [t[1] for t in S]
    need = [0] * (n + 1)
    for i in range(1, n + 1): need[H[i]] += 1
    stack, bufi = [0], 1; lm = {}; rm = {}; lml = {}; rml = {}; ex = []
    while not (len(stack) == 1 and bufi > n):
        fe = feats(stack, bufi, n, W, T, lm, rm, lml, rml); s0 = stack[-1]; s1 = stack[-2] if len(stack) > 1 else None
        if s1 is not None and s1 != 0 and H[s1] == s0 and need[s1] == 0: a = 1 + L[D[s1]]
        elif s1 is not None and H[s0] == s1 and need[s0] == 0 and (s1 != 0 or bufi > n): a = 1 + len(labels) + L[D[s0]]
        else: a = 0
        ex.append((fe, a, valid(stack, bufi, n)))
        if a == 0: stack.append(bufi); bufi += 1
        elif a <= len(labels):
            dep = stack.pop(-2); need[H[dep]] -= 1; lm[s0] = dep if s0 not in lm else min(lm[s0], dep); lml[s0] = D[dep]
        else:
            dep = stack.pop(); need[H[dep]] -= 1; rm[s1] = dep; rml[s1] = D[dep]
        if len(ex) > 4 * n + 4: break
    return ex
fid = {}; Wt = []; Us = []
def vid(f, grow):
    i = fid.get(f)
    if i is None and grow: i = fid[f] = len(Wt); Wt.append(np.zeros(NA, np.float32)); Us.append(np.zeros(NA, np.float32))
    return i
print('building oracle examples'); ex_all = []
for s in train: ex_all.extend(oracle_states(s))
print('examples', len(ex_all))
data = [([vid(f, True) for f in fe], a, v) for fe, a, v in ex_all]; del ex_all
c = 1; random.seed(1)
for ep in range(EP):
    random.shuffle(data); err = 0
    for ids, a, v in data:
        sc = np.zeros(NA, np.float32)
        for i in ids: sc += Wt[i]
        p = v[int(np.argmax(sc[v]))]
        if p != a:
            err += 1
            for i in ids: Wt[i][a] += 1; Wt[i][p] -= 1; Us[i][a] += c; Us[i][p] -= c
        c += 1
    print('epoch', ep, 'train-state errors', err, '/', len(data), flush=True)
# averaged weights
feats_out = {}
for f, i in fid.items():
    avg = Wt[i] - Us[i] / c; nz = np.nonzero(np.abs(avg) >= 0.02)[0]
    if len(nz): feats_out[f] = [[int(k), round(float(avg[k]), 2)] for k in nz]
print('features kept', len(feats_out), 'of', len(fid))
json.dump({'acts': ACTS, 'labels': labels, 'w': feats_out, 'meta': {'train': 'UD English-EWT train (projective only)', 'licence': 'CC BY-SA 4.0', 'epochs': EP, 'nonproj_skipped': len(train_all) - len(train)}}, open(out, 'w'), separators=(',', ':'))
