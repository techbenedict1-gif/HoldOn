'use strict';
/* Threat-intel providers. Each returns {provider,status,checkedAt,verdict?,detail?,attribution}. status: ok | not_configured | disabled | unavailable | error.
   Nothing is ever fabricated: no key / no network => honest status, and the risk engine treats "unknown" as unknown. Results cached with TTL. Keys come from env only.
   OpenPhish feed is non-commercial => disabled by default (owner decision: no NC data). RDAP + DoH need no key. */
const cache = new Map(); const TTL = 6 * 3600e3;
async function jfetch(url, opt = {}, timeout = 4000) { const ac = new AbortController(); const t = setTimeout(() => ac.abort(), timeout); try { const r = await (opt.fetchImpl || fetch)(url, { ...opt, signal: ac.signal }); if (!r.ok) { const e = new Error('http_' + r.status); e.status = r.status; throw e; } return await r.json(); } finally { clearTimeout(t); } }
const base = (provider, attribution) => ({ provider, attribution, checkedAt: new Date().toISOString() });
const P = {
  safebrowsing: { attribution: 'Google Safe Browsing (key required; non-commercial/free-tier terms apply)', env: 'GSB_API_KEY', async run(c, env) {
    const body = { client: { clientId: 'holdon', clientVersion: '1' }, threatInfo: { threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE'], platformTypes: ['ANY_PLATFORM'], threatEntryTypes: ['URL'], threatEntries: [{ url: c.url }] } };
    const j = await jfetch('https://safebrowsing.googleapis.com/v4/threatMatches:find?key=' + env.GSB_API_KEY, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), fetchImpl: c.fetchImpl }); return { verdict: j.matches && j.matches.length ? 'listed' : 'not_listed', detail: (j.matches || []).map(m => m.threatType) }; } },
  urlhaus: { attribution: 'abuse.ch URLhaus (free Auth-Key required; CC0)', env: 'URLHAUS_AUTH_KEY', async run(c, env) {
    const j = await jfetch('https://urlhaus-api.abuse.ch/v1/url/', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'Auth-Key': env.URLHAUS_AUTH_KEY }, body: 'url=' + encodeURIComponent(c.url), fetchImpl: c.fetchImpl }); return { verdict: j.query_status === 'ok' ? 'listed' : 'not_listed', detail: j.threat || j.url_status || null }; } },
  phishtank: { attribution: 'PhishTank (app key recommended; verified submissions only)', env: 'PHISHTANK_APP_KEY', optionalKey: true, async run(c, env) {
    const j = await jfetch('https://checkurl.phishtank.com/checkurl/', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'phishtank/holdon' }, body: 'format=json&url=' + encodeURIComponent(Buffer.from(c.url).toString('base64')) + (env.PHISHTANK_APP_KEY ? '&app_key=' + env.PHISHTANK_APP_KEY : ''), fetchImpl: c.fetchImpl }); const r = j.results || {}; return { verdict: r.in_database ? (r.valid ? 'listed_verified' : 'listed_unverified') : 'not_listed' }; } },
  virustotal: { attribution: 'VirusTotal (key required; free tier is non-commercial)', env: 'VT_API_KEY', async run(c, env) {
    const id = Buffer.from(c.url).toString('base64url'); const j = await jfetch('https://www.virustotal.com/api/v3/urls/' + id, { headers: { 'x-apikey': env.VT_API_KEY }, fetchImpl: c.fetchImpl }); const s = (j.data && j.data.attributes && j.data.attributes.last_analysis_stats) || {}; return { verdict: (s.malicious || 0) >= 2 ? 'listed' : (s.malicious || s.suspicious) ? 'weak_listing' : 'not_listed', detail: s }; } },
  rdap: { attribution: 'RDAP via rdap.org (public)', env: null, async run(c) {
    const j = await jfetch('https://rdap.org/domain/' + c.registrable, { fetchImpl: c.fetchImpl }); const ev = (j.events || []).find(e => e.eventAction === 'registration'); const created = ev && ev.eventDate; return { verdict: 'info', detail: { created, ageDays: created ? Math.floor((Date.now() - Date.parse(created)) / 864e5) : null, registrar: ((j.entities || []).find(e => (e.roles || []).includes('registrar')) || {}).handle || null } }; } },
  doh: { attribution: 'Cloudflare DNS-over-HTTPS (public)', env: null, async run(c) {
    const get = async t => (await jfetch(`https://cloudflare-dns.com/dns-query?name=${c.host}&type=${t}`, { headers: { accept: 'application/dns-json' }, fetchImpl: c.fetchImpl })).Answer || []; const [a, mx] = await Promise.all([get('A'), get('MX')]); return { verdict: 'info', detail: { a: a.length, mx: mx.length } }; } },
  crtsh: { attribution: 'crt.sh certificate transparency log search (public, no key)', env: null, async run(c) {
    const j = await jfetch('https://crt.sh/?output=json&q=' + encodeURIComponent(c.registrable), { fetchImpl: c.fetchImpl }, 9000); const dates = (Array.isArray(j) ? j : []).map(x => Date.parse(x.not_before)).filter(Number.isFinite).sort((a, b) => a - b);
    return { verdict: 'info', detail: { certificates: dates.length, firstSeen: dates.length ? new Date(dates[0]).toISOString().slice(0, 10) : null, firstCertAgeDays: dates.length ? Math.floor((Date.now() - dates[0]) / 864e5) : null } }; } },
  wayback: { attribution: 'Internet Archive Wayback Machine availability API (public, no key)', env: null, async run(c) {
    const j = await jfetch('https://archive.org/wayback/available?url=' + encodeURIComponent(c.registrable), { fetchImpl: c.fetchImpl }); const s = j.archived_snapshots && j.archived_snapshots.closest; return { verdict: 'info', detail: { archived: !!(s && s.available), closestSnapshot: s ? s.timestamp : null } }; } },
  openphish: { attribution: 'OpenPhish community feed is NON-COMMERCIAL; disabled (HoldOn may be offered commercially)', env: null, disabledByPolicy: true },
};
async function lookup(c, { env = process.env, only, now = Date.now } = {}) {
  const out = [];
  for (const [name, p] of Object.entries(P)) {
    if (only && !only.includes(name)) continue; const b = base(name, p.attribution);
    if (p.disabledByPolicy) { out.push({ ...b, status: 'disabled' }); continue; }
    if (p.env && !p.optionalKey && !env[p.env]) { out.push({ ...b, status: 'not_configured' }); continue; }
    const key = name + '|' + (['rdap', 'doh', 'crtsh', 'wayback'].includes(name) ? c.registrable : c.url); const hit = cache.get(key); if (hit && now() - hit.t < TTL) { out.push({ ...hit.v, cached: true }); continue; }
    try { const r = await p.run(c, env); const v = { ...b, status: 'ok', ...r }; cache.set(key, { t: now(), v }); out.push(v); } catch (e) { out.push({ ...b, status: e.name === 'AbortError' ? 'unavailable' : (e.status ? 'error' : 'unavailable'), detail: String(e.message).slice(0, 80) }); }
  }
  return out;
}
module.exports = { lookup, clearCache: () => cache.clear(), PROVIDERS: Object.keys(P) };
