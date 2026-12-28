'use strict';
/* Safe helper runner: python3 -I (isolated mode), argv only (no shell), private temp dir, timeout, output cap, minimal env. Uploaded bytes are written to a 0700 temp dir under a generated name
   (never the client's name), and removed afterwards. Nothing uploaded is ever executed. */
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const PY = path.join(__dirname, 'py');
function tmpdir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'holdon-in-'), { mode: 0o700 }); }
function stage(buf, ext = 'bin') { const d = tmpdir(), f = path.join(d, crypto.randomBytes(8).toString('hex') + '.' + String(ext).replace(/[^a-z0-9]/gi, '').slice(0, 5)); fs.writeFileSync(f, buf, { mode: 0o600 }); return { dir: d, file: f, cleanup() { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { } } }; }
function exec(cmd, args, { timeout = 30000, maxOut = 8 * 1048576, input } = {}) {
  return new Promise(resolve => {
    let out = [], n = 0, err = '', killed = false; const env = { PATH: process.env.PATH, HOME: os.tmpdir(), LANG: 'C.UTF-8', OMP_THREAD_LIMIT: '1' };
    const p = spawn(cmd, args, { env, stdio: ['pipe', 'pipe', 'pipe'], cwd: os.tmpdir() }); const timer = setTimeout(() => { killed = true; p.kill('SIGKILL'); }, timeout);
    p.stdout.on('data', c => { n += c.length; if (n > maxOut) { killed = true; p.kill('SIGKILL'); } else out.push(c); }); p.stderr.on('data', c => { if (err.length < 2000) err += c; });
    p.on('error', e => { clearTimeout(timer); resolve({ ok: false, error: 'spawn_failed', detail: e.code }); });
    p.on('close', code => { clearTimeout(timer); resolve({ ok: !killed && code === 0, code, killed, stdout: Buffer.concat(out), stderr: err }); }); if (input) p.stdin.end(input); else p.stdin.end();
  });
}
async function py(script, args, opts) { const r = await exec('python3', ['-I', (path.isAbsolute(script) ? script : path.join(PY, script)), ...args], opts); if (!r.ok) return { ok: false, error: r.killed ? 'timeout_or_output_cap' : (r.error || 'helper_failed'), detail: (r.stderr || '').slice(0, 300) }; try { return JSON.parse(r.stdout.toString('utf8')); } catch (e) { return { ok: false, error: 'helper_bad_output' }; } }
module.exports = { exec, py, stage, tmpdir };
