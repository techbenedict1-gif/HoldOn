'use strict';
// Single licence-aware access point to data/store/holdon_data.sqlite.
// Purposes: 'train' | 'eval'.  Rules (enforced here, not by convention):
//   train: only licence_class 'open'. NC-restricted and unknown-licence data NEVER train anything.
//   eval : 'open' always; 'unknown_licence' (local-only, provisional) needs opts.allowUnknown. 'nc_restricted' is NEVER allowed (owner decision 2026-12-26).
// Rows with leakage_flag=1 are excluded unless opts.includeLeaky.
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const DEFAULT_DB = path.join(__dirname, '..', '..', 'data', 'store', 'holdon_data.sqlite');
function allowedClasses(purpose, opts = {}) {
  if (purpose !== 'train' && purpose !== 'eval') throw new Error('purpose must be train or eval');
  const c = ['open'];
  if (purpose === 'eval') {
    if (opts.allowUnknown) c.push('unknown_licence');
    if (opts.allowNC) throw new Error('nc_restricted data is locked out of evaluation and training (owner decision 2026-12-26: HoldOn may be offered commercially)');
  } else if (opts.allowNC || opts.allowUnknown) throw new Error('train purpose may only use licence_class=open');
  return c;
}
function open(dbPath) { return new DatabaseSync(dbPath || DEFAULT_DB, { readOnly: true }); }
function select(purpose, { sources, riskLabels, minChars, maxChars, limit, splitGroup, includeLeaky, db: dbPath, ...opts } = {}) {
  const cls = allowedClasses(purpose, opts); const db = open(dbPath);
  const w = [`licence_class IN (${cls.map(() => '?').join(',')})`]; const p = [...cls];
  if (!includeLeaky) w.push('leakage_flag=0');
  if (sources) { w.push(`source IN (${sources.map(() => '?').join(',')})`); p.push(...sources); }
  if (riskLabels) { w.push(`risk_label IN (${riskLabels.map(() => '?').join(',')})`); p.push(...riskLabels); }
  if (minChars) { w.push('length(content)>=?'); p.push(minChars); }
  if (maxChars) { w.push('length(content)<=?'); p.push(maxChars); }
  const rows = db.prepare(`SELECT id,content,language,source,source_label,source_split,risk_label,record_type,licence_class FROM records WHERE ${w.join(' AND ')} ORDER BY id ${limit ? 'LIMIT ' + (+limit | 0) : ''}`).all(...p);
  db.close(); return rows;
}
module.exports = { select, allowedClasses, DEFAULT_DB };
