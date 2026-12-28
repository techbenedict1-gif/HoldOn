'use strict';
/* Static JS analysis (never executes anything). Every finding carries a reason and a weight class; obfuscation / anti-bot alone is NOT proof of malice (many legit sites minify, fingerprint, or sit behind Cloudflare). */
function analyseJs(codes, { pageHost } = {}) {
  const src = codes.filter(Boolean).join('\n;\n').slice(0, 800000); const F = []; const add = (id, reason, cls, n = 1) => F.push({ id, reason, class: cls, count: n });
  const c = re => (src.match(re) || []).length; let n;
  if ((n = c(/\beval\s*\(/g))) add('eval', 'uses eval()', 'obfuscation', n);
  if ((n = c(/\bnew\s+Function\s*\(/g))) add('function_ctor', 'builds code with Function()', 'obfuscation', n);
  if ((n = c(/\batob\s*\(/g)) && c(/\b(eval|Function|document\.write)\b/g)) add('decode_then_exec', 'decodes base64 and executes/writes it', 'obfuscation', n);
  if ((n = c(/\\x[0-9a-f]{2}/gi)) > 40) add('hex_escapes', 'heavy \\x escape strings', 'obfuscation', n);
  if ((n = c(/_0x[0-9a-f]{4,6}/g)) > 10) add('obfuscator_io', 'identifier pattern typical of javascript-obfuscator', 'obfuscation', n);
  if ((n = c(/String\.fromCharCode\s*\(/g)) > 3) add('fromcharcode', 'builds strings from char codes', 'obfuscation', n);
  if ((n = c(/unescape\s*\(|decodeURIComponent\s*\(\s*escape/g))) add('unescape', 'unescape-based decoding', 'obfuscation', n);
  if (/(^|[^\w])(.)\2{0}[a-zA-Z$_]{1,2}\[['"]\\x/.test(src)) add('bracket_hex_calls', 'hex-named property calls', 'obfuscation');
  const lines = src.split('\n'); if (lines.some(l => l.length > 20000) && c(/[;{}]/g) > 50) add('minified_blob', 'very long single-line code (minified or packed)', 'minified');
  if ((n = c(/(location\.(href|replace|assign)|window\.location|top\.location)\s*(=|\()/g))) add('js_redirect', 'navigates via JavaScript', 'redirect', n);
  if (/setTimeout\s*\([^)]*(location|window\.open)[^)]*,\s*(\d{4,})/s.test(src)) add('delayed_redirect', 'redirect scheduled after a delay (cloaking/anti-analysis pattern)', 'cloaking');
  if ((n = c(/document\.referrer/g)) && c(/location|redirect/g)) add('referrer_cloak', 'branches on document.referrer before redirecting', 'cloaking');
  if (/navigator\.userAgent[^;]{0,120}(bot|crawl|spider|headless|curl|python|wget)/i.test(src)) add('ua_cloak', 'checks the user-agent for bots/crawlers', 'cloaking');
  if ((n = c(/navigator\.webdriver|__playwright|__puppeteer|_phantom|callPhantom|selenium|HeadlessChrome/gi))) add('automation_detect', 'detects automation / headless browsers', 'anti_analysis', n);
  if ((n = c(/\bdebugger\b/g)) > 2 || /setInterval\s*\([^)]*debugger/.test(src)) add('debugger_trap', 'debugger statements (anti-devtools)', 'anti_analysis');
  if (/devtools|outerWidth\s*-\s*innerWidth/i.test(src) && /contextmenu|keydown/.test(src)) add('devtools_block', 'blocks inspection (right-click / devtools shortcuts)', 'anti_analysis');
  if ((n = c(/canvas[^;]{0,80}toDataURL|getContext\(['"](webgl|2d)['"]\)[\s\S]{0,200}getImageData|AudioContext|WEBGL_debug_renderer_info|navigator\.plugins|getBattery/g)) >= 2) add('fingerprinting', 'browser fingerprinting APIs (canvas/webgl/audio/plugins)', 'fingerprint', n);
  if (/(challenge-platform|cf-chl|turnstile|hcaptcha|recaptcha|datadome|perimeterx|px-captcha)/i.test(src)) add('bot_challenge', 'bot-protection / CAPTCHA integration (common on LEGIT sites; not evidence of malice)', 'bot_protection');
  if (/(addEventListener\(['"](keydown|keypress|keyup)['"]|onkeydown|onkeypress)/.test(src) && /(fetch|XMLHttpRequest|sendBeacon|new Image\(\)\.src|WebSocket)/.test(src) && /(\.key\b|keyCode|\.value)/.test(src)) add('keylogger_shape', 'key events combined with network send (possible keystroke capture)', 'exfiltration');
  if ((n = c(/navigator\.clipboard\.(writeText|readText)|execCommand\(['"]copy['"]\)|clipboardData/g))) add('clipboard', 'touches the clipboard (clipboard-hijack pattern, e.g. replaced wallet address)', 'clipboard', n);
  if (/(sendBeacon|fetch\(|XMLHttpRequest|\.open\(['"]POST['"])/.test(src) && /(password|passwd|otp|pin|cvv|card|seed|mnemonic)/i.test(src)) add('credential_exfil_shape', 'collects sensitive-sounding values and sends them over the network', 'exfiltration');
  if (/api\.telegram\.org\/bot[0-9]+:|discord(app)?\.com\/api\/webhooks|formspree\.io|getform\.io|emailjs|webhook\.site|requestbin|pipedream\.net/i.test(src)) add('exfil_channel', 'posts to a Telegram bot / Discord webhook / form-collector service (common phishing exfiltration channel)', 'exfiltration');
  if (/(window\.ethereum|ethereum\.request|eth_requestAccounts|solana|phantom|setApprovalForAll|approve\(|personal_sign|eth_sendTransaction|permit\()/i.test(src) && /(claim|airdrop|connect|verify|mint)/i.test(src)) add('wallet_drainer_shape', 'wallet-connect + approval/signature calls (wallet-drainer shape; verify with a human)', 'wallet');
  if ((n = c(/document\.write\s*\(/g)) > 3) add('document_write', 'writes page content via document.write', 'obfuscation', n);
  if (/\.(oncontextmenu|onselectstart)\s*=\s*(function\s*\(\)\s*\{\s*return false|null|false)/.test(src)) add('input_lock', 'disables selection/context menu', 'anti_analysis');
  if (/history\.(pushState|replaceState)[\s\S]{0,200}popstate|onbeforeunload\s*=/.test(src)) add('back_button_trap', 'traps back navigation / beforeunload', 'ux_abuse');
  if (/alert\s*\([^)]*(virus|infected|warning|call|toll)/i.test(src)) add('fake_alert', 'fake security alert dialog text', 'tech_support');
  const urls = [...new Set((src.match(/https?:\/\/[a-z0-9.-]+\.[a-z]{2,}/gi) || []).map(u => u.replace(/^https?:\/\//i, '').toLowerCase()))].filter(h => !pageHost || (h !== pageHost && !h.endsWith('.' + pageHost))).slice(0, 25);
  return { bytes: src.length, findings: F, externalHosts: urls, classes: [...new Set(F.map(f => f.class))] };
}
module.exports = { analyseJs };
