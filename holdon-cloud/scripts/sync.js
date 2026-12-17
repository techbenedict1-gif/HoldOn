/* Copies the detection engine and trained model from the mobile project so app, extension and server always agree. */
const fs = require('fs'), path = require('path');
const from = path.join(__dirname, '../../holdon-mobile/overlay/src/lib'), to = path.join(__dirname, '../lib/engine');
fs.mkdirSync(to, { recursive: true });
for (const f of ['engine.js', 'ml.js', 'detect.js', 'tactics.js', 'normalize.js', 'stack.js', 'stacker.json', 'model.json']) fs.copyFileSync(path.join(from, f), path.join(to, f));
console.log('engine synced');
