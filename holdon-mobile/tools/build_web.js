/* Packs the whole engine and both models into one offline page: node tools/build_web.js -> ../holdon-web/index.html */
const fs = require('fs'), path = require('path'), lib = path.join(__dirname, '../overlay/src/lib');
const mods = ['engine', 'normalize', 'tactics', 'ml', 'net', 'detect', 'aether'];
let js = 'const MODS={},C={};function req(n){n=n.replace("./","");if(C[n])return C[n].exports;const m=C[n]={exports:{}};MODS[n](m,m.exports,req);return m.exports}\n';
for (const n of mods) js += `MODS[${JSON.stringify(n)}]=function(module,exports,require){\n${fs.readFileSync(path.join(lib, n + '.js'), 'utf8')}\n};\n`;
for (const n of ['model.json', 'net.json']) js += `MODS[${JSON.stringify(n)}]=function(module){module.exports=${fs.readFileSync(path.join(lib, n), 'utf8')}};\n`;
const html = fs.readFileSync(path.join(__dirname, 'web_template.html'), 'utf8').replace('/*BUNDLE*/', () => js.replace(/<\/script/gi, '<\\/script'));
fs.writeFileSync(path.join(__dirname, '../../holdon-web/index.html'), html); console.log('holdon-web/index.html', (html.length / 1e6).toFixed(2), 'MB');
