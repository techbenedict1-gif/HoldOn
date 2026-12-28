#!/usr/bin/env python3
"""Trains HoldOn word vectors: PPMI + truncated SVD (Levy & Goldberg 2014 style).
Corpus: Open English WordNet definitions + examples (CC BY 4.0) and the HoldOn training messages (data/train/*.jsonl ONLY; dev/sealed are never read).
Output: overlay/src/lib/lang/data/vectors.json (int8-quantised, L2-normalised). These are small distributional vectors trained here, NOT a pretrained model."""
import sqlite3, json, re, glob, base64, math, sys, collections, time
import numpy as np, scipy.sparse as sp
from scipy.sparse.linalg import svds
DIM = int(sys.argv[1]) if len(sys.argv) > 1 else 48; VOC = int(sys.argv[2]) if len(sys.argv) > 2 else 20000; WIN = 4
t0 = time.time(); tok = re.compile(r"[a-z]+(?:'[a-z]+)?|\d+")
docs = []
c = sqlite3.connect('data/lang/lexicon/holdon_lexicon.sqlite')
for (d,) in c.execute("select definition from synset"): docs.append(tok.findall(d.lower()))
for (d,) in c.execute("select text from example"): docs.append(tok.findall(d.lower()))
nwn = len(docs)
for f in sorted(glob.glob('data/train/*.jsonl')):
    for ln in open(f, encoding='utf8'):
        try: r = json.loads(ln)
        except Exception: continue
        x = r.get('x') or ''
        if x: docs.append(tok.findall(x.lower()))
print('docs', len(docs), '(wordnet', nwn, ')')
cnt = collections.Counter(w for d in docs for w in d)
need = set()
for k, v in json.load(open('overlay/src/lib/lang/data/concepts.json'))['concepts'].items():
    for l in v['lem']: need.update(l.split('#')[0].split())
    for p in v['phrases']: need.update(p.split())
vocab = [w for w, n in cnt.most_common() if n >= 3][:VOC]
vs = set(vocab)
for w in need:
    if w in cnt and w not in vs and len(vocab) < VOC + 3000: vocab.append(w); vs.add(w)
idx = {w: i for i, w in enumerate(vocab)}; V = len(vocab); print('vocab', V)
rows, cols, vals = [], [], []
for d in docs:
    ids = [idx[w] for w in d if w in idx]
    for i, a in enumerate(ids):
        for j in range(max(0, i - WIN), min(len(ids), i + WIN + 1)):
            if j != i: rows.append(a); cols.append(ids[j]); vals.append(1.0 / abs(i - j))
M = sp.coo_matrix((vals, (rows, cols)), shape=(V, V)).tocsr(); M.sum_duplicates(); del rows, cols, vals
tot = M.sum(); rs = np.asarray(M.sum(1)).ravel(); cs = np.asarray(M.sum(0)).ravel() ** 0.75; cs = cs / cs.sum() * tot
M = M.tocoo(); pmi = np.log((M.data * tot) / (rs[M.row] * cs[M.col] / tot * tot + 1e-12) + 1e-12)
# standard PPMI with context smoothing: log( p(w,c) / (p(w) p_a(c)) )
pw = rs / tot; pc = cs / cs.sum(); pmi = np.log((M.data / tot) / (pw[M.row] * pc[M.col]))
keep = pmi > 0; P = sp.coo_matrix((pmi[keep], (M.row[keep], M.col[keep])), shape=(V, V)).tocsr()
U, S, Vt = svds(P, k=DIM, random_state=1); order = np.argsort(-S); U = U[:, order]; S = S[order]
E = U * np.sqrt(S); E /= (np.linalg.norm(E, axis=1, keepdims=True) + 1e-9)
# centre then renormalise (removes the common direction)
E -= E.mean(0); E /= (np.linalg.norm(E, axis=1, keepdims=True) + 1e-9)
# --- retrofit to WordNet (synonym + hypernym neighbours), Faruqui et al. 2015 ---
mem = collections.defaultdict(set)
for sid, lem in c.execute("select s.synset_id, e.lemma_lc from sense s join entry e on e.id=s.entry_id where e.multiword=0"):
    if lem in idx: mem[sid].add(idx[lem])
nb = collections.defaultdict(set)
for ms in mem.values():
    if 1 < len(ms) <= 12:
        for a in ms:
            nb[a] |= (ms - {a})
for src, dst in c.execute("select src,dst from synset_rel where rel in ('hypernym','instance_hypernym')"):
    if src in mem and dst in mem and len(mem[src]) <= 6 and len(mem[dst]) <= 6:
        for a in mem[src]:
            nb[a] |= mem[dst]
E0 = E.copy(); alpha = 1.0
for it in range(8):
    En2 = E.copy()
    for a, ns in nb.items():
        ns = list(ns); w = 1.0 / len(ns)
        En2[a] = (alpha * E0[a] + 1.0 * E[ns].sum(0) * w * min(len(ns), 4)) / (alpha + 1.0 * min(len(ns), 4))
    E = En2 / (np.linalg.norm(En2, axis=1, keepdims=True) + 1e-9)
print('retrofitted words', len(nb))
q = np.clip(np.round(E * 127), -127, 127).astype(np.int8)
# --- SIF statistics (Arora et al. 2017): word weights a/(a+p(w)) and the first principal component of sentence vectors ---
tot_tokens = float(sum(cnt[w] for w in vocab)); pw = np.array([cnt[w] / tot_tokens for w in vocab]); a = 1e-3; sw = a / (a + pw)
Eq = (np.clip(np.round(E * 127), -127, 127) / 127).astype(np.float32); rng = np.random.RandomState(0); pick = rng.choice(len(docs), size=min(40000, len(docs)), replace=False); rowsv = []
for di in pick:
    ids = [idx[w] for w in docs[di] if w in idx]
    if len(ids) >= 2: rowsv.append((Eq[ids] * sw[ids][:, None]).sum(0) / len(ids))
Dm = np.array(rowsv); u1 = np.linalg.svd(Dm - 0, full_matrices=False)[2][0]; u1 = u1 / np.linalg.norm(u1)
cnt_q = [int(cnt[w]) for w in vocab]
json.dump({'v': 2, 'pc': [round(float(x), 5) for x in u1], 'cnt': cnt_q, 'total': int(tot_tokens), 'dim': DIM, 'n': V, 'words': vocab, 'data': base64.b64encode(q.tobytes()).decode(),
  'meta': {'method': 'PPMI(window=%d, ctx-smoothing 0.75) + truncated SVD, trained by HoldOn on OEWN glosses/examples + data/train/*.jsonl; NOT pretrained' % WIN,
           'docs': len(docs), 'tokens': int(sum(len(d) for d in docs)), 'source_licence': 'OEWN CC BY 4.0', 'trained_at_seconds': round(time.time() - t0, 1)}},
  open('overlay/src/lib/lang/data/vectors.json', 'w'), separators=(',', ':'))
# sanity probe
En = q.astype(np.float32) / 127
def nn(w, k=6):
    if w not in idx: return []
    s = En @ En[idx[w]]; return [vocab[i] for i in np.argsort(-s)[1:k + 1]]
for w in ['money', 'password', 'bank', 'verify', 'hungry', 'arrest', 'prize']: print(w, '->', nn(w))
print('time', round(time.time() - t0, 1))
