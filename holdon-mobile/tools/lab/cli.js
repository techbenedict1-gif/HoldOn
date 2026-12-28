'use strict';
/* node tools/lab/cli.js compare <prev.json> <new.json> | register <id> <report.json> [notes] | gate <id> [--against <id>] | approve <id> <approver> | promote <id> | rollback <id> [reason] | status */
const fs = require('fs'), reg = require('./registry'), { cmp } = require('./compare'); const [c, a, b, d, e] = process.argv.slice(2); const J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
if (c === 'compare') { const r = cmp(J(a), J(b)); console.log(JSON.stringify({ ...r, improvements: r.improvements.filter(x => x.scope === 'overall'), regressions: r.regressions.filter(x => x.scope === 'overall'), slice_changes: { improvements: r.improvements.length, regressions: r.regressions.length } }, null, 1)); }
else if (c === 'register') { const rep = J(b); console.log(reg.register({ id: a, version: rep.model.version, reportPath: require('path').resolve(b), notes: d }).status); }
else if (c === 'gate') { const i = process.argv.indexOf('--against'); const g = reg.gate(a, undefined, undefined, i > 0 ? process.argv[i + 1] : undefined); console.log(JSON.stringify(g, null, 1)); }
else if (c === 'approve') { reg.approve(a, b); console.log('approved'); } else if (c === 'promote') console.log('production =', reg.promote(a)); else if (c === 'rollback') console.log('production =', reg.rollback(a, b)); else console.log(JSON.stringify(reg.state(), null, 1));
