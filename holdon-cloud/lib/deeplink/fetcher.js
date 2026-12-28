'use strict';
/* Safe fetcher: manual redirect following, records EVERY hop, pins each connection to the IP the guard validated (defeats DNS rebinding: the socket never re-resolves),
   streams with a hard byte cap and wall-clock timeout, sends no cookies/credentials, never saves or executes downloads, and captures TLS certificate facts.
   TLS verification errors are recorded as evidence (we want to look at bad-cert pages) -- safe because nothing sensitive is ever sent. */
const http = require('http'), https = require('https'), crypto = require('crypto');
const { resolveSafe } = require('./guard');
const UA = 'Mozilla/5.0 (compatible; HoldOnDeeplink/1.0; +safety-investigation)';
const BINARY = /^(application\/(octet-stream|zip|x-msdownload|x-msdos-program|vnd\.android\.package-archive|x-apk|x-dosexec|x-sh|java-archive|x-rar|x-7z|pdf|msword|vnd\.ms-|vnd\.openxmlformats)|image\/|audio\/|video\/)/i;
function once(u, ip, { timeout, maxBytes, headers }) {
  return new Promise((ok, bad) => {
    const lib = u.protocol === 'https:' ? https : http, t0 = Date.now(); let done = false; const fin = (f, v) => { if (!done) { done = true; clearTimeout(timer); f(v); } };
    const req = lib.request({ host: ip, port: u.port || (u.protocol === 'https:' ? 443 : 80), path: u.pathname + u.search, method: 'GET', servername: u.hostname, rejectUnauthorized: false, agent: false, setHost: false,
      headers: { host: u.host, 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*;q=0.5', 'accept-language': 'en', 'accept-encoding': 'identity', ...headers } }, res => {
      const sock = res.socket; let tls = null; if (sock && sock.getPeerCertificate) { const c = sock.getPeerCertificate(); if (c && c.subject) tls = { subject: c.subject.CN || null, issuer: (c.issuer && (c.issuer.O || c.issuer.CN)) || null, validFrom: c.valid_from, validTo: c.valid_to, san: (c.subjectaltname || '').split(', ').slice(0, 20), fingerprint256: c.fingerprint256 || null, authorized: sock.authorized === true, authError: sock.authorizationError ? String(sock.authorizationError) : null }; }
      const ct = String(res.headers['content-type'] || ''), cd = String(res.headers['content-disposition'] || ''); const isDownload = /attachment/i.test(cd) || (BINARY.test(ct) && !/^image\//i.test(ct) ? true : false);
      const meta = { status: res.statusCode, headers: pick(res.headers), contentType: ct, tls, isDownload, ms: 0 };
      if (res.statusCode >= 300 && res.statusCode < 400) { res.resume(); meta.ms = Date.now() - t0; return fin(ok, { ...meta, body: Buffer.alloc(0), truncated: false }); }
      if (isDownload) { res.destroy(); meta.ms = Date.now() - t0; return fin(ok, { ...meta, body: Buffer.alloc(0), truncated: false, downloadBlocked: true }); }
      const chunks = []; let n = 0, trunc = false;
      res.on('data', d => { n += d.length; if (n > maxBytes) { trunc = true; chunks.push(d.slice(0, d.length - (n - maxBytes))); res.destroy(); } else chunks.push(d); });
      res.on('end', () => { meta.ms = Date.now() - t0; fin(ok, { ...meta, body: Buffer.concat(chunks), truncated: trunc }); });
      res.on('close', () => { if (trunc) { meta.ms = Date.now() - t0; fin(ok, { ...meta, body: Buffer.concat(chunks), truncated: true }); } });
      res.on('error', e => trunc ? null : fin(bad, e));
    });
    const timer = setTimeout(() => { req.destroy(); const e = new Error('timeout'); e.code = 'DEEPLINK_TIMEOUT'; fin(bad, e); }, timeout);
    req.on('error', e => fin(bad, e)); req.end();
  });
}
const pick = h => { const o = {}; for (const k of ['server', 'location', 'content-type', 'content-length', 'content-security-policy', 'x-frame-options', 'set-cookie', 'refresh', 'cf-ray', 'cf-mitigated', 'x-powered-by', 'via', 'strict-transport-security']) if (h[k] != null) o[k] = Array.isArray(h[k]) ? h[k].map(x => String(x).split(';')[0].replace(/=.*/, '=<redacted>')).join(',') : String(h[k]).slice(0, 300); return o; };
/** investigateFetch(url) -> {hops:[{url,ip,status,location,tls,ms}], final:{url,status,contentType,body(Buffer),truncated,...}, error?, stopped?} */
async function safeFetch(startUrl, opts = {}) {
  const { maxHops = 8, timeout = 8000, maxBytes = 1_500_000, lookup, allow = [], headers = {}, deadline = Date.now() + 25000 } = opts; const hops = []; let cur = startUrl;
  for (let i = 0; i <= maxHops; i++) {
    let u; try { u = new URL(cur); } catch (e) { return { hops, error: 'invalid_url' }; }
    if (!/^https?:$/.test(u.protocol)) return { hops, stopped: 'scheme_not_allowed', error: 'scheme_not_allowed: ' + u.protocol };
    if (u.username || u.password) { /* credentials in URL are never sent */ u.username = ''; u.password = ''; }
    let r; try { r = await resolveSafe(u.hostname, u.port || (u.protocol === 'https:' ? 443 : 80), { lookup, allow }); } catch (e) { hops.push({ url: u.href, blocked: e.guard || 'error', detail: e.message }); return { hops, stopped: 'blocked_by_guard', error: e.message }; }
    if (Date.now() > deadline) return { hops, stopped: 'deadline', error: 'investigation deadline reached' };
    let res; try { res = await once(u, r.pinned, { timeout: Math.min(timeout, Math.max(500, deadline - Date.now())), maxBytes, headers }); } catch (e) { hops.push({ url: u.href, ip: r.pinned, error: e.code === 'DEEPLINK_TIMEOUT' ? 'timeout' : (e.code || e.message) }); return { hops, stopped: 'fetch_error', error: e.message }; }
    const hop = { url: u.href, ip: r.pinned, status: res.status, tls: res.tls, ms: res.ms }; hops.push(hop);
    if (res.status >= 300 && res.status < 400 && res.headers.location) { hop.location = res.headers.location; try { cur = new URL(res.headers.location, u).href; } catch (e) { return { hops, stopped: 'bad_redirect' }; } continue; }
    return { hops, final: { url: u.href, ip: r.pinned, status: res.status, contentType: res.contentType, headers: res.headers, tls: res.tls, body: res.body, truncated: res.truncated, sha256: crypto.createHash('sha256').update(res.body).digest('hex'), downloadBlocked: !!res.downloadBlocked, bytes: res.body.length } };
  }
  return { hops, stopped: 'too_many_redirects', error: 'redirect limit ' + maxHops };
}
module.exports = { safeFetch };
