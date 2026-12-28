'use strict';
/* Source authentication. Classification is contextual and EXPLAINED (a list of factors), never a magic number. Neither HTTPS, polish, a logo, nor search rank is ever a factor for authenticity.
   Official status requires the host to be on an official-domain list we hold (brand registry or government/education suffix rules) or on a registry the caller supplies from a trusted institutional source.
   Lists below are STARTER lists, declared as such; unknown => 'unknown', never 'safe'. */
const brand = require('../deeplink/brand'); const urlx = require('../deeplink/urlx');
const NEWS = new Set(['reuters.com', 'apnews.com', 'bbc.com', 'bbc.co.uk', 'theguardian.com', 'punchng.com', 'premiumtimesng.com', 'thecable.ng', 'channelstv.com', 'guardian.ng', 'vanguardngr.com', 'businessday.ng', 'nation.africa', 'aljazeera.com', 'nytimes.com', 'ft.com']);
const FACTCHECK = new Set(['dubawa.org', 'africacheck.org', 'snopes.com', 'factcheck.org', 'fullfact.org', 'politifact.com', 'factcheckhub.com']);
const SOCIAL = new Set(['facebook.com', 'x.com', 'twitter.com', 'instagram.com', 'tiktok.com', 'youtube.com', 'linkedin.com', 'telegram.me', 't.me', 'whatsapp.com', 'reddit.com', 'threads.net', 'chat.whatsapp.com']);
const UGC = new Set(['medium.com', 'blogspot.com', 'wordpress.com', 'substack.com', 'quora.com', 'nairaland.com', 'github.io', 'wixsite.com', 'weebly.com', 'sites.google.com', 'pastebin.com']);
const THREATDB = new Set(['urlhaus.abuse.ch', 'phishtank.org', 'virustotal.com', 'scamadviser.com', 'nobsagency.com']);
const INSTITUTIONAL = /\.(gov|edu)(\.[a-z]{2})?$|\.gov\.ng$|\.edu\.ng$|\.mil$|\.int$/i;
/** classify(url,{officialRegistry, claimedOrg}) -> {class, official, factors[], limits[]} */
function classify(url, { officialRegistry = {}, claimedOrg = null, tls = null, finalHostDiffers = false } = {}) {
  const n = urlx.normalise(url); if (!n.ok) return { class: 'unknown', official: false, factors: ['URL could not be parsed'], limits: [] };
  const h = n.host, reg = n.registrable, f = [], limits = ['HTTPS, design quality, logos and search rank were NOT used as evidence of authenticity']; let cls = 'unknown', official = false;
  const reg2 = { ...Object.fromEntries(Object.entries(brand.BRANDS).map(([k, v]) => [k, v])), ...officialRegistry }; const onReg = Object.entries(reg2).find(([, d]) => d.some(x => h === x || h.endsWith('.' + x)));
  if (onReg) { cls = 'official_domain'; official = true; f.push(`host is on the official-domain list for "${onReg[0]}" (starter registry: ${Object.keys(officialRegistry).includes(onReg[0]) ? 'caller-supplied from institutional source' : 'built-in'})`); }
  else if (INSTITUTIONAL.test(h)) { cls = 'institutional_publication'; f.push('government/education suffix (' + h.split('.').slice(-2).join('.') + ') - institutional by registry rules; the specific body is not verified'); }
  else if ([...NEWS].some(d => h === d || h.endsWith('.' + d))) { cls = 'news_publisher'; f.push('listed established news publisher (starter list)'); }
  else if ([...FACTCHECK].some(d => h === d || h.endsWith('.' + d))) { cls = 'fact_checker'; f.push('listed independent fact-checking organisation (starter list)'); }
  else if ([...SOCIAL].some(d => h === d || h.endsWith('.' + d))) { cls = 'social_media'; f.push('social platform: content is by an unverified account unless it is the verified official account of the organisation (not checked here)'); }
  else if ([...UGC].some(d => h === d || h.endsWith('.' + d))) { cls = 'user_generated'; f.push('user-generated hosting platform'); }
  else if ([...THREATDB].some(d => h === d || h.endsWith('.' + d))) { cls = 'third_party_report'; f.push('threat-intelligence / scam-report site (third-party report)'); }
  // impersonation evidence (only domain-relationship evidence; never visual)
  const b = brand.assess(h, reg, claimedOrg ? [claimedOrg] : [], n.path); if (!official && b.strongest && ['strong', 'possible'].includes(b.strongest.level)) { cls = 'suspected_impersonation'; f.push(...b.strongest.evidence); }
  if (n.flags.includes('userinfo_in_url') || n.flags.includes('ip_literal_host')) { cls = cls === 'official_domain' ? cls : 'suspected_impersonation'; f.push('URL structure used to disguise the real host'); }
  if (tls && tls.authError) f.push('TLS certificate did not validate: ' + tls.authError); if (finalHostDiffers) f.push('redirected to a different host than requested');
  if (cls === 'unknown') f.push('host is not on any list we hold: unknown, which is neither suspicious nor trustworthy by itself');
  return { class: cls, official, host: h, registrable: reg, factors: f, limits, authority_rank: { official_domain: 5, institutional_publication: 4, fact_checker: 4, news_publisher: 3, third_party_report: 2, social_media: 1, user_generated: 1, unknown: 1, suspected_impersonation: 0 }[cls] };
}
module.exports = { classify };
