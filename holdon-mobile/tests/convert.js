const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '../overlay/src'), OUT = path.join(__dirname, '.build/src');
function conv(code) {
  const exp = [];
  code = code.replace(/^import\s+\*\s+as\s+(\w+)\s+from\s+'([^']+)';?/gm, (_, a, m) => `const ${a} = require('${m}');`);
  code = code.replace(/^import\s+(\w+)\s*,\s*\{([^}]*)\}\s+from\s+'([^']+)';?/gm, (_, d, n, m) => `const ${d} = (require('${m}').default || require('${m}')); const {${n.replace(/\bas\b/g, ':')}} = require('${m}');`);
  code = code.replace(/^import\s+\{([^}]*)\}\s+from\s+'([^']+)';?/gm, (_, n, m) => `const {${n.replace(/\bas\b/g, ':')}} = require('${m}');`);
  code = code.replace(/^import\s+(\w+)\s+from\s+'([^']+)';?/gm, (_, d, m) => `const ${d} = (require('${m}').default || require('${m}'));`);
  code = code.replace(/^export default function (\w+)/gm, (_, n) => { exp.push(['default', n]); return `function ${n}`; });
  code = code.replace(/^export (?:async )?function (\w+)/gm, (m, n) => { exp.push([n, n]); return m.replace('export ', ''); });
  code = code.replace(/^export const (\w+)/gm, (m, n) => { exp.push([n, n]); return m.replace('export ', ''); });
  return code + '\n' + exp.map(([k, v]) => `module.exports.${k} = ${v};`).join('\n') + '\nmodule.exports.__esModule = true;\n';
}
function walk(d, o) {
  fs.mkdirSync(o, { recursive: true });
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f), q = path.join(o, f);
    if (fs.statSync(p).isDirectory()) walk(p, q);
    else if (f.endsWith('.js')) { const c = fs.readFileSync(p, 'utf8'); fs.writeFileSync(q, /^(import|export) /m.test(c) ? conv(c) : c); }
    else fs.copyFileSync(p, q);
  }
}
fs.rmSync(OUT, { recursive: true, force: true }); walk(SRC, OUT); console.log('converted');
