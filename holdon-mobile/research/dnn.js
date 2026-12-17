/* Deep neural network for message understanding, pure JavaScript (runs on a phone, in a browser, on a server).
   hashed n-gram features -> embedding layer (D) -> ReLU -> dense (H) -> ReLU -> dense (H2) -> ReLU -> softmax.
   Weights ship as int8 with a scale per row (about a quarter of the size of float32). */
const { features, DIM } = require(require('fs').existsSync(__dirname + '/ml.js') ? './ml' : '../overlay/src/lib/ml');
function init(C, { D = 48, H = 96, H2 = 64 } = {}, seed = 1) {
  let s = seed >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const arr = (n, sd) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = gauss() * sd; return a; };
  return { D, H, H2, C, E: arr(DIM * D, 0.5), b1: new Float32Array(D), W2: arr(D * H, Math.sqrt(2 / D)), b2: new Float32Array(H), W3: arr(H * H2, Math.sqrt(2 / H)), b3: new Float32Array(H2), W4: arr(H2 * C, Math.sqrt(1 / H2)), b4: new Float32Array(C) };
}
function forward(m, f, keep) {
  const { D, H, H2, C } = m; const z1 = new Float32Array(D); for (const [i, v] of f) { const o = i * D; for (let k = 0; k < D; k++) z1[k] += m.E[o + k] * v; }
  const a1 = new Float32Array(D); for (let k = 0; k < D; k++) { z1[k] += m.b1[k]; a1[k] = z1[k] > 0 ? z1[k] : 0; }
  const a2 = new Float32Array(H); for (let j = 0; j < H; j++) { let s = m.b2[j]; for (let k = 0; k < D; k++) s += a1[k] * m.W2[k * H + j]; a2[j] = s > 0 ? s : 0; }
  const a3 = new Float32Array(H2); for (let j = 0; j < H2; j++) { let s = m.b3[j]; for (let k = 0; k < H; k++) s += a2[k] * m.W3[k * H2 + j]; a3[j] = s > 0 ? s : 0; }
  const z = new Float64Array(C); let mx = -1e9; for (let c = 0; c < C; c++) { let s = m.b4[c]; for (let k = 0; k < H2; k++) s += a3[k] * m.W4[k * C + c]; z[c] = s; if (s > mx) mx = s; }
  let sum = 0; for (let c = 0; c < C; c++) { z[c] = Math.exp(z[c] - mx); sum += z[c]; } const p = new Float64Array(C); for (let c = 0; c < C; c++) p[c] = z[c] / sum;
  return keep ? { p, a1, a2, a3, z1 } : p;
}
function predict(m, text, classes) {
  const p = forward(m, [...features(text)]); const li = classes.indexOf('legit'); let best = -1, bi = 0; for (let c = 0; c < p.length; c++) if (c !== li && p[c] > best) { best = p[c]; bi = c; }
  return { scam: 1 - p[li], top: classes[bi], topP: best, p };
}
const b64 = u8 => (typeof Buffer !== 'undefined' ? Buffer.from(u8).toString('base64') : btoa(String.fromCharCode(...u8)));
const unb64 = s => (typeof Buffer !== 'undefined' ? new Uint8Array(Buffer.from(s, 'base64')) : Uint8Array.from(atob(s), c => c.charCodeAt(0)));
function quant(a, rows, cols) { const q = new Int8Array(a.length), sc = new Float32Array(rows); for (let r = 0; r < rows; r++) { let mx = 1e-9; for (let c = 0; c < cols; c++) mx = Math.max(mx, Math.abs(a[r * cols + c])); sc[r] = mx / 127; for (let c = 0; c < cols; c++) q[r * cols + c] = Math.round(a[r * cols + c] / sc[r]); } return { q: b64(new Uint8Array(q.buffer)), s: [...sc].map(x => +x.toPrecision(5)) }; }
function dequant(o, rows, cols) { const u = unb64(o.q), q = new Int8Array(u.buffer, u.byteOffset, u.length), a = new Float32Array(rows * cols); for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) a[r * cols + c] = q[r * cols + c] * o.s[r]; return a; }
function exportModel(m, classes, meta = {}) { return { v: 1, ...meta, classes, D: m.D, H: m.H, H2: m.H2, C: m.C, E: quant(m.E, DIM, m.D), W2: quant(m.W2, m.D, m.H), W3: quant(m.W3, m.H, m.H2), W4: quant(m.W4, m.H2, m.C), b1: [...m.b1], b2: [...m.b2], b3: [...m.b3], b4: [...m.b4] }; }
function loadModel(j) { return { D: j.D, H: j.H, H2: j.H2, C: j.C, classes: j.classes, E: dequant(j.E, DIM, j.D), W2: dequant(j.W2, j.D, j.H), W3: dequant(j.W3, j.H, j.H2), W4: dequant(j.W4, j.H2, j.C), b1: Float32Array.from(j.b1), b2: Float32Array.from(j.b2), b3: Float32Array.from(j.b3), b4: Float32Array.from(j.b4) }; }
module.exports = { init, forward, predict, exportModel, loadModel };
