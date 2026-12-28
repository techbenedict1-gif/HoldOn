'use strict';
/* Web Push (RFC 8030) with VAPID (RFC 8292) and aes128gcm payload encryption (RFC 8291), zero dependencies (node:crypto). Live delivery to browser push services (FCM, Mozilla, Apple, Windows) needs
   real subscriptions from real browsers and is NOT verified in the build sandbox; the crypto is verified by an independent decrypt in the tests. */
const crypto = require('crypto'), https = require('https'), http = require('http');
const b64u = b => Buffer.from(b).toString('base64url'), unb64u = s => Buffer.from(String(s), 'base64url');
function generateVapid() { const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' }); const pub = publicKey.export({ format: 'jwk' }), prv = privateKey.export({ format: 'jwk' }); const raw = Buffer.concat([Buffer.from([4]), unb64u(pub.x), unb64u(pub.y)]); return { publicKey: b64u(raw), privateKey: prv.d, x: pub.x, y: pub.y }; }
function vapidKey(v) { const raw = unb64u(v.publicKey); return crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(raw.slice(1, 33)), y: b64u(raw.slice(33, 65)), d: v.privateKey }, format: 'jwk' }); }
function vapidHeader(endpoint, v, subject, now = Date.now()) { const aud = new URL(endpoint).origin; const h = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' })), p = b64u(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })); const sig = crypto.sign('sha256', Buffer.from(h + '.' + p), { key: vapidKey(v), dsaEncoding: 'ieee-p1363' }); return `vapid t=${h}.${p}.${b64u(sig)}, k=${v.publicKey}`; }
function encrypt(payload, p256dh, auth) {
  const ua = unb64u(p256dh), authSecret = unb64u(auth); if (ua.length !== 65 || ua[0] !== 4 || authSecret.length !== 16) throw new Error('invalid_subscription_keys');
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys(); const asPub = ecdh.getPublicKey(), secret = ecdh.computeSecret(ua), salt = crypto.randomBytes(16);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', secret, authSecret, Buffer.concat([Buffer.from('WebPush: info\0'), ua, asPub]), 32)), cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16)), nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const data = Buffer.concat([Buffer.from(payload), Buffer.from([2])]); if (data.length > 3993) throw new Error('payload_too_large'); const c = crypto.createCipheriv('aes-128-gcm', cek, nonce), ct = Buffer.concat([c.update(data), c.final(), c.getAuthTag()]); const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([65]), asPub, ct]);
}
/** send -> {ok, status, expired}. expired=true on 404/410 (subscription gone: caller must delete it). */
function send(sub, payload, { vapid, subject, ttl = 3600, urgency = 'normal', timeout = 10000, request } = {}) {
  return new Promise(resolve => { let body; try { body = encrypt(payload, sub.p256dh, sub.auth); } catch (e) { return resolve({ ok: false, status: 0, error: e.message, expired: e.message === 'invalid_subscription_keys' }); }
    const u = new URL(sub.endpoint), lib = u.protocol === 'http:' ? http : https; const opts = { method: 'POST', hostname: u.hostname, port: u.port || undefined, path: u.pathname + u.search, headers: { 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', 'content-length': body.length, ttl: String(ttl), urgency, authorization: vapidHeader(sub.endpoint, vapid, subject) }, timeout };
    const req = (request || lib.request)(opts, res => { res.resume(); res.on('end', () => resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, expired: res.statusCode === 404 || res.statusCode === 410, retry_after: res.headers['retry-after'] })); }); req.on('timeout', () => { req.destroy(); resolve({ ok: false, status: 0, error: 'timeout' }); }); req.on('error', e => resolve({ ok: false, status: 0, error: e.code || 'network_error' })); req.end(body); });
}
module.exports = { generateVapid, vapidHeader, encrypt, send, b64u, unb64u };
