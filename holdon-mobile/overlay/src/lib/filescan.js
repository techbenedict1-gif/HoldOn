/* Static triage of a file, entirely on the device. It reads the file's real type from its bytes (not its name), looks inside archives and documents,
   and flags the traits malware delivery uses. It cannot prove a file is safe, and it cannot clean other apps: a clean result only means nothing suspicious was found. */
const EXEC_EXT = /\.(exe|dll|scr|bat|cmd|com|vbs|vbe|js|jse|wsf|hta|ps1|jar|apk|lnk|msi|cpl|pif|reg|sh)$/i, DOUBLE = /\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|txt|zip|rar|mp3|mp4)\.(exe|scr|bat|cmd|com|js|vbs|lnk|jar|msi|apk|hta|ps1)$/i;
const ext = n => ((String(n).match(/\.([A-Za-z0-9]+)$/) || [])[1] || '').toLowerCase();
const latin1 = (b, s, e) => { let o = ''; const end = Math.min(b.length, e); for (let i = s; i < end; i += 8192) o += String.fromCharCode.apply(null, b.subarray(i, Math.min(end, i + 8192))); return o; };
function detectType(b) {
  const h = (...a) => a.every((v, i) => b[i] === v);
  if (h(0x4D, 0x5A)) return 'exe'; if (h(0x7F, 0x45, 0x4C, 0x46)) return 'elf'; if (h(0xCF, 0xFA, 0xED, 0xFE) || h(0xFE, 0xED, 0xFA, 0xCF)) return 'macho';
  if (h(0x50, 0x4B, 0x03, 0x04) || h(0x50, 0x4B, 0x05, 0x06) || h(0x50, 0x4B, 0x07, 0x08)) return 'zip'; if (h(0x25, 0x50, 0x44, 0x46)) return 'pdf'; if (h(0xD0, 0xCF, 0x11, 0xE0)) return 'ole';
  if (h(0x23, 0x21)) return 'script'; if (h(0xFF, 0xD8, 0xFF)) return 'jpg'; if (h(0x89, 0x50, 0x4E, 0x47)) return 'png'; if (h(0x47, 0x49, 0x46, 0x38)) return 'gif'; if (h(0x52, 0x61, 0x72, 0x21)) return 'rar'; if (h(0x37, 0x7A, 0xBC, 0xAF)) return 'sevenz'; if (h(0x1F, 0x8B)) return 'gzip';
  return 'unknown';
}
/** Lists names inside a ZIP-family file (docx, xlsx, apk, jar, zip) from its central directory. */
function zipEntries(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength); let eocd = -1; for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return null; const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const out = [];
  for (let k = 0; k < Math.min(n, 5000) && p + 46 <= b.length && dv.getUint32(p, true) === 0x02014b50; k++) { const flags = dv.getUint16(p + 8, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true); out.push({ name: latin1(b, p + 46, p + 46 + nl), enc: !!(flags & 1) }); p += 46 + nl + el + cl; }
  return out;
}
const SCRIPT = [[/powershell[^\n]{0,40}(?:-enc|-encodedcommand|-w\s+hidden|-nop)/i, 'high', 'Runs hidden or encoded PowerShell'], [/\b(?:iex|invoke-expression)\b/i, 'medium', 'Runs text as code'], [/downloadstring|downloadfile|invoke-webrequest|urldownloadtofile/i, 'high', 'Downloads more code from the internet'], [/certutil[^\n]{0,30}-urlcache/i, 'high', 'Uses a system tool to fetch files'], [/\bmshta\b|regsvr32[^\n]{0,30}\/i:http/i, 'high', 'Runs code through a trusted system tool'], [/wscript\.shell|shell\.application/i, 'medium', 'Starts other programs'], [/(?:eval\s*\(\s*atob|fromcharcode(?:[^\n]{0,60}fromcharcode){3,})/i, 'high', 'Hides its code with obfuscation'], [/[A-Za-z0-9+\/=]{2500,}/, 'medium', 'Contains a very large encoded blob']];
const PDFK = [['/JavaScript', 'high', 'PDF contains JavaScript'], ['/JS ', 'high', 'PDF contains JavaScript'], ['/Launch', 'high', 'PDF can launch programs'], ['/OpenAction', 'medium', 'PDF runs something when opened'], ['/EmbeddedFile', 'medium', 'PDF carries a hidden file'], ['/AA ', 'medium', 'PDF has automatic actions']];
/** bytes: Uint8Array. opts: { sha256, knownBad:Set } */
function scanFile(name, bytes, opts = {}) {
  const F = []; const add = (sev, text) => { if (!F.some(f => f.text === text)) F.push({ sev, text }); }; const type = detectType(bytes), e = ext(name); const programType = ['exe', 'elf', 'macho'].includes(type);
  if (opts.sha256 && opts.knownBad && opts.knownBad.has(opts.sha256)) add('high', 'Matches a file reported as malware');
  if (DOUBLE.test(name)) add('high', 'Name hides a program behind a fake file type');
  if (programType && !/^(exe|dll|scr|sys|bin|so|dylib|out|elf)$/.test(e)) add('high', 'This is a program disguised as a ' + (e || 'document') + ' file');
  if (programType && /^(exe|dll|scr)$/.test(e)) add('medium', 'Windows program. Only run software from sources you trust');
  if (type === 'zip') {
    const ents = zipEntries(bytes); if (ents) {
      const names = ents.map(x => x.name); const apk = names.includes('AndroidManifest.xml') && names.some(n => /classes\d*\.dex$/.test(n));
      if (apk) add('medium', 'Android app file (APK). Install apps only from the official store');
      if (names.some(n => /vbaProject\.bin$/i.test(n))) add('medium', 'Contains macros that can run code when opened');
      const execs = names.filter(n => EXEC_EXT.test(n) && !/\.(js|sh)$/i.test(n) || /\.(js|vbs|ps1|bat|cmd|hta)$/i.test(n)); if (execs.length && !apk && !/^(jar|war)$/.test(e)) add('high', 'Archive contains program or script files: ' + execs.slice(0, 3).join(', '));
      if (ents.some(x => x.enc)) add('medium', 'Password-protected contents. Scanners cannot see inside, which malware senders rely on');
      if (/^(docx|xlsx|pptx|pdf|jpg|jpeg|png|txt)$/.test(e) && !names.some(n => /^(\[Content_Types\]\.xml|word\/|xl\/|ppt\/)/.test(n)) && !apk) add('medium', 'Claims to be a ' + e + ' file but is an archive');
    } else add('info', 'Archive structure could not be read');
  }
  if (type === 'ole') { const t = latin1(bytes, 0, Math.min(bytes.length, 2e6)); if (/VBA|Macros|_VBA_PROJECT/.test(t)) add('medium', 'Old Office file containing macros'); }
  if (type === 'pdf') { const t = latin1(bytes, 0, Math.min(bytes.length, 2e6)); for (const [k, sev, tx] of PDFK) if (t.includes(k)) add(sev, tx); }
  if (type === 'script' || type === 'unknown' || /^(js|vbs|ps1|bat|cmd|hta|sh|jse|wsf)$/.test(e)) { const t = latin1(bytes, 0, Math.min(bytes.length, 2e5)); if (/^[\x09\x0A\x0D\x20-\x7E]*$/.test(t.slice(0, 2000))) for (const [re, sev, tx] of SCRIPT) if (re.test(t)) add(sev, tx); if (/^(js|vbs|ps1|bat|cmd|hta|sh|jse|wsf)$/.test(e)) add('medium', 'Script file. Never open scripts sent by strangers'); }
  const w = { high: 0.6, medium: 0.28, info: 0.03 }; const score = Math.round((1 - F.reduce((k, f) => k * (1 - w[f.sev]), 1)) * 100);
  return { name, type, size: bytes.length, sha256: opts.sha256 || null, score, verdict: score >= 60 ? 'dangerous' : score >= 25 ? 'suspicious' : 'nothing found', findings: F.sort((a, b) => w[b.sev] - w[a.sev]) };
}
module.exports = { scanFile, detectType, zipEntries };
