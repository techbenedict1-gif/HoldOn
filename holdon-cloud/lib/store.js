/* Tiny durable store: one JSON snapshot plus an append-only ledger. Swap this class for Postgres or Firestore when you scale. */
const fs = require('fs'), path = require('path');
const EMPTY = () => ({ tenants: {}, keys: {}, reporters: {}, clusters: {}, indicators: {}, feed: { version: 1, items: {}, removed: [] }, usage: {}, cache: {}, spend: {}, review: [], disputes: [], feedback: {} });
class Store {
  constructor(dir) {
    this.dir = dir; this.file = dir ? path.join(dir, 'db.json') : null; this.ledger = dir ? path.join(dir, 'ledger.jsonl') : null;
    if (dir) fs.mkdirSync(dir, { recursive: true });
    this.db = EMPTY(); this.dirty = false;
    if (dir && fs.existsSync(this.file)) { try { this.db = Object.assign(EMPTY(), JSON.parse(fs.readFileSync(this.file, 'utf8'))); } catch (e) { /* start fresh if corrupt */ } }
    if (dir) { this.timer = setInterval(() => this.save(), 5000); this.timer.unref(); }
  }
  touch() { this.dirty = true; }
  save() { if (!this.dir || !this.dirty) return; const t = this.file + '.tmp'; fs.writeFileSync(t, JSON.stringify(this.db)); fs.renameSync(t, this.file); this.dirty = false; }
  log(entry) { if (this.dir) fs.appendFile(this.ledger, JSON.stringify(entry) + '\n', () => {}); }
  close() { clearInterval(this.timer); this.save(); }
}
module.exports = { Store };
