/* Arc-standard transition dependency parser (TRAINED: averaged perceptron on UD English-EWT train, CC BY-SA 4.0; projective trees only).
   parse(words, upos) -> [{i, form, upos, head (1-based, 0 = root), deprel}]. Pure JS, no fs. Feature templates mirror tools/dep/train_dep.py exactly. */
let M = null;
function model() { if (!M) { M = require('./data').get('dep'); M.A = M.acts.map(a => a); } return M; }
function parseWith(m, words, upos) {
  const n = words.length, W = words.map(x => x.toLowerCase()), T = upos, NA = m.acts.length, NL = m.labels.length;
  const head = new Array(n + 1).fill(0), lab = new Array(n + 1).fill(''), lm = {}, rm = {}, lml = {}, rml = {};
  const stack = [0]; let bufi = 1, guard = 0;
  const g = (a, i) => i == null ? '<N>' : i === 0 ? 'ROOT' : a[i - 1];
  while (!(stack.length === 1 && bufi > n) && guard++ < 4 * n + 8) {
    const s0 = stack[stack.length - 1], s1 = stack.length > 1 ? stack[stack.length - 2] : null, s2 = stack.length > 2 ? stack[stack.length - 3] : null;
    const b = k => bufi + k <= n ? bufi + k : null, b0 = b(0), b1 = b(1), b2 = b(2), b3 = b(3);
    const w = i => g(W, i), t = i => g(T, i);
    const tl = i => (i != null && i in lm) ? t(lm[i]) : '<N>', tr = i => (i != null && i in rm) ? t(rm[i]) : '<N>';
    const ll = i => (i != null && lml[i]) || '<N>', rl = i => (i != null && rml[i]) || '<N>';
    const d = s1 != null ? Math.min(Math.abs(s0 - s1), 6) : -1;
    const f = ['b', 's0w=' + w(s0), 's0t=' + t(s0), 's0wt=' + w(s0) + t(s0), 's1w=' + w(s1), 's1t=' + t(s1), 's1wt=' + w(s1) + t(s1), 's2t=' + t(s2),
      'b0w=' + w(b0), 'b0t=' + t(b0), 'b0wt=' + w(b0) + t(b0), 'b1w=' + w(b1), 'b1t=' + t(b1), 'b2t=' + t(b2), 'b3t=' + t(b3), 'b1wt=' + w(b1) + t(b1),
      's0t_s1t=' + t(s0) + t(s1), 's0w_s1w=' + w(s0) + w(s1), 's0wt_s1t=' + w(s0) + t(s0) + t(s1), 's0t_s1wt=' + t(s0) + w(s1) + t(s1), 's0w_s1t=' + w(s0) + t(s1), 's0t_s1w=' + t(s0) + w(s1),
      's0t_b0t=' + t(s0) + t(b0), 's0w_b0w=' + w(s0) + w(b0), 's0wt_b0t=' + w(s0) + t(s0) + t(b0), 's0t_b0wt=' + t(s0) + w(b0) + t(b0), 's0w_b0t=' + w(s0) + t(b0), 's0t_b0w=' + t(s0) + w(b0),
      's1t_b0t=' + t(s1) + t(b0), 's0t_b0t_b1t=' + t(s0) + t(b0) + t(b1), 's1t_s0t_b0t=' + t(s1) + t(s0) + t(b0), 's2t_s1t_s0t=' + t(s2) + t(s1) + t(s0), 's0t_b0t_b1t_b2t=' + t(s0) + t(b0) + t(b1) + t(b2),
      's0t_lmt=' + t(s0) + tl(s0), 's0t_rmt=' + t(s0) + tr(s0), 's1t_lmt=' + t(s1) + tl(s1), 's1t_rmt=' + t(s1) + tr(s1), 's0t_lml=' + t(s0) + ll(s0), 's0t_rml=' + t(s0) + rl(s0), 's1t_rml=' + t(s1) + rl(s1), 's1t_lml=' + t(s1) + ll(s1),
      'b0t_lmt=' + t(b0) + ((b0 != null && b0 in lm) ? tl(b0) : '<N>'), 's0t_s1t_d=' + t(s0) + t(s1) + d, 's0w_d=' + w(s0) + d, 's1t_s0t_rmt=' + t(s1) + t(s0) + tr(s1)];
    const sc = new Float32Array(NA);
    for (const k of f) { const e = m.w[k]; if (e) for (let j = 0; j < e.length; j++) sc[e[j][0]] += e[j][1]; }
    let best = -1, bs = -1e30;
    const consider = a => { if (sc[a] > bs) { bs = sc[a]; best = a; } };
    if (bufi <= n) consider(0);
    if (stack.length >= 3) for (let a = 1; a <= NL; a++) consider(a);
    if (stack.length >= 2 && (stack[stack.length - 2] !== 0 || bufi > n)) for (let a = 1 + NL; a < NA; a++) consider(a);
    if (best < 0) { if (bufi <= n) best = 0; else break; }
    if (best === 0) { stack.push(bufi); bufi++; }
    else if (best <= NL) { const dep = stack.splice(stack.length - 2, 1)[0]; head[dep] = s0; lab[dep] = m.labels[best - 1]; lm[s0] = (s0 in lm) ? Math.min(lm[s0], dep) : dep; lml[s0] = lab[dep]; }
    else { const dep = stack.pop(); head[dep] = s1; lab[dep] = m.labels[best - 1 - NL]; rm[s1] = dep; rml[s1] = lab[dep]; }
  }
  const out = []; for (let i = 1; i <= n; i++) out.push({ i, form: words[i - 1], upos: upos[i - 1], head: head[i], deprel: lab[i] || 'dep' }); return out;
}
function parse(words, upos) { return parseWith(model(), words, upos); }
module.exports = { parse, parseWith };
