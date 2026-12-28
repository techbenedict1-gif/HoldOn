"""HoldOn Evidence Dossier generator. python3 -I dossier.py <in.json> <out.pdf>. Builds ONLY from the case data it is given (no invented content); sections with no data are omitted.
Founder attribution (fixed product attribution, separate from case-specific parties): cover, footer, closing."""
import sys, json, os, io, datetime
from xml.sax.saxutils import escape
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.platypus import BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, Image, NextPageTemplate
from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.pdfgen import canvas as cv
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

FOUNDER, FOUNDER_TITLE = 'Ndubueze Benedict C.', 'Founder, HoldOn AI'
NAVY, CHAR, PURPLE, LIGHT = colors.HexColor('#0B1B33'), colors.HexColor('#2B2F36'), colors.HexColor('#6C4DF0'), colors.HexColor('#F3F1FB')
SEV = {'critical': '#B3261E', 'high': '#D9480F', 'medium': '#B7791F', 'low': '#2F7D5B', 'info': '#566872'}
def font():
    for base in ('/usr/share/fonts/truetype/liberation/', '/usr/share/fonts/liberation/', '/usr/share/fonts/truetype/dejavu/'):
        for r, b, i in (('LiberationSans-Regular.ttf', 'LiberationSans-Bold.ttf', 'LiberationSans-Italic.ttf'), ('DejaVuSans.ttf', 'DejaVuSans-Bold.ttf', 'DejaVuSans-Oblique.ttf')):
            if os.path.exists(base + r) and os.path.exists(base + b):
                pdfmetrics.registerFont(TTFont('HO', base + r)); pdfmetrics.registerFont(TTFont('HO-B', base + b)); pdfmetrics.registerFont(TTFont('HO-I', base + i if os.path.exists(base + i) else base + r))
                pdfmetrics.registerFontFamily('HO', normal='HO', bold='HO-B', italic='HO-I', boldItalic='HO-B'); return 'HO', 'HO-B'
    return 'Helvetica', 'Helvetica-Bold'
F, FB = font()
S = lambda n, **k: ParagraphStyle(n, fontName=k.pop('fontName', F), **k)
body = S('b', fontSize=9.5, leading=14, textColor=CHAR); small = S('s', fontSize=8, leading=11, textColor=colors.HexColor('#566872')); cell = S('c', fontSize=8.2, leading=10.6, textColor=CHAR)
cellb = S('cb', fontSize=8.2, leading=10.6, textColor=colors.white, fontName=FB); h1 = S('h1', fontSize=17, leading=21, textColor=NAVY, fontName=FB, spaceBefore=4, spaceAfter=8); h2 = S('h2', fontSize=11.5, leading=15, textColor=PURPLE, fontName=FB, spaceBefore=8, spaceAfter=4)
P = lambda t, st=body: Paragraph(escape(str(t if t is not None else '')).replace('\n', '<br/>'), st)
def clean(t):
    return str(t if t is not None else '')
