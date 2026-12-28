// Node-only persistence adapter for the fact graph (atomic write via tmp+rename). Not bundled into the mobile runtime.
const fs = require('fs');
class FileStore { constructor(path) { this.path = path; } load() { try { return fs.readFileSync(this.path, 'utf8'); } catch (e) { return null; } } save(x) { const tmp = this.path + '.tmp'; fs.writeFileSync(tmp, x); fs.renameSync(tmp, this.path); } }
module.exports = { FileStore };
