'use strict';
/* File validation. Trust NOTHING from the client: the declared name/type are only hints, the kind is decided from magic bytes, size and structure limits are enforced BEFORE any parser runs,
   executables/scripts are refused, and nothing uploaded is ever executed. Returns {ok, kind, sha256, size, reason?, notes[]}. */
const crypto = require('crypto');
const LIMITS = { image: 12 * 1048576, pdf: 25 * 1048576, docx: 15 * 1048576, xlsx: 15 * 1048576, zip: 30 * 1048576, text: 2 * 1048576, maxPixels: 40e6, maxZipEntries: 200, maxZipUncompressed: 120 * 1048576, maxZipRatio: 120, maxArchiveFiles: 8 };
const SIG = [['png', b => b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))], ['jpeg', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff], ['gif', b => /^GIF8[79]a/.test(b.slice(0, 6).toString('latin1'))],
  ['webp', b => b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP'], ['bmp', b => b[0] === 0x42 && b[1] === 0x4d && b.length > 26], ['tiff', b => (b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a && b[3] === 0) || (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0 && b[3] === 0x2a)],
  ['pdf', b => b.slice(0, 1024).toString('latin1').includes('%PDF-')], ['zip', b => b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5) ]];
const DENY = [['executable_pe_or_dos', b => b[0] === 0x4d && b[1] === 0x5a], ['executable_elf', b => b.slice(0, 4).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46]))], ['macho', b => [0xfeedface, 0xfeedfacf, 0xcafebabe].includes(b.readUInt32BE(0))], ['script_shebang', b => b.slice(0, 2).toString('latin1') === '#!'], ['ole_legacy_office', b => b.slice(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))]];
const IMG = ['png', 'jpeg', 'gif', 'webp', 'bmp', 'tiff'];
function sniff(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return { ok: false, reason: 'empty_or_too_short' };
  for (const [n, f] of DENY) { try { if (f(buf)) return { ok: false, reason: 'refused_' + n }; } catch (e) { } }
  for (const [n, f] of SIG) { try { if (f(buf)) return { ok: true, sig: n }; } catch (e) { } }
  // text-ish: no NULs in the first 8k and mostly printable/UTF-8
  const head = buf.slice(0, 8192); if (head.includes(0)) return { ok: false, reason: 'unknown_binary' };
  return { ok: true, sig: 'text' };
}
/** Minimal ZIP central-directory reader (no extraction, no decompression) to check entry count / declared sizes / suspicious names BEFORE handing to a parser. */
function zipInfo(buf) {
  let eocd = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return { ok: false, reason: 'zip_no_central_directory' };
  const n = buf.readUInt16LE(eocd + 10), off = buf.readUInt32LE(eocd + 16); if (n > LIMITS.maxZipEntries) return { ok: false, reason: 'zip_too_many_entries', entries: n };
  const names = []; let p = off, total = 0, comp = 0, encrypted = false, bad = [];
  for (let i = 0; i < n; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) return { ok: false, reason: 'zip_corrupt_directory' };
    const flags = buf.readUInt16LE(p + 8), cs = buf.readUInt32LE(p + 20), us = buf.readUInt32LE(p + 24), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8'); names.push(name); total += us; comp += cs; if (flags & 1) encrypted = true;
    if (/(^|[\\/])\.\.([\\/]|$)/.test(name) || name.startsWith('/') || /^[A-Za-z]:/.test(name) || name.includes('\0')) bad.push(name.slice(0, 80));
    p += 46 + nl + el + cl;
  }
  if (total > LIMITS.maxZipUncompressed) return { ok: false, reason: 'zip_declared_size_too_large', uncompressed: total };
  if (comp > 0 && total / comp > LIMITS.maxZipRatio && total > 5 * 1048576) return { ok: false, reason: 'zip_suspicious_compression_ratio', ratio: Math.round(total / comp) };
  if (bad.length) return { ok: false, reason: 'zip_path_traversal_entries', entries: bad.slice(0, 3) };
  if (encrypted) return { ok: false, reason: 'zip_encrypted_not_supported' };
  return { ok: true, names, uncompressed: total, compressed: comp };
}
function validate(buf, { name = '', declaredType = '' } = {}) {
  const sha256 = crypto.createHash('sha256').update(buf || Buffer.alloc(0)).digest('hex'), notes = []; const s = sniff(buf);
  if (!s.ok) return { ok: false, reason: s.reason, sha256, size: buf ? buf.length : 0, notes };
  const ext = String(name).toLowerCase().match(/\.([a-z0-9]{1,6})$/); const e = ext ? ext[1] : ''; let kind = s.sig;
  if (kind === 'zip') {
    const z = zipInfo(buf); if (!z.ok) return { ok: false, reason: z.reason, sha256, size: buf.length, notes };
    const has = n => z.names.some(x => x === n || x.startsWith(n)); const macro = z.names.some(x => /vbaProject\.bin$/i.test(x)); if (macro) notes.push('contains_macro_project (never executed)');
    if (has('word/document.xml')) kind = 'docx'; else if (has('xl/workbook.xml')) kind = 'xlsx'; else if (has('ppt/presentation.xml')) return { ok: false, reason: 'pptx_not_supported', sha256, size: buf.length, notes }; else kind = 'archive';
    if (z.names.some(x => /\.(exe|dll|scr|bat|cmd|js|vbs|ps1|jar|msi|com|apk)$/i.test(x))) notes.push('archive_contains_executable_or_script_file_names (not extracted, not executed)');
    return finish({ kind, sha256, buf, notes, zip: { entries: z.names.length, uncompressed: z.uncompressed, compressed: z.compressed, macro } });
  }
  if (kind === 'text') { const t = buf.toString('utf8'); const ratio = (t.match(/\uFFFD/g) || []).length / Math.max(1, t.length); if (ratio > 0.02) return { ok: false, reason: 'not_valid_text', sha256, size: buf.length, notes }; kind = e === 'csv' || e === 'tsv' ? 'csv' : e === 'json' ? 'json' : /^\s*[\[{]/.test(t) && e !== 'txt' ? (tryJson(t) ? 'json' : 'text') : (/^[^\n]*,[^\n]*\n[^\n]*,/.test(t) && e === 'csv' ? 'csv' : 'text'); }
  if (e && !extOk(kind, e)) notes.push(`extension .${e} does not match detected content (${kind}); content type wins`);
  return finish({ kind, sha256, buf, notes });
}
const tryJson = t => { try { JSON.parse(t); return true; } catch (e) { return false; } };
const extOk = (k, e) => ({ png: ['png'], jpeg: ['jpg', 'jpeg', 'jfif'], gif: ['gif'], webp: ['webp'], bmp: ['bmp'], tiff: ['tif', 'tiff'], pdf: ['pdf'], docx: ['docx', 'docm'], xlsx: ['xlsx', 'xlsm'], csv: ['csv', 'tsv', 'txt'], json: ['json', 'txt'], text: ['txt', 'text', 'md', 'log', 'eml'], archive: ['zip'] }[k] || []).includes(e);
function finish(o) {
  const cat = IMG.includes(o.kind) ? 'image' : o.kind === 'archive' ? 'zip' : ['csv', 'json', 'text'].includes(o.kind) ? 'text' : o.kind; const lim = LIMITS[cat];
  if (o.buf.length > lim) return { ok: false, reason: 'file_too_large', limit: lim, sha256: o.sha256, size: o.buf.length, kind: o.kind, notes: o.notes };
  return { ok: true, kind: o.kind, category: IMG.includes(o.kind) ? 'image' : ['pdf', 'docx', 'xlsx', 'csv', 'json', 'text'].includes(o.kind) ? 'document' : 'archive', sha256: o.sha256, size: o.buf.length, notes: o.notes, zip: o.zip };
}
module.exports = { validate, sniff, zipInfo, LIMITS };
