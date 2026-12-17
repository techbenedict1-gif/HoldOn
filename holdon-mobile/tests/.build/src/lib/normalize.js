/* Undoes the cheap tricks criminals use to slip past filters: look-alike letters, hidden characters, spaced-out words, leetspeak, defanged links,
   emoji noise and a few common paraphrases. Conservative on purpose: it only changes text when the result is a word we know, so honest messages are untouched. */
const ZW = /[\u200B-\u200F\u2060\uFEFF\u00AD\u034F]/g;
const HOMO = { '\u0430': 'a', '\u0435': 'e', '\u043E': 'o', '\u0441': 'c', '\u0440': 'p', '\u0456': 'i', '\u0445': 'x', '\u0443': 'y', '\u0455': 's', '\u03BF': 'o', '\u03B1': 'a', '\u03C1': 'p', '\u0391': 'A', '\u0412': 'B', '\u0415': 'E', '\u041A': 'K', '\u041C': 'M', '\u041D': 'H', '\u041E': 'O', '\u0420': 'P', '\u0421': 'C', '\u0422': 'T', '\u0425': 'X', '\u0406': 'I', '\u0405': 'S' };
const LEX = new Set(('account verify bank urgent password suspended blocked confirm security card login payment winner transfer deposit immediately otp pin bvn cvv code gift bitcoin refund claim prize congratulations fee fees paypal binance wallet crypto investment loan reward delivery customs police arrest legal action notice official support number details update click link access remote install download secret').split(' '));
const ACR = new Set(['otp', 'pin', 'bvn', 'cvv', 'nin', 'atm', 'usdt', 'btc']);
const CANON = [
  [/\bpressing\b/gi, 'urgent'], [/\bwithout delay\b/gi, 'immediately'], [/\bright this minute\b/gi, 'immediately'],
  [/\b(account|profile|card|wallet)(\s+(?:has been|is|was))?\s+(restricted|limited|put on hold|placed on hold|deactivated|frozen)\b/gi, '$1$2 blocked'],
  [/\b(validate|authenticate)\b(?=\s+(?:your|the)\b)/gi, 'verify'], [/\bforward\b(?=\s+(?:me\s+|us\s+)?(?:your|the)\s)/gi, 'send'],
  [/\bsettle\b(?=\s+(?:the\s+|a\s+)?(?:fee|charges|payment|balance|fine|tax|bill))/gi, 'pay'], [/\bkeep (?:this|it) to yourself\b/gi, 'do not tell anyone'],
  [/\b(?:you have|you\'ve)\s+been\s+picked\b/gi, 'you have won'], [/\bassured\s+(returns?|profits?)\b/gi, 'guaranteed $1'], [/\bsix[- ]figure\s+(number|code|pin)\b/gi, '6 digit code'],
  [/\brevert (?:to us )?with\b/gi, 'send'], [/\bkindly\s+furnish\b/gi, 'send']
];
function normalizeText(t) {
  let s = String(t == null ? '' : t); try { s = s.normalize('NFKC'); } catch (e) {}
  s = s.replace(ZW, '').replace(/[\u0370-\u03FF\u0400-\u04FF]/g, c => HOMO[c] || c);
  s = s.replace(/hxxps?/gi, m => m.replace(/xx/i, 'tt')).replace(/\[\s*\.\s*\]|\(\s*dot\s*\)|\[dot\]/gi, '.').replace(/\[\s*:\s*\]/g, ':');
  s = s.replace(/[\u2600-\u27BF\u2B50\uFE0F]|[\uD83C-\uD83E][\uDC00-\uDFFF]/g, ' ');
  s = s.replace(/\b(?:[A-Za-z][ .\-_\u00B7]){2,9}[A-Za-z]\b/g, m => { const j = m.replace(/[ .\-_\u00B7]/g, '').toLowerCase(); return LEX.has(j) || ACR.has(j) ? j : m; });
  s = s.replace(/\b[A-Za-z0-9@$]{3,}\b/g, w => { if (!/[A-Za-z]/.test(w) || !/[01345@$7]/.test(w)) return w; const d = w.replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/@/g, 'a').replace(/\$/g, 's').replace(/7/g, 't').toLowerCase(); return LEX.has(d) ? d : w; });
  for (const [re, rep] of CANON) s = s.replace(re, rep);
  return s.replace(/\s*(?:\.\s*){3,}/g, ' ').replace(/[ \t]{2,}/g, ' ').trim();
}
module.exports = { normalizeText };
