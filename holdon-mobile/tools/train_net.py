"""Trains the HoldOn neural text layer with numpy only (no GPU, no downloads).
   python tools/train_net.py DEV.jsonl      (run tools/make_dataset.js first) -> overlay/src/lib/net.json
DEV is used to pick the best epoch and calibrate the probability; keep a separate sealed set for the final number."""
import base64, json, pathlib, subprocess, sys
import numpy as np
from scipy import sparse

ROOT = pathlib.Path(__file__).resolve().parent.parent
import os
B = pathlib.Path(os.environ["HOLDON_BUILD"]).resolve() if os.environ.get("HOLDON_BUILD") else ROOT / "data/build"
NET_OUT = pathlib.Path(os.environ["HOLDON_NET_OUT"]).resolve() if os.environ.get("HOLDON_NET_OUT") else ROOT / "overlay/src/lib/net.json"
DIM, H = 1 << 15, 16
rng = np.random.default_rng(7)

def matrix(idx, ptr):
    n = np.diff(ptr)
    data = np.repeat(1 / np.sqrt(np.maximum(n, 1)), n).astype(np.float32)
    return sparse.csr_matrix((data, idx, ptr), shape=(len(n), DIM))

X = matrix(np.fromfile(B / "idx.bin", np.int32), np.fromfile(B / "ptr.bin", np.int32))
y = np.fromfile(B / "y.bin", np.int8).astype(np.float32)
w = np.fromfile(B / "w.bin", np.float32)
w /= w.mean()

# Dev features come from the same JavaScript featurize() the app uses.
js = ("const fs=require('fs'),{featurize}=require(process.argv[1]+'/net.js'),{normalizeText}=require(process.argv[1]+'/normalize.js');"
      "console.log(JSON.stringify(fs.readFileSync(process.argv[2],'utf8').trim().split('\\n').map(JSON.parse)"
      ".map(r=>[r.y==='scam'?1:0,featurize(normalizeText(r.x))])))")
dev = json.loads(subprocess.check_output(["node", "-e", js, str(ROOT / "overlay/src/lib"), str(pathlib.Path(sys.argv[1]).resolve())]))
dy = np.array([d[0] for d in dev], np.float32)
dX = matrix(np.concatenate([d[1] for d in dev]).astype(np.int32), np.cumsum([0] + [len(d[1]) for d in dev]))

P = {"W": rng.normal(0, 0.05, (DIM, H)).astype(np.float32), "b1": np.zeros(H, np.float32),
     "w2": rng.normal(0, 0.3, H).astype(np.float32), "b": np.zeros(1, np.float32)}
M = {k: np.zeros_like(v) for k, v in P.items()}
V = {k: np.zeros_like(v) for k, v in P.items()}

def forward(x):
    a = x @ P["W"] + P["b1"]
    h = np.maximum(a, 0)
    return a, h, h @ P["w2"] + P["b"]

def logloss(z, t):
    return float(np.mean(np.logaddexp(0, z) - t * z))

best, step, LR, BATCH = None, 0, 0.01, 512
for epoch in range(12):
    order = rng.permutation(len(y))
    for s in range(0, len(y), BATCH):
        j = order[s:s + BATCH]
        x = X[j]
        a, h, z = forward(x)
        g = (1 / (1 + np.exp(-np.clip(z, -30, 30))) - y[j]) * w[j] / len(j)
        gh = np.outer(g, P["w2"]) * (a > 0)
        G = {"W": np.asarray(x.T @ gh, np.float32), "b1": gh.sum(0), "w2": h.T @ g, "b": np.array([g.sum()])}
        step += 1
        for k in P:
            M[k] = 0.9 * M[k] + 0.1 * G[k]
            V[k] = 0.999 * V[k] + 0.001 * G[k] ** 2
            P[k] -= (LR * (M[k] / (1 - 0.9 ** step)) / (np.sqrt(V[k] / (1 - 0.999 ** step)) + 1e-8)).astype(np.float32)
        P["W"] *= 1 - LR * 0.02
    z = forward(dX)[2]
    T = min(np.arange(0.5, 6.01, 0.1), key=lambda t: logloss(z / t, dy))
    loss = logloss(z / T, dy)
    pos, neg = z[dy == 1], z[dy == 0]
    auc = float(np.mean(pos[:, None] > neg[None, :]))
    print(f"epoch {epoch + 1:2d}  dev loss {loss:.4f}  dev AUC {auc:.4f}", flush=True)
    if best is None or loss < best[0]:
        best = (loss, {k: v.copy() for k, v in P.items()}, float(T), auc)

_, P, T, auc = best
scale = float(np.abs(P["W"]).max()) / 127
q = np.round(P["W"] / scale).astype(np.int8)
r = lambda v: [round(float(x), 5) for x in v]
NET_OUT.write_text(json.dumps({
    "v": 4, "hidden": H, "scaleW": scale, "b1": r(P["b1"]), "w2": r(P["w2"]), "bias": float(P["b"][0]),
    "temperature": round(T, 2), "rows": int(len(y)), "w": base64.b64encode(q.tobytes()).decode()}))
print("saved", NET_OUT.name, "best dev AUC", round(auc, 4), "temperature", round(T, 2))
