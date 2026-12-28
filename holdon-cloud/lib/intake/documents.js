'use strict';
/* Document intake: PDF (embedded text per page + OCR for scanned pages + tables + links + active-content flags), DOCX (headings/paragraphs/tables/hyperlinks/metadata/macro flag), XLSX (sheets, hidden sheets,
   formulas, links, total-vs-sum inconsistencies), CSV/JSON/TXT, and bounded ZIP archives (each member re-validated; no nesting). Parsed, never executed. A structurally valid document is NOT thereby genuine. */
const V = require('./validate'), R = require('./run'), IND = require('./indicators'), IMG = require('./image'), fs = require('fs'), path = require('path');
const NOT_AUTH = 'Structural validity, correct formatting or professional appearance say nothing about whether a document is genuine. Authenticity needs verification with the purported issuer through an independent channel.';
function finishText(o, pages) {
  const text = pages.map(p => (pages.length > 1 || p.ref !== 'document' ? `[${p.ref}]\n` : '') + p.text).join('\n\n').slice(0, 60000); const all = [], inj = [];
  for (const p of pages) { all.push(...IND.find(p.text, { ref: p.ref, conf: p.ocr_conf }, 70)); inj.push(...IND.injectionAttempts(p.text, { ref: p.ref })); }
  for (const l of o.links || []) all.push(...IND.find(l.uri || l.target || '', { ref: l.page ? 'page ' + l.page + ' link annotation' : 'embedded link' }, 0));
  return { ...o, pages, text, indicators: IND.dedupe(all), injection_attempts: inj, authenticity: { assessed: false, note: NOT_AUTH } };
}
async function pdf(buf, v, opts) {
  const s = R.stage(buf, 'pdf'); try {
    const r = await R.py('doc_extract.py', ['pdf', s.file], { timeout: 40000 }); if (!r.ok) return { ok: false, stage: 'parse', error: r.error, detail: r.detail, active_content_flags: r.active_content_flags, risk_flags: (r.active_content_flags || []).length ? ['pdf contains active-content markers (' + r.active_content_flags.join(', ') + ') - not executed'] : [], sha256: v.sha256 };
    const pages = r.pages.map(p => ({ ref: 'page ' + p.page, page: p.page, text: p.text, source: 'embedded_text', chars: p.chars, images: p.images })); const risk = []; if ((r.active_content_flags || []).some(f => ['javascript', 'launch_action', 'open_action', 'embedded_file'].includes(f))) risk.push('pdf contains active-content markers (' + r.active_content_flags.join(', ') + ') - not executed');
    // scanned pages: little/no text but at least one image -> render and OCR (bounded)
    const scanned = pages.filter(p => p.chars < 20 && p.images > 0).slice(0, opts.maxOcrPages || 5); const notes = [...(r.notes || []), ...v.notes];
    for (const p of scanned) { const d = R.tmpdir(); try { const rr = await R.exec('pdftoppm', ['-f', String(p.page), '-l', String(p.page), '-r', '200', '-png', '-singlefile', s.file, path.join(d, 'pg')], { timeout: 30000 }); const f = path.join(d, 'pg.png'); if (!rr.ok || !fs.existsSync(f)) { notes.push(`page ${p.page}: could not render for OCR`); continue; } const img = await IMG.analyse(fs.readFileSync(f), { name: 'pg.png', langs: opts.langs, timeout: 60000 }); if (img.ok) { p.text = img.ocr.text; p.source = 'ocr'; p.ocr_conf = img.ocr.mean_conf; p.rendered_image_sha256 = img.sha256; p.chars = p.text.length; p.note = 'text read by OCR from a rendered page; verify against the original page'; } else notes.push(`page ${p.page}: OCR failed (${img.error})`); } finally { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { } } }
    const noText = pages.filter(p => p.chars < 20).length; if (noText) notes.push(`${noText} page(s) yielded no text${scanned.length ? ' even after OCR' : ' (and no images to OCR)'}`);
    return finishText({ ok: true, kind: 'pdf', sha256: v.sha256, size: v.size, page_count: r.page_count, metadata: r.metadata, tables: r.tables, links: r.links, risk_flags: risk, notes, ocr_pages: scanned.map(p => p.page) }, pages);
  } finally { s.cleanup(); }
}
async function docx(buf, v) {
  const s = R.stage(buf, 'docx'); try { const r = await R.py('doc_extract.py', ['docx', s.file], { timeout: 30000 }); if (!r.ok) return { ok: false, stage: 'parse', error: r.error, detail: r.detail, sha256: v.sha256 };
    const risk = []; if (r.macro_project) risk.push('document contains a macro project (never executed)'); if (r.embedded_objects.length) risk.push('document contains embedded objects (not opened)'); if (r.external_relationships.length) risk.push('document references external resources (e.g. remote template): ' + r.external_relationships.map(x => x.type).join(', '));
    const mism = (r.hyperlink_text || []).filter(h => /^(https?:\/\/|www\.)/i.test(h.text.trim()) && !sameHost(h.text.trim(), h.target)); if (mism.length) risk.push('hyperlink text shows a different address than the link target');
    const pages = [{ ref: 'document', text: [...r.paragraphs, ...r.tables.flatMap(t => t.map(row => row.join(' | ')))].join('\n'), source: 'embedded_text' }];
    return finishText({ ok: true, kind: 'docx', sha256: v.sha256, size: v.size, headings: r.headings, tables: r.tables, links: r.hyperlinks.map(h => ({ target: h.target })), hyperlink_text: r.hyperlink_text, metadata: r.metadata, risk_flags: risk, notes: v.notes }, pages); } finally { s.cleanup(); }
}
const hostOf = u => { try { return new URL(/^www\./i.test(u) ? 'http://' + u : u).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; } };
const sameHost = (a, b) => hostOf(a) && hostOf(a) === hostOf(b);
async function xlsx(buf, v) {
  const s = R.stage(buf, 'xlsx'); try { const r = await R.py('doc_extract.py', ['xlsx', s.file], { timeout: 40000 }); if (!r.ok) return { ok: false, stage: 'parse', error: r.error, detail: r.detail, sha256: v.sha256 };
    const risk = []; if (r.macro_project) risk.push('workbook contains a macro project (never executed)'); if (r.external_links.length) risk.push('workbook has external links'); const hidden = r.sheets.filter(x => x.state !== 'visible'); if (hidden.length) risk.push('hidden sheet(s): ' + hidden.map(h => h.name).join(', '));
    const pages = r.sheets.map(sh => ({ ref: 'sheet ' + sh.name, text: sh.data.map(row => row.map(c => c == null ? '' : String(c)).join(' | ')).join('\n').slice(0, 20000), source: 'cell_values' }));
    return finishText({ ok: true, kind: 'xlsx', sha256: v.sha256, size: v.size, sheets: r.sheets.map(({ data, ...x }) => x), links: r.sheets.flatMap(x => x.links.map(l => ({ target: l }))), inconsistencies: r.inconsistencies, risk_flags: risk, notes: [...v.notes, ...(r.sheets.some(x => x.truncated) ? ['large sheets were truncated to 500 rows x 40 columns'] : [])] }, pages); } finally { s.cleanup(); }
}
function textual(buf, v) {
  const t = buf.toString('utf8').slice(0, 400000); let pages, extra = {}, inc = [];
  if (v.kind === 'json') { let j; try { j = JSON.parse(t); } catch (e) { return { ok: false, stage: 'parse', error: 'invalid_json', sha256: v.sha256 }; } const strs = []; (function w(x, d) { if (d > 8 || strs.length > 2000) return; if (typeof x === 'string' || typeof x === 'number') strs.push(String(x)); else if (Array.isArray(x)) x.slice(0, 500).forEach(y => w(y, d + 1)); else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x).slice(0, 500)) { strs.push(k + ': '); w(y, d + 1); } })(j, 0); pages = [{ ref: 'document', text: JSON.stringify(j, null, 1).slice(0, 20000), source: 'json' }]; }
  else if (v.kind === 'csv') { const delim = (t.split('\n')[0].match(/\t/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? '\t' : ','; const rows = t.split(/\r?\n/).filter(Boolean).slice(0, 500).map(l => l.split(delim)); pages = [{ ref: 'document', text: rows.map(r => r.join(' | ')).join('\n'), source: 'csv' }];
    for (let c = 1; c < (rows[0] || []).length; c++) { const nums = [], tot = rows.findIndex((r, i) => i > 0 && /\btotal\b/i.test(r[0] || '')); if (tot > 0) { for (let i = 1; i < tot; i++) { const n = parseFloat(String(rows[i][c]).replace(/[,\s]/g, '')); if (isFinite(n)) nums.push(n); } const shown = parseFloat(String(rows[tot][c]).replace(/[,\s]/g, '')); const sum = nums.reduce((a, b) => a + b, 0); if (nums.length && isFinite(shown) && Math.abs(sum - shown) > 0.005 * Math.max(1, Math.abs(sum))) inc.push({ cell: `row ${tot + 1}, column ${c + 1}`, shown, recomputed_sum_of_cells_above: sum, issue: 'a "total" row does not equal the sum of the numbers above it' }); } } extra.inconsistencies = inc; }
  else pages = [{ ref: 'document', text: t, source: 'text' }];
  return finishText({ ok: true, kind: v.kind, sha256: v.sha256, size: v.size, risk_flags: [], notes: v.notes, ...extra }, pages);
}
async function archive(buf, v, opts, depth) {
  if (depth > 0) return { ok: false, error: 'nested_archive_not_extracted' };
  const s = R.stage(buf, 'zip'); try { const l = await R.py('doc_extract.py', ['zip_list', s.file], { timeout: 20000 }); if (!l.ok) return { ok: false, stage: 'parse', error: l.error, sha256: v.sha256 };
    const members = [], skipped = []; for (const e of l.entries) { if (members.length >= V.LIMITS.maxArchiveFiles) { skipped.push({ name: e.name, reason: 'archive_member_limit' }); continue; } if (/\.(exe|dll|scr|bat|cmd|js|vbs|ps1|jar|msi|com|apk|lnk|sh)$/i.test(e.name)) { skipped.push({ name: e.name, reason: 'executable_or_script_not_extracted' }); continue; }
      const d = R.tmpdir(); try { const f = path.join(d, 'm.bin'); const g = await R.py('doc_extract.py', ['zip_get', s.file, String(e.i), f], { timeout: 20000 }); if (!g.ok) { skipped.push({ name: e.name, reason: g.error }); continue; } const sub = await analyse(fs.readFileSync(f), { ...opts, name: e.name }, depth + 1); members.push({ name: e.name, ...sub, buffer: undefined }); } finally { try { fs.rmSync(d, { recursive: true, force: true }); } catch (x) { } } }
    const ok = members.filter(m => m.ok); const text = ok.map(m => `[file ${m.name}]\n${m.text}`).join('\n\n'); const all = ok.flatMap(m => m.indicators || []); return { ok: true, kind: 'archive', sha256: v.sha256, size: v.size, members: members.map(m => ({ name: m.name, ok: m.ok, kind: m.kind, error: m.error, risk_flags: m.risk_flags })), skipped, text, pages: ok.flatMap(m => m.pages.map(p => ({ ...p, ref: m.name + ' / ' + p.ref }))), indicators: IND.dedupe(all.map(i => ({ ...i, source: i.sources ? i.sources[0] : {} }))), injection_attempts: ok.flatMap(m => m.injection_attempts || []), risk_flags: [...new Set(ok.flatMap(m => m.risk_flags || []))], notes: [...v.notes, 'archive members are parsed one level deep and never executed'], authenticity: { assessed: false, note: NOT_AUTH } }; } finally { s.cleanup(); }
}
async function analyse(buf, opts = {}, depth = 0) {
  const v = V.validate(buf, { name: opts.name }); if (!v.ok) return { ok: false, stage: 'validation', error: v.reason, sha256: v.sha256, size: v.size };
  try { if (v.kind === 'pdf') return await pdf(buf, v, opts); if (v.kind === 'docx') return await docx(buf, v); if (v.kind === 'xlsx') return await xlsx(buf, v); if (['csv', 'json', 'text'].includes(v.kind)) return textual(buf, v); if (v.kind === 'archive') return await archive(buf, v, opts, depth); }
  catch (e) { return { ok: false, stage: 'parse', error: 'parser_exception', detail: String(e.message).slice(0, 120), sha256: v.sha256 }; }
  return { ok: false, stage: 'validation', error: 'not_a_document', detected: v.kind, sha256: v.sha256 };
}
module.exports = { analyse, NOT_AUTH };
