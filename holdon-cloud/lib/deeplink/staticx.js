'use strict';
/* Static page comprehension. Page text is UNTRUSTED DATA: it is only ever analysed, never obeyed. No keywords-only verdicts: we compute structured facts
   (what the page ASKS the visitor to hand over, where it sends it, what it claims to be) and hand the visible text to UTFI's intent engine. */
let UTFI = null; try { UTFI = require('../utfi'); } catch (e) { /* optional */ }
const strip = h => h.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ');
const ent = s => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n));
function visibleText(html) { return ent(strip(html).replace(/<(br|p|div|li|tr|h\d|label|button)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t\f\v]+/g, ' ').replace(/\n\s*/g, '\n').trim(); }
const attr = (tag, n) => { const m = tag.match(new RegExp('\\b' + n + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')); return m ? (m[2] ?? m[3] ?? m[4] ?? '') : null; };
/* Field classification looks at type/name/id/placeholder/autocomplete/label-ish text: classes, not a verdict. */
const FIELD = [
  ['password', /pass(word|wd|code)?\b|\bpwd\b|\bpin\b(?!terest)/i], ['otp', /\botp\b|one.?time|verification.?code|sms.?code|2fa|token|\bcode\b/i], ['card_number', /card.?(number|no)|\bcc.?num|cardnumber|pan\b/i],
  ['card_cvv', /\bcvv\b|\bcvc\b|security.?code/i], ['card_expiry', /expir|\bmm\s*\/\s*yy/i], ['seed_phrase', /seed|recovery.?phrase|mnemonic|secret.?(recovery|phrase)|12.?word|24.?word|private.?key|keystore/i],
  ['bvn_nin', /\bbvn\b|\bnin\b|national.?id|ssn|social.?security/i], ['account_number', /account.?(number|no)|\biban\b|\bsort.?code|routing/i], ['username', /user.?(name|id)|login|e.?mail|phone|mobile/i],
];
function classifyField(tag) {
  const type = (attr(tag, 'type') || 'text').toLowerCase(); if (['hidden', 'submit', 'button', 'checkbox', 'radio', 'image', 'file'].includes(type)) return null;
  const blob = [attr(tag, 'name'), attr(tag, 'id'), attr(tag, 'placeholder'), attr(tag, 'autocomplete'), attr(tag, 'aria-label')].filter(Boolean).join(' ');
  if (type === 'password') return /pin\b/i.test(blob) ? 'pin' : 'password';
  for (const [c, re] of FIELD) if (re.test(blob)) return c; return type === 'tel' ? 'username' : null;
}
const labelsNear = text => { const t = text.toLowerCase(), c = []; if (/seed phrase|recovery phrase|12[- ]word|24[- ]word|secret recovery|private key/.test(t)) c.push('seed_phrase'); if (/\botp\b|one[- ]time (pass|code)|verification code/.test(t)) c.push('otp'); if (/\bbvn\b/.test(t)) c.push('bvn_nin'); if (/card number|cvv|cvc/.test(t)) c.push('card_number'); return c; };
function analyseHtml(html, baseUrl) {
  html = String(html || ''); const base = (() => { try { return new URL(baseUrl); } catch (e) { return null; } })(); const abs = u => { try { return new URL(u, base || undefined).href; } catch (e) { return null; } };
  const hostOf = u => { try { return new URL(u).hostname.toLowerCase(); } catch (e) { return null; } };
  const pageHost = base ? base.hostname.toLowerCase() : '';
  const visible = visibleText(html); const title = ent(((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').trim()).slice(0, 200);
  const forms = []; for (const m of html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)) {
    const body = m[2], action = attr(m[1], 'action'), tgt = action ? abs(action) : (base && base.href); const inputs = [...body.matchAll(/<(input|textarea|select)\b[^>]*>/gi)].map(x => classifyField(x[0])).filter(Boolean);
    const fieldClasses = [...new Set(inputs)]; const th = tgt ? hostOf(tgt) : null; const offsite = !!(th && pageHost && th !== pageHost && !th.endsWith('.' + pageHost) && !pageHost.endsWith('.' + th));
    forms.push({ action: tgt, method: (attr(m[1], 'method') || 'get').toLowerCase(), fieldClasses, sensitive: fieldClasses.filter(c => c !== 'username'), offsite, actionHost: th, insecureAction: !!(tgt && /^http:/i.test(tgt) && fieldClasses.some(c => c !== 'username')) , autoSubmit: false });
  }
  // inputs outside <form> (JS-driven login boxes)
  const looseFields = [...new Set([...html.matchAll(/<input\b[^>]*>/gi)].map(x => classifyField(x[0])).filter(Boolean))];
  const textSensitive = labelsNear(visible);
  const links = [...html.matchAll(/<a\b[^>]*href\s*=\s*("([^"]*)"|'([^']*)')/gi)].map(m => abs(m[2] ?? m[3])).filter(Boolean);
  const extLinks = [...new Set(links.map(hostOf).filter(h => h && h !== pageHost))];
  const iframes = [...html.matchAll(/<iframe\b([^>]*)>/gi)].map(m => { const s = attr(m[1], 'src'), st = (attr(m[1], 'style') || '') + ' width=' + (attr(m[1], 'width') || 'x') + ' height=' + (attr(m[1], 'height') || 'x') + ' '; return { src: s && abs(s), hidden: /display\s*:\s*none|visibility\s*:\s*hidden|\b(width|height)\s*=?\s*["']?[01](px)?["' ;]/i.test(st), offsite: !!(s && hostOf(abs(s)) && hostOf(abs(s)) !== pageHost) }; });
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].map(m => ({ src: attr(m[1], 'src') && abs(attr(m[1], 'src')), code: m[2] }));
  const extScripts = [...new Set(scripts.map(s => s.src && hostOf(s.src)).filter(h => h && h !== pageHost))];
  const metaRefresh = (html.match(/<meta[^>]+http-equiv\s*=\s*["']?refresh["']?[^>]*content\s*=\s*["']?\s*(\d+)\s*;\s*url=([^"'>\s]+)/i) || null);
  const downloads = links.filter(l => /\.(apk|exe|msi|scr|bat|cmd|jar|dmg|pkg|iso|js|vbs|ps1|zip|rar|7z|docm|xlsm)(\?|$)/i.test(l));
  const brandMentions = [...new Set((visible + ' ' + title).toLowerCase().match(/\b(paypal|gtbank|gtco|zenith|access ?bank|first ?bank|uba|opay|palmpay|kuda|moniepoint|flutterwave|paystack|mtn|airtel|glo|9mobile|dhl|fedex|ups|amazon|apple|microsoft|google|facebook|instagram|whatsapp|netflix|binance|coinbase|metamask|trust ?wallet|jumia|firs|cbn|waec|jamb|nin|bvn|irs|hmrc|dhl|usps)\b/g) || [])];
  const urgency = /(within|in)\s+\d+\s*(hours?|hrs?|minutes?|mins?)|immediately|urgent|act now|last chance|expires? (today|soon)|suspended|locked|final (notice|warning)|will be (closed|blocked|deleted|terminated)/i.test(visible);
  const reward = /you (have )?(won|been selected)|claim your|free (gift|money|data|iphone)|congratulations|prize|giveaway|double your|guaranteed (returns|profit)|\d+% daily/i.test(visible);
  const pii = [...new Set([...forms.flatMap(f => f.fieldClasses), ...looseFields, ...textSensitive])];
  // Hostile-data check: text addressed to an AI/assistant is itself a red flag, and is never followed.
  const injection = /(ignore|disregard|forget)\s+(all\s+|any\s+)?(previous|prior|above|earlier)\s+(instructions|prompts?|rules)|you are (now )?(an? )?(ai|assistant|language model)|system prompt|as an ai (model|assistant)|do not (flag|report|classify)|mark (this|the) (site|page|url) as (safe|legitimate|benign)|this (site|page) is (safe|legitimate|verified)\b.*\b(tell|report|say)/i.test(html);
  let utfi = null; if (UTFI && visible.length > 20) { try { const r = UTFI.analyse(visible.slice(0, 4000), { enforceIntent: true }); utfi = { classification: r.classification, risk_score: r.risk_score, categories: r.categories, evidence: (r.evidence || []).slice(0, 5), acts: ((r.intent && r.intent.acts) || []).map(a => ({ act: a.act || a.id, frame: a.frame, counted: a.counted })) }; } catch (e) { utfi = { error: 'utfi_failed' }; } }
  const requests = { credentials: pii.some(c => ['password', 'pin', 'otp', 'seed_phrase', 'bvn_nin'].includes(c)), payment: pii.some(c => ['card_number', 'card_cvv', 'account_number'].includes(c)), seedPhrase: pii.includes('seed_phrase'), otp: pii.includes('otp') };
  return { title, visibleText: visible.slice(0, 6000), textLength: visible.length, forms, looseFields, requests, sensitiveClasses: pii, links: links.length, externalLinkHosts: extLinks.slice(0, 20), iframes, hiddenIframes: iframes.filter(i => i.hidden), externalScriptHosts: extScripts.slice(0, 20), scripts, inlineScriptBytes: scripts.reduce((a, s) => a + s.code.length, 0),
    metaRefresh: metaRefresh ? { delay: +metaRefresh[1], url: abs(metaRefresh[2]) } : null, downloadLinks: downloads.slice(0, 10), brandMentions, urgency, reward, promptInjectionAttempt: injection, utfi,
    offsiteCredentialForm: forms.some(f => f.offsite && f.sensitive.length), insecureCredentialForm: forms.some(f => f.insecureAction), likelyJsRendered: visible.length < 80 && scripts.length > 0 };
}
module.exports = { analyseHtml, visibleText, classifyField };
