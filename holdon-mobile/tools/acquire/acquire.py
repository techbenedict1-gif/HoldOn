"""HoldOn multi-source acquisition engine (stdlib only).
  python3 -I tools/acquire/acquire.py status                  catalogue + ledger summary
  python3 -I tools/acquire/acquire.py fetch <id> [--dest DIR]  fetch one catalogue source through its adapter
  python3 -I tools/acquire/acquire.py register <id> <path>     hash an already-retrieved/user-provided file or directory and record it (manual adapter)
  python3 -I tools/acquire/acquire.py report                   writes docs/ACQUISITION_REPORT.md from the ledger (real data only)
A source counts as ACQUIRED only when a ledger row with status 'acquired' exists (bytes retrieved, sha256 recorded). Failures are recorded, never dropped.
Rules enforced: licence gate (unknown licence => 'quarantine', no download for training), per-source enable flag, no re-download when the remote validator (ETag/Last-Modified/commit) is unchanged,
resumable HTTP (Range), safe archive extraction (no path traversal, size/ratio caps), no auth/paywall/robots bypass (a 401/403/429 is recorded as 'blocked' and the source is left alone)."""
import sys, os, json, hashlib, time, subprocess, urllib.request, urllib.error, zipfile, tarfile, pathlib, datetime
ROOT = pathlib.Path(__file__).resolve().parents[2]
CAT = ROOT / 'data/acquire/sources.json'; LEDGER = ROOT / 'data/acquire/ledger.jsonl'
MAX_EXTRACT = 3 * 1024**3; MAX_RATIO = 200
now = lambda: datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
def load(): return json.load(open(CAT))
def ledger():
    return [json.loads(l) for l in open(LEDGER)] if LEDGER.exists() else []
def log(row):
    row['at'] = now(); LEDGER.parent.mkdir(parents=True, exist_ok=True)
    with open(LEDGER, 'a') as f: f.write(json.dumps(row) + '\n')
    return row
def sha256_file(p, buf=1 << 20):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(buf), b''): h.update(b)
    return h.hexdigest()
def sha256_tree(d):
    h = hashlib.sha256(); n = 0; size = 0
    for p in sorted(pathlib.Path(d).rglob('*')):
        if p.is_file() and '.git' not in p.parts:
            rel = str(p.relative_to(d)); h.update(rel.encode()); h.update(sha256_file(p).encode()); n += 1; size += p.stat().st_size
    return h.hexdigest(), n, size
def licence_gate(src):
    s = src.get('licence_status', 'unknown')
    if s in ('open', 'eval_only'): return True, s
    if s == 'to_verify' and src['adapter'] == 'git': return True, 'to_verify'   # public repo may be cloned INTO QUARANTINE only, to read its licence; never usable until a human sets licence_status
    return False, 'quarantine: licence ' + s + ' (needs human clarification before any use)'
def detect_licence(d):
    d = pathlib.Path(d)
    for f in sorted(d.glob('*')):
        if f.is_file() and f.name.upper().startswith(('LICENSE', 'LICENCE', 'COPYING')):
            t = f.read_text(errors='replace')[:6000].lower()
            for k, v in [('mit license', 'MIT'), ('apache license', 'Apache-2.0'), ('gnu general public license', 'GPL'), ('gnu lesser', 'LGPL'), ('creative commons', 'Creative Commons (check variant)'), ('bsd', 'BSD'), ('unlicense', 'Unlicense'), ('mozilla public', 'MPL')]:
                if k in t: return v + ' (file ' + f.name + ')'
            return 'unrecognised licence text in ' + f.name
    return 'NO LICENCE FILE'
def safe_extract(archive, dest):
    dest = pathlib.Path(dest).resolve(); dest.mkdir(parents=True, exist_ok=True); total = 0; arch = os.path.getsize(archive)
    def ok(name):
        t = (dest / name).resolve(); return str(t).startswith(str(dest) + os.sep) or t == dest
    if zipfile.is_zipfile(archive):
        with zipfile.ZipFile(archive) as z:
            if z.testzip(): raise ValueError('corrupt zip member')
            for i in z.infolist():
                if not ok(i.filename): raise ValueError('path traversal: ' + i.filename)
                total += i.file_size
            if total > MAX_EXTRACT or (arch and total / arch > MAX_RATIO): raise ValueError('archive too large / compression ratio suspicious')
            z.extractall(dest)
    elif tarfile.is_tarfile(archive):
        with tarfile.open(archive) as t:
            for m in t.getmembers():
                if not ok(m.name) or m.issym() or m.islnk(): raise ValueError('unsafe member: ' + m.name)
                total += m.size
            if total > MAX_EXTRACT or (arch and total / arch > MAX_RATIO): raise ValueError('archive too large / compression ratio suspicious')
            t.extractall(dest)
    else: raise ValueError('not a zip/tar archive')
    return str(dest)
