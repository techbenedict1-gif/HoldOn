'use strict';
/* Image intake: validate -> (temp file) -> python helper (decode, EXIF orientation, OSD rotation, preprocessing variants, tesseract with per-word confidence + boxes, QR decode, quality metrics).
   Everything returned is traceable to the ORIGINAL bytes via sha256; boxes are in "oriented image pixel" coordinates (frame stated). OCR text is UNTRUSTED data. */
const V = require('./validate'), R = require('./run');
async function analyse(buf, opts = {}) {
  const v = V.validate(buf, { name: opts.name }); if (!v.ok) return { ok: false, stage: 'validation', error: v.reason, sha256: v.sha256, size: v.size };
  if (v.category !== 'image') return { ok: false, stage: 'validation', error: 'not_an_image', detected: v.kind, sha256: v.sha256 };
  if (v.kind === 'tiff' || v.kind === 'gif') v.notes.push('multi-frame formats: only the first frame is analysed');
  const s = R.stage(buf, v.kind); try { const r = await R.py('image_ocr.py', [s.file, (opts.langs || 'eng'), String(V.LIMITS.maxPixels)], { timeout: opts.timeout || 60000 }); if (!r.ok) return { ok: false, stage: 'decode_or_ocr', error: r.error, detail: r.detail, sha256: v.sha256 }; return { ...r, kind: v.kind, validation: { notes: v.notes }, size: v.size }; } finally { s.cleanup(); }
}
module.exports = { analyse };
