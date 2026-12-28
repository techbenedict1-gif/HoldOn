'use strict';
/* URL extraction + normalisation + shortener/obfuscation recognition. Pure functions, no network. */
const SHORTENERS = new Set(['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'ow.ly', 'buff.ly', 'rebrand.ly', 'cutt.ly', 'shorturl.at', 'rb.gy', 'tiny.cc', 'bit.do', 'v.gd', 'lnkd.in', 'wa.me', 'tr.ee', 'qr.ae', 'shorte.st', 'adf.ly', 't.ly', 'urlzs.com', 's.id', 'clck.ru', 'soo.gd', 'x.co', 'ift.tt', 'tinyurl.is', 'bl.ink', 'snip.ly', 'han.gl']);
const URLRE = /\b((?:https?:\/\/|www\.)[^\s<>"'`)\]}]+|(?:[a-z0-9-]+\.)+(?:com|net|org|ng|ke|gh|za|io|co|me|info|biz|xyz|top|club|online|site|shop|app|link|click|live|vip|cc|tk|ml|ga|cf|gq|icu|buzz|fun|work|support|page|pw|ws|ly|gl|is|to)(?:\/[^\s<>"'`)\]}]*)?)/gi;
const defang = s => String(s).replace(/hxxp/gi, 'http').replace(/\[\.\]|\(\.\)|\[dot\]/gi, '.').replace(/\[:\]/g, ':').replace(/\[\/\]/g, '/');
function extract(text, max = 20) {
  const out = []; const seen = new Set();
  for (const m of defang(text || '').matchAll(URLRE)) { let u = m[1].replace(/[.,;:!?]+$/, ''); const n = normalise(u); if (n.ok && !seen.has(n.url)) { seen.add(n.url); out.push(n); if (out.length >= max) break; } }
  return out;
}
/** Normalise a candidate URL, flag obfuscation. Returns {ok,url,host,registrable,flags[],ipObfuscated,isShortener} */
function normalise(raw) {
  let s = defang(String(raw || '').trim()); if (!s) return { ok: false, reason: 'empty' };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'http://' + s.replace(/^\/\//, '');
  let u; try { u = new URL(s); } catch (e) { return { ok: false, reason: 'unparseable' }; }
  if (!/^https?:$/.test(u.protocol)) return { ok: false, reason: 'scheme:' + u.protocol };
  const flags = []; const orig = (s.match(/^[a-z]+:\/\/(?:[^/@]*@)?([^/:?#]+)/i) || [])[1] || '';
  const host = u.hostname.replace(/\.$/, '').toLowerCase();
  if (u.username || u.password) flags.push('userinfo_in_url'); // classic "bank.com@evil.com" trick
  const ipForm = /^\d+$|^0x[0-9a-f]+$|^[\d.x]+$/i.test(orig) && !/^\d+\.\d+\.\d+\.\d+$/.test(orig);
  const isIP = /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith('[');
  if (ipForm) flags.push('obfuscated_ip_notation'); if (isIP) flags.push('ip_literal_host');
  if (host.includes('xn--')) flags.push('punycode'); if (/[^\x00-\x7f]/.test(orig)) flags.push('non_ascii_host');
  if (/%[0-9a-f]{2}/i.test(u.pathname + u.search)) { const dec = safeDecode(u.pathname + u.search); if (/https?:\/\//i.test(dec)) flags.push('url_inside_url'); if (/%25|%2e%2e/i.test(u.href)) flags.push('double_encoding'); }
  if (host.split('.').length > 5) flags.push('many_subdomains'); if (u.href.length > 200) flags.push('very_long_url'); if (u.port && !['80', '443'].includes(u.port)) flags.push('nonstandard_port');
  if (/[?&](url|redirect|next|goto|target|dest|redir|return|link)=https?/i.test(u.search)) flags.push('open_redirect_param');
  const reg = registrable(host);
  return { ok: true, url: u.href, host, registrable: reg, flags, ipObfuscated: ipForm, isIP, isShortener: SHORTENERS.has(reg) || SHORTENERS.has(host), path: u.pathname };
}
const safeDecode = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
const SLD2 = new Set(['co.uk', 'com.ng', 'org.ng', 'gov.ng', 'edu.ng', 'net.ng', 'co.za', 'co.ke', 'com.gh', 'com.au', 'co.in', 'com.br', 'org.uk', 'ac.uk', 'gov.uk', 'or.ke', 'go.ke', 'com.eg', 'co.tz', 'co.ug']);
function registrable(host) { const p = host.split('.'); if (p.length <= 2 || /^\d+$/.test(p[p.length - 1])) return host; const l2 = p.slice(-2).join('.'); return SLD2.has(l2) ? p.slice(-3).join('.') : l2; }
module.exports = { extract, normalise, registrable, SHORTENERS, defang };