def last_ok(sid):
    r = [x for x in ledger() if x['id'] == sid and x['status'] == 'acquired']; return r[-1] if r else None
def fetch_http(src, dest):
    url = src['url']; dest = pathlib.Path(dest); dest.mkdir(parents=True, exist_ok=True); fn = dest / (src.get('filename') or url.rsplit('/', 1)[-1] or 'download'); part = fn.with_suffix(fn.suffix + '.part')
    prev = last_ok(src['id']); req = urllib.request.Request(url, method='HEAD')
    try:
        with urllib.request.urlopen(req, timeout=30) as r: validator = r.headers.get('ETag') or r.headers.get('Last-Modified') or ''; total = int(r.headers.get('Content-Length') or 0)
    except urllib.error.HTTPError as e: return {'status': 'blocked' if e.code in (401, 403, 429) else 'failed', 'error': 'HTTP %d on HEAD' % e.code}
    except (urllib.error.URLError, OSError) as e: return {'status': 'blocked' if '403' in str(e) or 'Tunnel' in str(e) else 'failed', 'error': ('network: ' + str(e))[:220] + ' (not retried, no workaround attempted)'}
    if prev and validator and prev.get('validator') == validator and fn.exists(): return {'status': 'unchanged', 'validator': validator, 'path': str(fn), 'sha256': prev['sha256']}
    have = part.stat().st_size if part.exists() else 0; hdr = {'Range': 'bytes=%d-' % have} if have else {}
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=hdr), timeout=60) as r:
            mode = 'ab' if have and r.status == 206 else 'wb'
            with open(part, mode) as f:
                while True:
                    b = r.read(1 << 20)
                    if not b: break
                    f.write(b)
    except urllib.error.HTTPError as e: return {'status': 'blocked' if e.code in (401, 403, 429) else 'failed', 'error': 'HTTP %d' % e.code}
    except Exception as e: return {'status': 'failed', 'error': str(e)[:200], 'resumable_bytes': part.stat().st_size if part.exists() else 0}
    if total and part.stat().st_size != total: return {'status': 'failed', 'error': 'size mismatch %d != %d (partial kept for resume)' % (part.stat().st_size, total)}
    part.replace(fn); out = {'status': 'acquired', 'path': str(fn), 'bytes': fn.stat().st_size, 'sha256': sha256_file(fn), 'validator': validator}
    if src.get('extract'):
        try: out['extracted_to'] = safe_extract(fn, dest / 'extracted')
        except Exception as e: out.update(status='quarantined', error='extract failed: ' + str(e))
    exp = src.get('expected_sha256')
    if exp and exp != out['sha256']: out.update(status='quarantined', error='checksum mismatch vs catalogue')
    return out
