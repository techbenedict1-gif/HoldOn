'use strict';
/* Isolated browser stage. Playwright is OPTIONAL (loaded lazily; absent => stage reports unavailable, the rest of the pipeline still works).
   Isolation: fresh incognito-style context (no user cookies/profile/storage), all traffic forced through a LOCAL GUARDED PROXY that applies the same SSRF policy and
   pins connections to validated IPs (so Chrome cannot reach private nets/metadata or be DNS-rebound), non-GET requests are aborted (forms are never submitted and nothing is
   exfiltrated by POST), downloads refused, permissions denied, dialogs dismissed, service workers blocked, request/time/size caps. No CAPTCHA solving or auth bypass.
   Limitation: Chrome runs with --no-sandbox when root (container); run this stage in a disposable container/VM in production. */
const http = require('http'), net = require('net'), crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const { resolveSafe } = require('./guard');
function startProxy({ lookup, allow = [], log }) {
  const blocked = [], srv = http.createServer(async (req, res) => {
    let u; try { u = new URL(req.url); } catch (e) { res.writeHead(400); return res.end(); }
    try { const r = await resolveSafe(u.hostname, u.port || 80, { lookup, allow }); const up = http.request({ host: r.pinned, port: r.port, path: u.pathname + u.search, method: req.method, headers: { ...req.headers, host: u.host } }, ur => { res.writeHead(ur.statusCode, ur.headers); ur.pipe(res); }); up.on('error', () => { res.writeHead(502); res.end(); }); req.pipe(up); }
    catch (e) { blocked.push({ url: u.href, reason: e.guard || e.message }); res.writeHead(403); res.end('blocked by HoldOn guard'); }
  });
  srv.on('connect', async (req, sock, head) => {
    const [h, p] = req.url.split(':'); try { const r = await resolveSafe(h, +p || 443, { lookup, allow }); const up = net.connect(r.port, r.pinned, () => { sock.write('HTTP/1.1 200 Connection Established\r\n\r\n'); up.write(head); up.pipe(sock); sock.pipe(up); }); up.on('error', () => sock.destroy()); sock.on('error', () => up.destroy()); }
    catch (e) { blocked.push({ url: 'https://' + req.url, reason: e.guard || e.message }); sock.write('HTTP/1.1 403 Forbidden\r\n\r\n'); sock.destroy(); }
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ port: srv.address().port, blocked, close: () => srv.close() })));
}
function pw() { for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright']) { try { return require(p); } catch (e) { } } return null; }
const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));
function available() { return !!(pw() && CHROME); }
function qrDecode(file) { try { const r = cp.spawnSync('python3', ['-I', '-c', 'import cv2,sys;im=cv2.imread(sys.argv[1]);d=cv2.QRCodeDetector();v,_,_=d.detectAndDecode(im) if im is not None else ("",0,0);print(v)', file], { timeout: 8000, encoding: 'utf8' }); const v = (r.stdout || '').trim(); return v || null; } catch (e) { return null; } }
function ocr(file) { try { const r = cp.spawnSync('tesseract', [file, '-', '--psm', '6'], { timeout: 15000, encoding: 'utf8' }); return r.status === 0 ? (r.stdout || '').trim().slice(0, 4000) : null; } catch (e) { return null; } }
/** render(url,{lookup,allow,timeoutMs,maxRequests,screenshot}) -> {html,finalUrl,requests[],blocked[],screenshotSha256,ocrText,qr,dialogs,downloadsRefused} */
async function render(url, opts = {}) {
  const P = pw(); if (!P || !CHROME) throw new Error('browser_unavailable: playwright or chrome not installed');
  const { timeoutMs = 12000, maxRequests = 120, lookup, allow = [] } = opts; const proxy = await startProxy({ lookup, allow }); const requests = []; let dialogs = 0, refused = 0, nonGet = 0;
  const browser = await P.chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-extensions', '--disable-background-networking', '--disable-sync', '--no-first-run', '--disable-webrtc', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'], proxy: { server: 'http://127.0.0.1:' + proxy.port, bypass: '<-loopback>' } });
  try {
    const ctx = await browser.newContext({ acceptDownloads: false, serviceWorkers: 'block', permissions: [], ignoreHTTPSErrors: true, javaScriptEnabled: true, viewport: { width: 1000, height: 800 }, userAgent: 'Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36', locale: 'en-NG', storageState: undefined });
    await ctx.route('**/*', r => { const q = r.request(); if (q.method() !== 'GET' && q.method() !== 'HEAD') { nonGet++; return r.abort('blockedbyclient'); } if (requests.length >= maxRequests) return r.abort('blockedbyclient'); requests.push({ url: q.url().slice(0, 300), type: q.resourceType() }); return r.continue(); });
    const page = await ctx.newPage(); page.on('dialog', d => { dialogs++; d.dismiss().catch(() => { }); }); page.on('download', d => { refused++; d.cancel().catch(() => { }); }); page.on('popup', p => p.close().catch(() => { }));
    page.setDefaultTimeout(timeoutMs); try { await page.goto(url, { waitUntil: 'load', timeout: timeoutMs }); } catch (e) { if (!/Timeout|ERR_/.test(e.message)) throw e; }
    await page.waitForTimeout(opts.settleMs ?? 1200); const html = (await page.content()).slice(0, 1_500_000); const finalUrl = page.url();
    let shaS = null, ocrText = null, qr = null; if (opts.screenshot !== false) { const f = path.join(os.tmpdir(), 'dl_' + crypto.randomBytes(6).toString('hex') + '.png'); try { await page.screenshot({ path: f, fullPage: false }); shaS = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); if (opts.ocr !== false) ocrText = ocr(f); qr = qrDecode(f); } finally { fs.rmSync(f, { force: true }); } }
    return { html, finalUrl, requests, blocked: proxy.blocked.slice(), screenshotSha256: shaS, ocrText, qr, dialogs, downloadsRefused: refused, nonGetBlocked: nonGet };
  } finally { await browser.close().catch(() => { }); proxy.close(); }
}
module.exports = { render, available, startProxy };