data = json.load(open(sys.argv[1])); out = sys.argv[2]
W, H = A4; LM = RM = 20 * mm; TM, BM = 24 * mm, 20 * mm; FW = W - LM - RM
meta = data.get('meta', {}); ref = meta.get('case_ref', 'CASE'); gen = meta.get('generated', datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M UTC'))
class Doc(BaseDocTemplate):
    def __init__(s, *a, **k):
        super().__init__(*a, **k); s.addPageTemplates([PageTemplate('cover', frames=[Frame(LM, BM, FW, H - TM - BM, id='c')], onPage=s.cover), PageTemplate('body', frames=[Frame(LM, BM, FW, H - TM - BM, id='b')], onPage=s.page)])
    def cover(s, c, d):
        c.saveState(); c.setFillColor(NAVY); c.rect(0, 0, W, H, fill=1, stroke=0); c.setFillColor(PURPLE); c.rect(0, H - 14 * mm, W, 14 * mm, fill=1, stroke=0); c.rect(LM, 78 * mm, 28 * mm, 1.6 * mm, fill=1, stroke=0)
        c.setFillColor(colors.white); c.setFont(FB, 11); c.drawString(LM, H - 9 * mm, 'HOLDON AI  ·  DIGITAL INTELLIGENCE & EVIDENCE'); c.setFont(FB, 34); c.drawString(LM, H - 70 * mm, 'Evidence Dossier'); c.setFont(F, 15); c.setFillColor(colors.HexColor('#C9C3F5'))
        t = clean(meta.get('title', 'Investigation')); c.drawString(LM, H - 82 * mm, t[:70]); c.setFont(F, 10.5); c.setFillColor(colors.white)
        y = H - 105 * mm
        for k, v in (('Case reference', ref), ('Category', meta.get('category', '-')), ('Generated', gen), ('Outcome', meta.get('outcome_label', 'Not assessed')), ('Evidence items', str(meta.get('evidence_count', 0)))):
            c.setFillColor(colors.HexColor('#9AA6BD')); c.setFont(F, 8.5); c.drawString(LM, y, k.upper()); c.setFillColor(colors.white); c.setFont(FB, 11); c.drawString(LM + 42 * mm, y, clean(v)[:70]); y -= 9 * mm
        c.setFillColor(colors.HexColor('#9AA6BD')); c.setFont(F, 8.5); c.drawString(LM, 62 * mm, 'FOUNDER OF HOLDON AI'); c.setFillColor(colors.white); c.setFont(FB, 14); c.drawString(LM, 55 * mm, FOUNDER); c.setFont(F, 10.5); c.drawString(LM, 49 * mm, FOUNDER_TITLE)
        c.setFont(F, 7.6); c.setFillColor(colors.HexColor('#9AA6BD'))
        for i, ln in enumerate(('Founder attribution identifies the founder of the HoldOn AI platform only. It does not indicate that the founder conducted, reviewed or endorsed this',
                                'investigation. Findings are produced from the evidence listed in this document; case parties are identified separately.')): c.drawString(LM, 30 * mm - i * 4 * mm, ln)
        c.restoreState()
    def page(s, c, d):
        c.saveState(); c.setFillColor(NAVY); c.rect(0, H - 14 * mm, W, 14 * mm, fill=1, stroke=0); c.setFillColor(PURPLE); c.rect(0, H - 14.8 * mm, W, 0.8 * mm, fill=1, stroke=0); c.setFillColor(colors.white); c.setFont(FB, 9); c.drawString(LM, H - 9 * mm, 'HOLDON AI · EVIDENCE DOSSIER'); c.setFont(F, 9); c.drawRightString(W - RM, H - 9 * mm, ref)
        c.setStrokeColor(colors.HexColor('#D9D6EA')); c.line(LM, BM - 4 * mm, W - RM, BM - 4 * mm); c.setFillColor(colors.HexColor('#566872')); c.setFont(F, 7.6); c.drawString(LM, BM - 8 * mm, f'HoldOn AI · {FOUNDER}, {FOUNDER_TITLE} · Generated {gen}'); c.restoreState()
    def afterFlowable(s, f):
        if isinstance(f, Paragraph) and f.style.name in ('h1x',):
            t = f.getPlainText(); import hashlib; key = 'sec_' + hashlib.sha1(t.encode()).hexdigest()[:8]; s.canv.bookmarkPage(key); s.canv.addOutlineEntry(t, key, 0, 0); s.notify('TOCEntry', (0, t, s.page - 1, key))
class NC(cv.Canvas):
    def __init__(s, *a, **k): super().__init__(*a, **k); s._saved = []
    def showPage(s): s._saved.append(dict(s.__dict__)); s._startPage()
    def save(s):
        n = len(s._saved)
        for st in s._saved:
            s.__dict__.update(st)
            if s._pageNumber > 1: s.setFont(F, 7.6); s.setFillColor(colors.HexColor('#566872')); s.drawRightString(W - RM, BM - 8 * mm, f'Page {s._pageNumber - 1} of {n - 1}')
            super().showPage()
        super().save()
h1x = ParagraphStyle('h1x', parent=h1)
def tbl(rows, widths, head=True):
    ws = [w * FW for w in widths]; data_ = [[(c if hasattr(c, 'wrap') else P(c, cell)) for c in r] for r in rows]
    if head: data_[0] = [P(getattr(c, 'text', c) if False else c_text(c), cellb) for c in rows[0]]
    t = Table(data_, colWidths=ws, repeatRows=1 if head else 0, splitByRow=1)
    st = [('VALIGN', (0, 0), (-1, -1), 'TOP'), ('GRID', (0, 0), (-1, -1), 0.4, colors.HexColor('#D9D6EA')), ('LEFTPADDING', (0, 0), (-1, -1), 4), ('RIGHTPADDING', (0, 0), (-1, -1), 4), ('TOPPADDING', (0, 0), (-1, -1), 3), ('BOTTOMPADDING', (0, 0), (-1, -1), 3)]
    if head: st += [('BACKGROUND', (0, 0), (-1, 0), NAVY)] + [('BACKGROUND', (0, i), (-1, i), LIGHT) for i in range(2, len(rows), 2)]
    t.setStyle(TableStyle(st)); return t
c_text = lambda c: c if isinstance(c, str) else getattr(c, 'text', str(c))
def sev(s): s = (s or 'info').lower(); return Paragraph(f'<font color="{SEV.get(s, SEV["info"])}"><b>● {escape(s.upper())}</b></font>', cell)
story = [NextPageTemplate('body'), PageBreak()]
toc = TableOfContents(); toc.levelStyles = [ParagraphStyle('t0', fontName=F, fontSize=10, leading=16, textColor=CHAR)]
story += [Paragraph('Contents', h1), toc, PageBreak()]
def H1(t): story.append(Paragraph(escape(t), h1x))
def sec(title, fn):
    H1(title); fn(); story.append(Spacer(1, 6))
if data.get('executive_summary'):
    es = data['executive_summary']
    def f():
        story.append(Paragraph(f'<b>Assessment:</b> {escape(es.get("outcome_label", "Not assessed"))}', body)); story.append(Spacer(1, 4))
        for w in es.get('why', []): story.append(P('• ' + w))
        if es.get('confidence'): story.append(Spacer(1, 4)); story.append(P('Confidence: ' + es['confidence'] + ' (qualitative: how much independent evidence backs the assessment; it is not a probability and not a statement about anyone\'s guilt).', small))
    sec('Executive summary', f)
if data.get('overview'): sec('Incident overview', lambda: [story.append(P(data['overview']))])
if data.get('parties'):
    sec('Parties and relevant entities', lambda: [story.append(tbl([['Role', 'Name / description', 'Basis']] + [[p.get('role', ''), p.get('name', ''), p.get('basis', 'stated by user')] for p in data['parties']], [.22, .48, .30])), story.append(P('Names appear as provided or observed in evidence. Appearing here is not an allegation of wrongdoing.', small))])
if data.get('identifiers'):
    sec('Digital identifiers', lambda: story.append(tbl([['Type', 'Value', 'Where found', 'Read quality']] + [[i.get('type', ''), i.get('value', ''), i.get('where', ''), i.get('quality', '')] for i in data['identifiers']], [.16, .36, .28, .20])))
ev = data.get('evidence', [])
if ev:
    sec('Evidence register', lambda: story.append(tbl([['ID', 'File', 'Type', 'Size', 'Submitted', 'SHA-256 (first 16)']] + [[e['id'], e['original_name'], e['kind'], str(e['size']) + ' B', e['submitted_at'], e['sha256'][:16] + '…'] for e in ev], [.11, .27, .09, .10, .21, .22])))
    imgs = [e for e in ev if e.get('image_path') and os.path.exists(e['image_path'])]
    if imgs:
        def f():
            from PIL import Image as PI
            for e in imgs:
                try:
                    im = PI.open(e['image_path']).convert('RGB'); im.thumbnail((1600, 1600)); b = io.BytesIO(); im.save(b, 'JPEG', quality=82); b.seek(0); w, h = im.size; mw, mh = FW, 150 * mm; r = min(mw / w, mh / h)
                    story.append(KeepTogether([Image(b, width=w * r, height=h * r), Spacer(1, 2), P(f'{e["id"]} · {e["original_name"]} · SHA-256 {e["sha256"][:16]}… · shown as a scaled copy; the original is preserved unchanged in the case package', small), Spacer(1, 8)]))
                except Exception as x: story.append(P(f'{e["id"]}: image could not be rendered ({type(x).__name__})', small))
        sec('Original evidence and attachments', f)
if data.get('methodology'): sec('Investigation methodology', lambda: [story.append(P('• ' + m)) for m in data['methodology']])
if data.get('findings'):
    def f():
        story.append(tbl([['#', 'Severity', 'Classification', 'Finding', 'Evidence']] + [[str(i + 1), sev(x.get('severity')), x.get('classification', ''), x.get('text', ''), x.get('evidence', '')] for i, x in enumerate(data['findings'])], [.05, .12, .17, .46, .20]))
        story.append(P('Classification key: verified fact · independently corroborated · indicator (a warning sign, not proof) · user allegation (stated by the submitter, not verified) · unverified claim · unknown.', small))
    sec('Investigation findings', f)
if data.get('timeline'): sec('Timeline', lambda: story.append(tbl([['When', 'Event', 'Source']] + [[t.get('when', ''), t.get('event', ''), t.get('source', '')] for t in data['timeline']], [.22, .56, .22])))
if data.get('sources'): sec('Source verification and corroboration', lambda: story.append(tbl([['Source', 'Kind', 'What it shows', 'Retrieved']] + [[s_.get('url', ''), s_.get('kind', ''), s_.get('note', ''), s_.get('retrieved', '')] for s_ in data['sources']], [.34, .16, .34, .16])))
if data.get('inconsistencies'): sec('Inconsistencies', lambda: [story.append(P('• ' + x)) for x in data['inconsistencies']])
if data.get('limitations'): sec('Limitations', lambda: [story.append(P('• ' + x)) for x in data['limitations']])
if data.get('actions'): sec('Recommended actions', lambda: [story.append(P(f'{i + 1}. ' + x)) for i, x in enumerate(data['actions'])])
if data.get('reports'):
    sec('Reporting and escalation', lambda: story.append(tbl([['Destination', 'Status', 'Reference', 'Updated']] + [[r.get('destination', ''), r.get('status', '').replace('_', ' '), r.get('reference') or '-', r.get('updated', '')] for r in data['reports']], [.34, .24, .26, .16])))
    story.append(P('A report is shown as submitted only when the user recorded a submission; generating or downloading this document is not a submission.', small))
if ev: sec('Evidence integrity and hashes', lambda: [story.append(tbl([['ID', 'SHA-256 (full)']] + [[e['id'], e['sha256']] for e in ev], [.12, .88])), story.append(P(f'Audit log: {data.get("audit_entries", 0)} entries, hash-chained; chain verified at generation: {"yes" if data.get("audit_ok") else "NO - see audit"}.', small))])
if data.get('appendices'): sec('Appendices', lambda: [(story.append(Paragraph(escape(a['title']), h2)), story.append(P(a['text'][:6000]))) for a in data['appendices']])
H1('About this document')
story += [P('This dossier was generated by HoldOn AI from the evidence and records listed above. It reports what was observed and how confident the analysis is; it does not accuse any person and is not legal advice. Recipients should verify material facts independently before acting.'), Spacer(1, 10),
          KeepTogether([Paragraph('<b>HoldOn AI</b>', h2), P(f'{FOUNDER}'), P(FOUNDER_TITLE), Spacer(1, 3), P('Founder attribution identifies the platform founder only and is separate from the case-specific investigator, complainant and parties named in this report.', small)])]
doc = Doc(out, pagesize=A4, title='HoldOn Evidence Dossier ' + ref, author='HoldOn AI', subject=clean(meta.get('title')), creator='HoldOn AI Evidence Engine')
doc.multiBuild(story, canvasmaker=NC)
print(json.dumps({'ok': True, 'bytes': os.path.getsize(out)}))