def fetch_git(src, dest):
    dest = pathlib.Path(dest) / src['id']
    if not dest.exists():
        env = dict(os.environ, GIT_LFS_SKIP_SMUDGE='1'); r = subprocess.run(['git', 'clone', '--depth', '1', '-q', src['url'], str(dest)], capture_output=True, text=True, env=env, timeout=900)
        if r.returncode: return {'status': 'blocked' if '403' in r.stderr or '404' in r.stderr else 'failed', 'error': r.stderr.strip()[-200:]}
    c = subprocess.run(['git', '-C', str(dest), 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip(); prev = last_ok(src['id'])
    if prev and prev.get('validator') == c: return {'status': 'unchanged', 'validator': c, 'path': str(dest), 'sha256': prev['sha256']}
    h, n, size = sha256_tree(dest); return {'status': 'acquired', 'path': str(dest), 'files': n, 'bytes': size, 'sha256': h, 'validator': c}
def cmd_fetch(sid, dest):
    src = next((s for s in load()['sources'] if s['id'] == sid), None)
    if not src: sys.exit('unknown source id')
    if not src.get('enabled', True): return log({'id': sid, 'status': 'disabled', 'note': 'disabled by administrator'})
    ok, why = licence_gate(src)
    if not ok: return log({'id': sid, 'status': 'quarantined', 'note': why})
    if src.get('requires_approval') and not os.environ.get('HOLDON_APPROVED_' + sid.upper().replace('-', '_')): return log({'id': sid, 'status': 'awaiting_approval', 'note': 'human approval required (set HOLDON_APPROVED_<ID>=1)'})
    out = {'git': fetch_git, 'http': fetch_http}.get(src['adapter'])
    if not out: return log({'id': sid, 'status': 'failed', 'error': 'adapter %s has no automatic fetch; use register' % src['adapter']})
    if why == 'to_verify': dest = str(ROOT / 'data/acquire/quarantine') if '--dest' not in sys.argv else dest
    r = out(src, dest)
    if why == 'to_verify' and r.get('status') == 'acquired': r.update(status='quarantined', licence_detected=detect_licence(r['path']), note='cloned for licence inspection only; set licence_status in the catalogue after human review')
    return log({'id': sid, **r})
def cmd_register(sid, path):
    p = pathlib.Path(path)
    if not p.exists(): return log({'id': sid, 'status': 'failed', 'error': 'path does not exist'})
    if p.is_dir(): h, n, size = sha256_tree(p); return log({'id': sid, 'status': 'acquired', 'adapter': 'manual', 'path': str(p), 'files': n, 'bytes': size, 'sha256': h})
    return log({'id': sid, 'status': 'acquired', 'adapter': 'manual', 'path': str(p), 'bytes': p.stat().st_size, 'sha256': sha256_file(p)})
def summary():
    cat = load()['sources']; led = ledger(); rows = []
    for s in cat:
        mine = [x for x in led if x['id'] == s['id']]; ok = [x for x in mine if x['status'] in ('acquired', 'unchanged')]
        rows.append({**s, 'attempts': len(mine), 'acquired': bool(ok), 'last_status': mine[-1]['status'] if mine else 'never_attempted', 'sha256': ok[-1].get('sha256') if ok else None, 'acquired_at': ok[0]['at'] if ok else None})
    return rows
def cmd_report():
    rows = summary(); L = ['# Acquisition report (generated %s from data/acquire/ledger.jsonl; every row is a ledger fact)' % now(), '']
    acq = [r for r in rows if r['acquired']]; L.append('Catalogue sources: %d | acquired (bytes retrieved + sha256 recorded): %d | attempted but not acquired: %d | never attempted: %d\n' % (len(rows), len(acq), sum(1 for r in rows if not r['acquired'] and r['attempts']), sum(1 for r in rows if not r['attempts'])))
    L.append('| id | category | adapter | licence status | last status | attempts | sha256 | upstream origin |'); L.append('|---|---|---|---|---|---|---|---|')
    for r in rows: L.append('| %s | %s | %s | %s | %s | %d | %s | %s |' % (r['id'], r['category'], r['adapter'], r['licence_status'], r['last_status'], r['attempts'], (r['sha256'] or '')[:12], r.get('upstream_origin', '')))
    L.append('\n## Failures and blocks (never silently dropped)')
    for x in ledger():
        if x['status'] in ('failed', 'blocked', 'quarantined', 'awaiting_approval', 'disabled'): L.append('- %s %s: %s %s' % (x['at'], x['id'], x['status'], x.get('error') or x.get('note') or ''))
    (ROOT / 'docs/ACQUISITION_REPORT.md').write_text('\n'.join(L) + '\n'); print('\n'.join(L[:3]))
if __name__ == '__main__':
    a = sys.argv[1:]
    if not a: sys.exit(__doc__)
    if a[0] == 'status': print(json.dumps([{k: r[k] for k in ('id', 'category', 'licence_status', 'last_status', 'acquired')} for r in summary()], indent=1))
    elif a[0] == 'fetch': print(json.dumps(cmd_fetch(a[1], a[a.index('--dest') + 1] if '--dest' in a else str(ROOT / 'data/acquire/raw'))))
    elif a[0] == 'register': print(json.dumps(cmd_register(a[1], a[2])))
    elif a[0] == 'report': cmd_report()
    else: sys.exit(__doc__)
