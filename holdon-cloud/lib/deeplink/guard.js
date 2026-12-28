'use strict';
/* DEEPLINK network guard: decides whether an address may be contacted at all. Used by the safe fetcher AND by the browser proxy, so both share one policy.
   Blocks: loopback, private (RFC1918), link-local (incl. cloud metadata 169.254.169.254), CGNAT, multicast, reserved, unspecified, IPv6 ULA/link-local,
   IPv4-mapped/compatible IPv6, NAT64 to private space, and the well-known metadata hostnames. Hostnames are resolved by US and EVERY answer must be public. */
const net = require('net'), dns = require('dns').promises;
const v4 = ip => ip.split('.').map(Number);
function blockedV4(ip) { const [a, b, c] = v4(ip); return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 0 && c === 0) || (a === 192 && b === 0 && c === 2) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113) || a >= 224; }
function blockedV6(ip) {
  const s = ip.toLowerCase().replace(/^\[|\]$/g, ''); if (s === '::' || s === '::1') return true;
  const m = s.match(/^(?:::ffff:|::)(\d+\.\d+\.\d+\.\d+)$/) || s.match(/^64:ff9b::(\d+\.\d+\.\d+\.\d+)$/); if (m) return blockedV4(m[1]);
  const h = s.match(/^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/); if (h) { const x = parseInt(h[1], 16), y = parseInt(h[2], 16); return blockedV4([x >> 8, x & 255, y >> 8, y & 255].join('.')); }
  return /^(fc|fd|fe[89ab]|ff|2001:db8|2001:0?:|2002:)/.test(s) || /^fe[c-f]/.test(s);
}
function blockedIP(ip) { return net.isIPv4(ip) ? blockedV4(ip) : net.isIPv6(ip) ? blockedV6(ip) : true; }
const META = /^(metadata\.google\.internal|metadata|instance-data(\.ec2\.internal)?|kubernetes\.default(\.svc)?|localhost|.*\.localhost|.*\.local|.*\.internal|.*\.lan|.*\.home\.arpa)$/i;
/** Resolve + validate. opts.allow = ['127.0.0.1:8080'] is a TEST-ONLY escape hatch for local fixtures; never set in production code paths. Returns {host,port,addresses[],pinned}. */
async function resolveSafe(host, port, { lookup, allow = [] } = {}) {
  host = String(host || '').replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, ''); if (!host) throw g('bad_host');
  if (![80, 443, 8080, 8443, ...(allow.map(a => +a.split(':').pop()))].includes(+port)) throw g('port_not_allowed', 'port ' + port);
  const allowed = allow.includes(host + ':' + port);
  if (net.isIP(host)) { if (blockedIP(host) && !allowed) throw g('blocked_address', host); return { host, port: +port, addresses: [host], pinned: host }; }
  if (META.test(host) && !allowed) throw g('blocked_host', host);
  if (!/^[a-z0-9._-]+$/.test(host) && !/^xn--/.test(host)) { if (!/^[\u0000-\u007f]+$/.test(host)) throw g('non_ascii_host_needs_punycode'); }
  const rs = await (lookup || dns.lookup)(host, { all: true, verbatim: true }); const addrs = (Array.isArray(rs) ? rs : [rs]).map(r => r.address);
  if (!addrs.length) throw g('no_address'); if (!allowed && addrs.some(blockedIP)) throw g('blocked_address', 'resolves to a non-public address'); // ANY private answer blocks (mixed answers are a rebinding tactic)
  return { host, port: +port, addresses: addrs, pinned: addrs.find(a => net.isIPv4(a)) || addrs[0] };
}
function g(code, detail) { const e = new Error(code + (detail ? ': ' + detail : '')); e.code = 'DEEPLINK_' + code.toUpperCase(); e.guard = code; return e; }
module.exports = { blockedIP, resolveSafe, META };
