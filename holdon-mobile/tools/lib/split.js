// Deterministic hash-group split shared by ALL evaluation/training tooling. Exact (BigInt) md5 mod 100, identical to Python: int(md5(' '.join(x.lower().split()[:4])).hexdigest(), 16) % 100.
// The old JS copies used parseInt(hex,16) (a double): it silently dropped low bits, only ever returned even groups and DISAGREED with the Python trainers (see docs/SPLIT_BUG.md).
const crypto = require('crypto');
const key = x => String(x).toLowerCase().split(/\s+/).filter(Boolean).slice(0, 4).join(' ');
const grp = x => Number(BigInt('0x' + crypto.createHash('md5').update(key(x)).digest('hex')) % 100n);
module.exports = { grp, key };
