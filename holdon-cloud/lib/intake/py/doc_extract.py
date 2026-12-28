"""Document intake helper (python3 -I doc_extract.py <mode> <path> ...). Parses structure only; NEVER executes macros/JavaScript/embedded files. Prints one JSON object.
modes: pdf | docx | xlsx | zip_list | zip_get <index>"""
import sys, json, re, zipfile, io, hashlib
def out(o): sys.stdout.write(json.dumps(o, default=str)); sys.exit(0)
mode, path = sys.argv[1], sys.argv[2]
MAXPAGES = 40
if mode == 'pdf':
    raw = open(path, 'rb').read(); flags = []
    for k, rx in (('javascript', rb'/JavaScript|/JS\b'), ('open_action', rb'/OpenAction'), ('launch_action', rb'/Launch'), ('embedded_file', rb'/EmbeddedFile'), ('additional_actions', rb'/AA\b'), ('uri_actions', rb'/URI\b'), ('acroform', rb'/AcroForm')):
        if re.search(rx, raw): flags.append(k)
    info = {'ok': True, 'sha256': hashlib.sha256(raw).hexdigest(), 'active_content_flags': flags, 'pages': [], 'metadata': {}, 'tables': [], 'notes': []}
    try:
        import pypdf
        r = pypdf.PdfReader(io.BytesIO(raw), strict=False)
        if r.is_encrypted:
            out({'ok': False, 'error': 'encrypted_pdf_not_supported', 'active_content_flags': flags})
        n = len(r.pages); info['page_count'] = n
        md = r.metadata or {}
        for k in ('/Title', '/Author', '/Creator', '/Producer', '/CreationDate', '/ModDate'):
            if md.get(k): info['metadata'][k[1:].lower()] = str(md.get(k))[:120]
        links = []
        for i, pg in enumerate(r.pages[:MAXPAGES]):
            try:
                for a in pg.get('/Annots') or []:
                    a = a.get_object(); u = a.get('/A', {}).get('/URI') if a.get('/A') else None
                    if u: links.append({'page': i + 1, 'uri': str(u)[:500]})
            except Exception: pass
        info['links'] = links[:100]
    except Exception as e:
        info['notes'].append('structure_parser_failed:' + type(e).__name__ + ' (file is malformed; falling back to a tolerant text reader)'); info['malformed'] = True
    try:
        import pdfplumber
        with pdfplumber.open(io.BytesIO(raw)) as pdf:
            for i, pg in enumerate(pdf.pages[:MAXPAGES]):
                try: t = pg.extract_text() or ''
                except Exception: t = ''
                info['pages'].append({'page': i + 1, 'text': t[:12000], 'chars': len(t), 'images': len(pg.images)})
                try:
                    for ti, tb in enumerate(pg.extract_tables() or []):
                        if tb and len(info['tables']) < 20: info['tables'].append({'page': i + 1, 'rows': [[(c or '')[:80] for c in row] for row in tb[:50]]})
                except Exception: pass
    except Exception as e:
        info['notes'].append('text_extraction_failed:' + type(e).__name__)
    if info.get('malformed') and not any(p['chars'] for p in info['pages']):
        out({'ok': False, 'error': 'malformed_or_unreadable_pdf', 'active_content_flags': flags, 'sha256': info['sha256']})
    info.setdefault('page_count', len(info['pages']))
    if info.get('page_count', 0) > MAXPAGES: info['notes'].append(f'only first {MAXPAGES} pages processed')
    out(info)
if mode == 'docx':
    z = zipfile.ZipFile(path); names = z.namelist(); info = {'ok': True, 'macro_project': any(n.lower().endswith('vbaproject.bin') for n in names), 'embedded_objects': [n for n in names if n.startswith('word/embeddings/')][:20], 'external_relationships': [], 'headings': [], 'paragraphs': [], 'tables': [], 'hyperlinks': [], 'metadata': {}}
    try:
        import docx
        d = docx.Document(path); cp = d.core_properties
        for k in ('author', 'last_modified_by', 'created', 'modified', 'title', 'revision'):
            v = getattr(cp, k, None)
            if v not in (None, ''): info['metadata'][k] = str(v)[:100]
        for p in d.paragraphs[:3000]:
            t = p.text.strip()
            if not t: continue
            if (p.style.name or '').lower().startswith('heading') or (p.style.name or '').lower() == 'title': info['headings'].append(t[:200])
            info['paragraphs'].append(t[:2000])
        for ti, tb in enumerate(d.tables[:30]): info['tables'].append([[c.text.strip()[:120] for c in row.cells] for row in tb.rows[:80]])
        for rel in d.part.rels.values():
            if rel.is_external:
                u = str(rel._target)[:500]; kind = rel.reltype.rsplit('/', 1)[-1]
                (info['hyperlinks'] if kind == 'hyperlink' else info['external_relationships']).append({'type': kind, 'target': u})
        # hyperlink display text vs target (a classic deception: text shows one site, link goes to another)
        from docx.oxml.ns import qn
        shown = {}
        for h in d.element.body.iter(qn('w:hyperlink')):
            rid = h.get(qn('r:id'))
            if rid and rid in d.part.rels: shown[rid] = (''.join(t.text or '' for t in h.iter(qn('w:t'))))[:200]
        for hl in info['hyperlinks']: pass
        info['hyperlink_text'] = [{'text': v, 'target': str(d.part.rels[k]._target)[:500]} for k, v in shown.items()]
    except Exception as e: out({'ok': False, 'error': 'malformed_docx', 'detail': type(e).__name__})
    out(info)
