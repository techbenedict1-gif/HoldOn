'use strict';
/* Offline lookup against the bundled phishing-host pack (data/intel). Static requires only (Expo-safe), no fs/Buffer.
   A hit means "this host appears in a public community phishing feed snapshot" - an INDICATOR, never proof. After manifest.expiresAt the status is 'stale', never 'active'. */
const PACK = require('./data/threat_domains.json'), MAN = require('./data/threat_manifest.json'), D = require('../lang/data');
function h48(str) { let a = 0x811c9dc5, b = 0x01000193 ^ 0x9e3779b9; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ (c + i), 0x85ebca6b) >>> 0; b ^= b >>> 13; } return (b >>> 0 & 0xffff) * 4294967296 + (a >>> 0); }
let bytes = null; const bytesOf = () => bytes || (bytes = D.b64(PACK.h));
function has(v) { const u = bytesOf(); let lo = 0, hi = PACK.n - 1; while (lo <= hi) { const mid = (lo + hi) >> 1, o = mid * 6, x = u[o] * 1099511627776 + u[o + 1] * 4294967296 + u[o + 2] * 16777216 + u[o + 3] * 65536 + u[o + 4] * 256 + u[o + 5]; if (x === v) return true; if (x < v) lo = mid + 1; else hi = mid - 1; } return false; }
function hostOf(s) { s = String(s || '').trim().toLowerCase(); const m = s.match(/^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[^@\/?#]*@)?([^\/?#:]+)/); return m ? m[1].replace(/^\*\./, '').replace(/\.$/, '') : ''; }
/** @returns {{listed:boolean, matched:string|null, status:'active-snapshot'|'stale'|'not-listed', snapshot:string, expiresAt:string, note:string}} */
function lookup(urlOrHost, now = Date.now()) {
  const h = hostOf(urlOrHost), parts = h.split('.'); let matched = null;
  for (let i = 0; i < parts.length - 1 && !matched; i++) { const c = parts.slice(i).join('.'); if (c.includes('.') && has(h48(c))) matched = c; }
  const stale = now > Date.parse(MAN.expiresAt);
  return { listed: !!matched, matched, status: matched ? (stale ? 'stale' : 'active-snapshot') : 'not-listed', snapshot: MAN.snapshotDate, expiresAt: MAN.expiresAt, note: matched ? 'Host appears in a community phishing feed snapshot (indicator, not proof' + (stale ? '; snapshot expired - re-verify' : '') + ').' : 'Not in the bundled snapshot; absence is not evidence of safety.' };
}
/** Finds URL-like and bare-domain tokens in free text and looks each up. */
function scanText(text, now) { const seen = new Set(), out = []; const re = /\b(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,24}(?:\/[^\s<>"')]*)?/gi; let m; while ((m = re.exec(String(text || '')))) { const r = lookup(m[0], now); const k = hostOf(m[0]); if (seen.has(k)) continue; seen.add(k); if (r.listed) out.push({ url: m[0], ...r }); } return out; }
module.exports = { lookup, scanText, manifest: MAN, h48 };
