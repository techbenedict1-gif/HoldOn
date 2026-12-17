/** Free, keyless online helpers: Cloudflare DNS-over-HTTPS (does a domain exist?) and RDAP (when was it registered?). All best-effort. */
const HOMO = { a: ['4', '@'], e: ['3'], i: ['1', 'l'], l: ['1', 'i'], o: ['0'], s: ['5'], g: ['q'], m: ['rn'], w: ['vv'], b: ['6'] };
const cleanDomain = s => String(s || '').toLowerCase().trim().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[\/?#]/)[0];

/** Typosquats and lookalikes of a domain: omissions, swaps, look-alike characters, hyphens, scam keywords, other endings. */
function lookalikes(input) {
  const d = cleanDomain(input); const i = d.indexOf('.'); if (i < 1) return [];
  const name = d.slice(0, i), tld = d.slice(i + 1); const out = new Set();
  for (let k = 0; k < name.length; k++) {
    out.add(name.slice(0, k) + name.slice(k + 1));
    out.add(name.slice(0, k) + name[k] + name.slice(k));
    if (k < name.length - 1) out.add(name.slice(0, k) + name[k + 1] + name[k] + name.slice(k + 2));
    (HOMO[name[k]] || []).forEach(r => out.add(name.slice(0, k) + r + name.slice(k + 1)));
  }
  for (let k = 1; k < name.length; k++) out.add(name.slice(0, k) + '-' + name.slice(k));
  ['secure', 'login', 'support', 'verify', 'pay', 'online', 'app'].forEach(w => { out.add(name + '-' + w); out.add(name + w); });
  const res = [...out].filter(n => n && n !== name && /^[a-z0-9-]+$/.test(n) && !n.startsWith('-') && !n.endsWith('-')).map(n => n + '.' + tld);
  ['com', 'net', 'org', 'co', 'ng', 'info', 'xyz', 'top', 'online'].filter(t => t !== tld).forEach(t => res.push(name + '.' + t));
  return [...new Set(res)].slice(0, 60);
}
async function resolves(domain) {
  try {
    const r = await fetch('https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(domain) + '&type=A', { headers: { accept: 'application/dns-json' } });
    const j = await r.json(); return j.Status === 0 && Array.isArray(j.Answer) && j.Answer.length > 0;
  } catch (e) { return null; }
}
async function ageDays(domain) {
  try {
    const r = await fetch('https://rdap.org/domain/' + encodeURIComponent(domain), { headers: { accept: 'application/rdap+json' } });
    if (!r.ok) return null; const j = await r.json();
    const ev = (j.events || []).find(e => e.eventAction === 'registration'); if (!ev) return null;
    return Math.max(0, Math.floor((Date.now() - new Date(ev.eventDate).getTime()) / 864e5));
  } catch (e) { return null; }
}
/** Runs async fn over items with limited concurrency. */
async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

module.exports.lookalikes = lookalikes;
module.exports.resolves = resolves;
module.exports.ageDays = ageDays;
module.exports.pool = pool;
module.exports.cleanDomain = cleanDomain;
module.exports.__esModule = true;