if mode == 'xlsx':
    import openpyxl
    info = {'ok': True, 'sheets': [], 'macro_project': False, 'external_links': [], 'inconsistencies': []}
    z = zipfile.ZipFile(path); info['macro_project'] = any(n.lower().endswith('vbaproject.bin') for n in z.namelist()); info['external_links'] = [n for n in z.namelist() if n.startswith('xl/externalLinks/')][:10]
    try:
        wf = openpyxl.load_workbook(path, data_only=False, read_only=False); wv = openpyxl.load_workbook(path, data_only=True, read_only=False)
    except Exception as e: out({'ok': False, 'error': 'malformed_xlsx', 'detail': type(e).__name__})
    for ws in wf.worksheets[:15]:
        wsv = wv[ws.title]; rows = []; formulas = 0; links = []; maxr = min(ws.max_row, 500); maxc = min(ws.max_column, 40)
        for r in range(1, maxr + 1):
            row = []
            for c in range(1, maxc + 1):
                cf = ws.cell(r, c); cv = wsv.cell(r, c).value; f = cf.value
                if isinstance(f, str) and f.startswith('='):
                    formulas += 1
                    if 'HYPERLINK' in f.upper(): links.append(f[:200])
                if cf.hyperlink and cf.hyperlink.target: links.append(str(cf.hyperlink.target)[:300])
                row.append(cv if cv is not None else (f if not (isinstance(f, str) and f.startswith('=')) else None))
            rows.append(row)
        # inconsistency: rows labelled total vs the sum of the numeric cells directly above
        inc = []
        for r in range(1, maxr + 1):
            lab = ws.cell(r, 1).value
            if isinstance(lab, str) and re.search(r'\btotal\b', lab, re.I):
                for c in range(2, maxc + 1):
                    cell = ws.cell(r, c); above = []; rr = r - 1
                    while rr >= 1 and isinstance(wsv.cell(rr, c).value, (int, float)) and not isinstance(wsv.cell(rr, c).value, bool): above.append(wsv.cell(rr, c).value); rr -= 1
                    shownv = wsv.cell(r, c).value
                    if above and isinstance(shownv, (int, float)) and abs(sum(above) - shownv) > 0.005 * max(1, abs(sum(above))):
                        inc.append({'sheet': ws.title, 'cell': cell.coordinate, 'shown': shownv, 'recomputed_sum_of_cells_above': sum(above), 'is_formula': isinstance(cell.value, str) and str(cell.value).startswith('='), 'issue': 'a "total" row does not equal the sum of the numbers above it'})
        info['inconsistencies'] += inc
        info['sheets'].append({'name': ws.title, 'state': ws.sheet_state, 'rows': ws.max_row, 'cols': ws.max_column, 'truncated': ws.max_row > maxr or ws.max_column > maxc, 'formula_cells': formulas, 'links': links[:30], 'data': rows[:200]})
    info['defined_names'] = list(wf.defined_names.keys())[:20] if hasattr(wf.defined_names, 'keys') else []
    out(info)
if mode == 'zip_list':
    z = zipfile.ZipFile(path); out({'ok': True, 'entries': [{'i': i, 'size': zi.file_size, 'name': zi.filename[:120]} for i, zi in enumerate(z.infolist()) if not zi.is_dir()][:200]})
if mode == 'zip_get':
    z = zipfile.ZipFile(path); zi = z.infolist()[int(sys.argv[3])]
    if zi.file_size > 15 * 1048576: out({'ok': False, 'error': 'entry_too_large'})
    d = z.open(zi).read(15 * 1048576 + 1)
    if len(d) > 15 * 1048576: out({'ok': False, 'error': 'entry_too_large'})
    open(sys.argv[4], 'wb').write(d); out({'ok': True, 'size': len(d), 'name': zi.filename[:120]})
out({'ok': False, 'error': 'bad_mode'})
