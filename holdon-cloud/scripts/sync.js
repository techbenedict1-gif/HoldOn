/* Copies the detection engine and trained model from the mobile project so app, extension and server always agree. */
const fs = require('fs'), path = require('path');
const from = path.join(__dirname, '../../holdon-mobile/overlay/src/lib'), to = path.join(__dirname, '../lib/engine');
fs.mkdirSync(to, { recursive: true });
for (const f of ['engine.js', 'ml.js', 'detect.js', 'tactics.js', 'normalize.js', 'net.js', 'net.json', 'model.json', 'aether.js']) fs.copyFileSync(path.join(from, f), path.join(to, f));
console.log('engine synced');
/* Language engine (grammar, semantics, entities, discourse). Sources only; the 122 MB SQLite lexicon is NOT copied: set HOLDON_LEXICON_DB to use it on the server. */
const lf = path.join(from, 'lang'), lt = path.join(__dirname, '../lib/lang');
if (fs.existsSync(lf)) { const cp = (a, b) => { fs.mkdirSync(b, { recursive: true }); for (const e of fs.readdirSync(a, { withFileTypes: true })) e.isDirectory() ? cp(path.join(a, e.name), path.join(b, e.name)) : fs.copyFileSync(path.join(a, e.name), path.join(b, e.name)); }; cp(lf, lt); console.log('language engine synced'); }

/* Unified orchestrator + learned context model (mobile-safe sources). The orchestrator is rewritten to find the server's engine copy. */
const ct = path.join(from, 'context'), cto = path.join(__dirname, '../lib/context'); fs.mkdirSync(cto, { recursive: true });
for (const f of fs.readdirSync(ct)) fs.copyFileSync(path.join(ct, f), path.join(cto, f));
fs.writeFileSync(path.join(__dirname, '../lib/orchestrator.js'), fs.readFileSync(path.join(from, 'orchestrator.js'), 'utf8').replace("require('./detect')", "require('./engine/detect')").replace("require('./net')", "require('./engine/net')"));
fs.copyFileSync(path.join(from, 'net_formal.json'), path.join(__dirname, '../lib/net_formal.json'));
console.log('orchestrator synced');

/* Reasoning layer + fraud knowledge base. */
const kb = path.join(from, 'kb'), kbo = path.join(__dirname, '../lib/kb'); fs.mkdirSync(kbo, { recursive: true }); for (const f of fs.readdirSync(kb)) fs.copyFileSync(path.join(kb, f), path.join(kbo, f));
fs.copyFileSync(path.join(from, 'reasoning.js'), path.join(__dirname, '../lib/reasoning.js')); fs.copyFileSync(path.join(from, 'utfi.js'), path.join(__dirname, '../lib/utfi.js')); console.log('reasoning synced');
