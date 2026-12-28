const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), http = require('http');
const root = path.join(__dirname, '..', '..');
const I = require(path.join(root, 'install-state.js'));
test('install state: derived, never persisted', () => {
  assert.equal(I.compute({ standalone: true }).showButton, false);
  assert.equal(I.compute({ relatedInstalled: true }).state, 'installed');
  assert.equal(I.compute({ hasPrompt: true }).state, 'promptable');
  const m = I.compute({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit Safari/605' }); assert.equal(m.state, 'manual'); assert.match(m.instructions, /Add to Home Screen/);
  assert.equal(I.compute({ standalone: false, hasPrompt: false }).showButton, true); // reappears after uninstall
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'); assert.ok(!/localStorage[^;]*install/i.test(html));
  assert.ok(/appinstalled/.test(html) && /beforeinstallprompt/.test(html) && /visibilitychange/.test(html));
  assert.ok(html.slice(0, html.indexOf('</head>')).includes("window.__holdonInstallPrompt=e"));
  assert.ok(/rel="manifest" type="application\/manifest\+json" href="manifest\.json"/.test(html));
  assert.ok(html.slice(0, html.indexOf('</head>')).includes("register('sw.js',{updateViaCache:'none'})"));
  assert.ok(/await promptEvent\.prompt\(\)/.test(html) && /choice\.outcome==='accepted'/.test(html));
  assert.ok(/id="installBtn"/.test(html));
});
test('manifest valid and icons exist', () => {
  const m = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(m.display, 'standalone'); assert.equal(m.orientation, 'portrait'); assert.ok(m.shortcuts.length >= 2);
  assert.equal(m.prefer_related_applications, false);
  const manifestUrl = new URL('https://holdon.example/HoldOn/manifest.json');
  assert.ok(new URL(m.start_url, manifestUrl).pathname.startsWith(new URL(m.scope, manifestUrl).pathname));
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(root, i.src)), i.src);
  assert.ok(m.icons.some(i => i.purpose === 'maskable' && i.sizes === '512x512') && m.icons.some(i => i.sizes === '192x192'));
});
test('service worker never caches API/authenticated responses', () => {
  const src = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'); const self = { addEventListener() {}, location: { origin: 'https://h.test' } };
  assert.match(src, /holdon-v4/); assert.match(src, /manifest\.json/);
  const fn = new Function('self', 'caches', 'location', 'URL', src + '\nreturn cacheable;')(self, {}, { origin: 'https://h.test' }, URL);
  const req = (url, h = {}) => ({ method: 'GET', url, headers: { has: k => k in h } });
  assert.equal(fn(req('https://h.test/v1/cases'), new URL('https://h.test/v1/cases')), false);
  assert.equal(fn(req('https://h.test/admin'), new URL('https://h.test/admin')), false);
  assert.equal(fn(req('https://h.test/x.js', { authorization: 1 }), new URL('https://h.test/x.js')), false);
  assert.equal(fn(req('https://api.example.com/a'), new URL('https://api.example.com/a')), false);
  assert.equal(fn(req('https://h.test/index.html'), new URL('https://h.test/index.html')), true);
});
test('pwa event endpoint: enum only, aggregate, stats gated', async () => {
  const { createApp } = require('../server.js'); const app = createApp({ dataDir: null, noTimers: true }); const srv = http.createServer(app.handler || app.server?.listeners('request')[0]);
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const call = (method, p, body) => new Promise(r => { const rq = http.request({ port, method, path: p, headers: { 'content-type': 'application/json' } }, rs => { let b = ''; rs.on('data', d => b += d); rs.on('end', () => r({ code: rs.statusCode, body: b })); }); rq.end(body ? JSON.stringify(body) : undefined); });
  try {
    assert.equal((await call('POST', '/v1/pwa/event', { event: 'accepted' })).code, 204);
    assert.equal((await call('POST', '/v1/pwa/event', { event: 'evil' })).code, 400);
    assert.equal((await call('GET', '/v1/pwa/stats')).code, 401);
  } finally { srv.close(); }
});
