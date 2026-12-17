/* Self-built intelligence. No vendor keys. Inspects a page's structure and a domain's footprint with free public services, so paid APIs become
   an optional second opinion and cost is spent only where these cheap checks stay uncertain. */
const dns = require('dns').promises, net = require('net');
const E = require('./engine/engine.js');
const PRIVATE = ip => net.isIPv4(ip) ? /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip) : /^(::1|fe80:|fc|fd)/i.test(ip);
async function safeUrl(u, lookup = dns.lookup) { const p = new URL(u); if (!/^https?:$/.test(p.protocol)) throw new Error('scheme'); if (p.port && !['80', '443', '8080', '8443'].includes(p.port)) throw new Error('port'); if (net.isIP(p.hostname)) { if (PRIVATE(p.hostname)) throw new Error('private'); return p; } const r = await lookup(p.hostname, { all: true }); if (!r.length || r.some(x => PRIVATE(x.address))) throw new Error('private'); return p; }
async function fetchPage(url, { fetchImpl = globalThis.fetch, lookup, timeout = 6000, maxBytes = 400000 } = {}) {
  let cur = url; for (let hop = 0; hop < 4; hop++) {
    await safeUrl(cur, lookup); const c = new AbortController(), t = setTimeout(() => c.abort(), timeout);
    try { const r = await fetchImpl(cur, { redirect: 'manual', signal: c.signal, headers: { 'user-agent': 'HoldOnScanner/1.0 (+safety check)', accept: 'text/html' } });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { cur = new URL(r.headers.get('location'), cur).toString(); continue; }
      const html = (await r.text()).slice(0, maxBytes); return { url: cur, status: r.status, html, hops: hop }; } finally { clearTimeout(t); }
  } throw new Error('too many redirects');
}
const strip = h => h.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&amp;/g, ' ').replace(/\s+/g, ' ').trim();
/** Looks at what the page asks of the visitor, not what it claims to be. */
function analyzeHtml(html, url) {
  const host = new URL(url).hostname.toLowerCase(), reg = E.regDomain(host), reasons = []; let s = 0; const add = (w, t) => { s = 1 - (1 - s) * (1 - w); reasons.push(t); };
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [, ''])[1].trim().slice(0, 120), text = strip(html).slice(0, 6000);
  const pw = (html.match(/<input[^>]+type=["']?password/gi) || []).length; const inputs = (html.match(/<input[^>]+/gi) || []).join(' ').toLowerCase();
  const sens = ['card', 'cvv', 'cvc', 'otp', 'pin', 'bvn', 'ssn', 'seed', 'phrase', 'mnemonic', 'passport'].filter(k => new RegExp('(?:name|id|placeholder)=["\']?[^"\'>]*' + k).test(inputs));
  const forms = [...html.matchAll(/<form[^>]*action=["']?([^"'\s>]+)/gi)].map(m => m[1]); let offsite = 0; forms.forEach(a => { try { const h = new URL(a, url).hostname; if (E.regDomain(h) !== reg) offsite++; } catch (e) {} });
  if (pw && offsite) add(.55, 'Collects a password and sends it to a different website'); else if (pw) add(.15, 'Asks for a password');
  if (sens.length) add(.4, 'Asks for sensitive details (' + sens.slice(0, 3).join(', ') + ')');
  if (/<iframe[^>]+(?:width=["']?0|height=["']?0|display:\s*none)/i.test(html)) add(.3, 'Contains a hidden frame');
  if (/http-equiv=["']?refresh/i.test(html)) add(.15, 'Redirects automatically');
  const obf = (html.match(/\b(?:eval|atob|unescape|fromCharCode)\s*\(/g) || []).length; if (obf >= 3) add(.3, 'Hides its code with obfuscation');
  if (/oncontextmenu=["']?return false/i.test(html)) add(.1, 'Blocks right-click');
  const brand = Object.keys(E.__brands || {}); const lower = (title + ' ' + text.slice(0, 600)).toLowerCase();
  for (const b of ['paypal', 'google', 'apple', 'microsoft', 'netflix', 'amazon', 'facebook', 'instagram', 'whatsapp', 'binance', 'metamask', 'dhl', 'fedex', 'gtbank', 'opay', 'mtn', 'zenith', 'access bank', 'first bank', 'uba']) if (lower.includes(b) && !host.includes(b.replace(/\s/g, '')) && (pw || sens.length)) { add(.5, 'Imitates ' + b + ' but is hosted elsewhere'); break; }
  const t = E.analyzeText(text.slice(0, 1500)); if (t.score >= 60) add(.3, 'Page text uses known scam pressure tactics');
  return { score: Math.round(s * 100), reasons, title, forms: forms.length, password: pw };
}
async function doh(name, type, fetchImpl) { try { const r = await fetchImpl('https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(name) + '&type=' + type, { headers: { accept: 'application/dns-json' } }); const j = await r.json(); return j.Status === 0 ? (j.Answer || []) : null; } catch (e) { return null; } }
async function domainIntel(host, { fetchImpl = globalThis.fetch } = {}) {
  const reg = E.regDomain(host), out = { host, reg, reasons: [], score: 0 }; let s = 0; const add = (w, t) => { s = 1 - (1 - s) * (1 - w); out.reasons.push(t); };
  const [a, mx] = await Promise.all([doh(host, 'A', fetchImpl), doh(reg, 'MX', fetchImpl)]); out.live = a === null ? null : a.length > 0; out.mail = mx === null ? null : mx.length > 0;
  try { const r = await fetchImpl('https://rdap.org/domain/' + encodeURIComponent(reg), { headers: { accept: 'application/rdap+json' } }); if (r.ok) { const j = await r.json(), ev = (j.events || []).find(e => e.eventAction === 'registration'); if (ev) { out.ageDays = Math.max(0, Math.floor((Date.now() - new Date(ev.eventDate)) / 864e5)); if (out.ageDays < 7) add(.5, 'Registered only ' + out.ageDays + ' days ago'); else if (out.ageDays < 30) add(.35, 'Registered ' + out.ageDays + ' days ago'); else if (out.ageDays < 120) add(.12, 'Registered ' + out.ageDays + ' days ago'); } } } catch (e) {}
  if (out.live === false) add(.1, 'Does not currently point to a website'); out.score = Math.round(s * 100); return out;
}
module.exports = { fetchPage, analyzeHtml, domainIntel, safeUrl };
