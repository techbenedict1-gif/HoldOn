'use strict';
/* Brand / identity impersonation. Evidence = domain/name relationships (similarity to an OFFICIAL domain we hold, lookalike chars, brand-as-subdomain/path, brand text on a non-official host).
   Visual resemblance alone is NEVER used to accuse. The registry is a small starter set of well-known official domains; extending it is data, not code. Missing brand => "unknown", not "safe". */
const BRANDS = {
  paypal: ['paypal.com', 'paypal.me'], gtbank: ['gtbank.com', 'gtco.com', 'gtbankplc.com'], zenith: ['zenithbank.com'], accessbank: ['accessbankplc.com'], firstbank: ['firstbanknigeria.com', 'firstbankgroup.com'], uba: ['ubagroup.com'],
  opay: ['opay.ng', 'opayweb.com', 'opaycheckout.com'], palmpay: ['palmpay.com'], kuda: ['kuda.com'], moniepoint: ['moniepoint.com'], flutterwave: ['flutterwave.com'], paystack: ['paystack.com'],
  mtn: ['mtn.com', 'mtn.ng', 'mtnonline.com'], dhl: ['dhl.com'], fedex: ['fedex.com'], ups: ['ups.com'], amazon: ['amazon.com', 'amazon.co.uk', 'amazon.in', 'amzn.to'], apple: ['apple.com', 'icloud.com'], microsoft: ['microsoft.com', 'live.com', 'office.com', 'microsoftonline.com', 'outlook.com'],
  google: ['google.com', 'gmail.com', 'youtube.com', 'goo.gl'], facebook: ['facebook.com', 'fb.com', 'instagram.com', 'meta.com', 'whatsapp.com', 'wa.me'], netflix: ['netflix.com'], binance: ['binance.com'], coinbase: ['coinbase.com'], metamask: ['metamask.io'], trustwallet: ['trustwallet.com'],
  jumia: ['jumia.com.ng', 'jumia.com'], waec: ['waecdirect.org', 'waecnigeria.org'], jamb: ['jamb.gov.ng'], cbn: ['cbn.gov.ng'], firs: ['firs.gov.ng'], irs: ['irs.gov'], hmrc: ['gov.uk'], usps: ['usps.com'],
};
const ALIAS = { gtb: 'gtbank', gtco: 'gtbank', 'gt bank': 'gtbank', 'access bank': 'accessbank', accessbank: 'accessbank', 'first bank': 'firstbank', firstbank: 'firstbank', 'trust wallet': 'trustwallet', trustwallet: 'trustwallet', zenithbank: 'zenith' };
const HOMO = { '0': 'o', '1': 'l', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '$': 's', '@': 'a', 'vv': 'w', 'rn': 'm', 'cl': 'd', 'ı': 'i', 'і': 'i', 'о': 'o', 'а': 'a', 'е': 'e', 'р': 'p', 'с': 'c', 'ѕ': 's', 'ј': 'j', 'ԁ': 'd', 'ɡ': 'g', 'ο': 'o', 'ν': 'v' };
function skeleton(s) { s = String(s).toLowerCase().normalize('NFKC'); for (const [k, v] of Object.entries(HOMO)) if (k.length > 1) s = s.split(k).join(v); return [...s].map(ch => HOMO[ch] || ch).join('').replace(/[-_.]/g, ''); }
function lev(a, b) { const m = a.length, n = b.length; if (Math.abs(m - n) > 3) return 9; const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++)for (let j = 1; j <= n; j++)d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
const isOfficial = (host, doms) => doms.some(d => host === d || host.endsWith('.' + d));
/** claims: brand names found in page text/title. Returns {assessments:[{brand,level,evidence[],official}], strongest} */
function assess(host, registrable, claims = [], pathStr = '') {
  const out = []; host = host.toLowerCase(); const label = registrable.split('.')[0]; const sk = skeleton(label), skHost = skeleton(host);
  const claimed = new Set(claims.map(c => ALIAS[c.toLowerCase()] || c.toLowerCase().replace(/\s+/g, '')));
  for (const [b, doms] of Object.entries(BRANDS)) {
    if (isOfficial(host, doms)) { out.push({ brand: b, level: 'official_domain', evidence: ['host matches a known official domain for ' + b], official: true }); continue; }
    const ev = []; let level = null; const bs = skeleton(b);
    if (sk === bs && label !== b) { ev.push(`domain label "${label}" is a lookalike-character form of "${b}"`); level = 'strong'; }
    else if (lev(sk, bs) === 1 && bs.length >= 5) { ev.push(`domain label "${label}" is one edit away from "${b}"`); level = 'strong'; }
    else if (sk.includes(bs) && bs.length >= 4 && sk !== bs) { ev.push(`brand name "${b}" embedded in unrelated domain "${registrable}"`); level = 'possible'; }
    if (host.split('.').slice(0, -2).join('.').includes(b) && !isOfficial(registrable, doms)) { ev.push(`"${b}" appears as a subdomain of unrelated domain ${registrable}`); level = level === 'strong' ? 'strong' : 'possible'; }
    if (new RegExp('(^|/)' + b + '(/|\\b)', 'i').test(pathStr) && !isOfficial(host, doms)) ev.push(`"${b}" appears in the URL path of an unrelated domain`);
    if (claimed.has(b) && !isOfficial(host, doms)) { ev.push(`page text mentions ${b} but the host is not an official ${b} domain (a mention alone is weak: many legit pages mention brands)`); if (!level) level = 'weak'; }
    if (ev.length) out.push({ brand: b, level, evidence: ev, official: false, officialDomains: doms });
  }
  const rank = { strong: 3, possible: 2, weak: 1 }; out.sort((a, b) => (rank[b.level] || 0) - (rank[a.level] || 0));
  return { assessments: out.filter(a => a.level || a.official), strongest: out.find(a => !a.official) || null, officialMatch: out.find(a => a.official) || null };
}
module.exports = { assess, skeleton, lev, BRANDS };
