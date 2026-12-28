"""Image intake helper. Run as: python3 -I image_ocr.py <path> <langs> <maxpixels>. Prints ONE JSON object. Never executes the file; only decodes pixels.
Honest scope: this is OCR + pixel statistics + QR decoding. It is NOT visual reasoning."""
import sys, json, hashlib, io, os
def out(o): sys.stdout.write(json.dumps(o)); sys.exit(0)
path, langs, maxpx = sys.argv[1], sys.argv[2], int(sys.argv[3])
ALLOWED = set('yor ibo hau swa ara chi_sim chi_tra deu eng fra heb hin ind ita jpn kor nld pol por rus spa tha tur vie'.split())
langs = '+'.join([l for l in langs.split('+') if l in ALLOWED]) or 'eng'
raw = open(path, 'rb').read(); sha = hashlib.sha256(raw).hexdigest()
try:
    from PIL import Image, ImageOps, ImageStat
    Image.MAX_IMAGE_PIXELS = maxpx
    import warnings; warnings.simplefilter('error', Image.DecompressionBombWarning)
    im = Image.open(io.BytesIO(raw)); fmt = im.format; w0, h0 = im.size; frames = getattr(im, 'n_frames', 1)
    if w0 * h0 > maxpx: out({'ok': False, 'error': 'too_many_pixels', 'sha256': sha})
    im.verify(); im = Image.open(io.BytesIO(raw)); im.load()
except Exception as e:
    out({'ok': False, 'error': 'corrupt_or_unreadable', 'detail': type(e).__name__, 'sha256': sha})
meta = {}
try:
    ex = im.getexif()
    for k, name in ((271, 'make'), (272, 'model'), (305, 'software'), (306, 'datetime'), (274, 'orientation')):
        if k in ex: meta[name] = str(ex[k])[:80]
    meta['has_gps'] = bool(ex.get_ifd(0x8825)) if hasattr(ex, 'get_ifd') else False
except Exception: pass
steps = []
orient_applied = False
try:
    t = ImageOps.exif_transpose(im)
    if t is not im and meta.get('orientation', '1') != '1': orient_applied = True; steps.append('exif_orientation_applied')
    im = t
except Exception: pass
im = im.convert('RGB')
import numpy as np
try:
    import cv2
except Exception: cv2 = None
arr = np.array(im); gray = np.array(im.convert('L'))
lum = float(gray.mean())
blur = float(cv2.Laplacian(gray, cv2.CV_64F).var()) if cv2 else None
quality = {'width': im.size[0], 'height': im.size[1], 'mean_luminance': round(lum, 1), 'sharpness_laplacian_var': None if blur is None else round(blur, 1)}
quality['low_resolution'] = min(im.size) < 400
quality['blurry'] = blur is not None and blur < 60
quality['dark_theme'] = lum < 110
# QR codes (decoded content is untrusted data)
qr = []
if cv2 is not None:
    try:
        d = cv2.QRCodeDetector(); ok, dec, pts, _ = d.detectAndDecodeMulti(arr[:, :, ::-1])
        if ok:
            for s in dec:
                if s: qr.append(s[:1000])
    except Exception: pass
import pytesseract
# orientation (OSD) when the page may be rotated
osd = None
def run_osd(g):
    try:
        o = pytesseract.image_to_osd(Image.fromarray(g), config='--psm 0 -c min_characters_to_try=15', output_type=pytesseract.Output.DICT)
        return {'rotate': int(o.get('rotate', 0)), 'confidence': float(o.get('orientation_conf', 0))}
    except Exception: return None
def prep(g, upscale, invert, clahe):
    x = g
    if invert: x = 255 - x
    if upscale > 1 and cv2 is not None: x = cv2.resize(x, None, fx=upscale, fy=upscale, interpolation=cv2.INTER_CUBIC)
    if clahe and cv2 is not None: x = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(x)
    return x
def ocr(g, psm):
    d = pytesseract.image_to_data(Image.fromarray(g), lang=langs, config=f'--psm {psm}', output_type=pytesseract.Output.DICT)
    words = []
    for i, t in enumerate(d['text']):
        t = (t or '').strip(); c = float(d['conf'][i])
        if not t or c < 0: continue
        words.append({'t': t, 'c': round(c, 1), 'x': d['left'][i], 'y': d['top'][i], 'w': d['width'][i], 'h': d['height'][i], 'b': d['block_num'][i], 'p': d['par_num'][i], 'l': d['line_num'][i]})
    return words
def score(ws): return sum(w['c'] * min(len(w['t']), 12) for w in ws if w['c'] >= 40)
rot = 0
if min(im.size) >= 200:
    quick = ocr(gray, 6)  # psm 6 has no automatic OSD, so orientation scores are comparable
    qs = score(quick); qm = (sum(w['c'] for w in quick) / len(quick)) if quick else 0
    if len(quick) < 8 or qm < 75:
        # text may be rotated: score the four orientations on the same quick pass and keep the best only if it is clearly better (verified, not assumed)
        osd = run_osd(gray); cand = {0: qs}
        for deg in (90, 180, 270):
            try: cand[deg] = score(ocr(np.array(Image.fromarray(gray).rotate(deg, expand=True)), 6))
            except Exception: cand[deg] = 0
        bd = max(cand, key=cand.get)
        if bd != 0 and cand[bd] > max(1.5 * cand[0], cand[0] + 300): rot = bd
        steps.append('rotation_scores_' + json.dumps({str(k): round(v) for k, v in cand.items()}))
if rot:
    im = im.rotate(rot, expand=True); arr = np.array(im); gray = np.array(im.convert('L')); steps.append(f'rotated_{rot}_ccw_verified_by_ocr_score')

scale = 2 if min(im.size) < 1000 else 1
variants = [('gray', 1, False, False), ('prep', scale, quality['dark_theme'], True)]
if quality['dark_theme']: variants.append(('inverted', scale, True, False))
best = None; tried = []
for name, up, inv, cl in variants:
    g = prep(gray, up, inv, cl)
    for psm in (4, 6):
        try: ws = ocr(g, psm)
        except Exception as e: continue
        sc = score(ws); tried.append({'variant': name, 'psm': psm, 'words': len(ws), 'score': round(sc)})
        if best is None or sc > best[0]: best = (sc, ws, up, name, psm)
if best is None: out({'ok': False, 'error': 'ocr_failed', 'sha256': sha})
_, words, up, vname, vpsm = best
for w in words:
    for k in ('x', 'y', 'w', 'h'): w[k] = int(round(w[k] / up))
# group into lines
lines = {}
for w in words: lines.setdefault((w['b'], w['p'], w['l']), []).append(w)
L = []
H, W = gray.shape
for k, ws in lines.items():
    ws.sort(key=lambda w: w['x']); x0 = min(w['x'] for w in ws); y0 = min(w['y'] for w in ws); x1 = max(w['x'] + w['w'] for w in ws); y1 = max(w['y'] + w['h'] for w in ws)
    # background colour sampled just around the line box (for bubble/side evidence)
    pad = max(2, (y1 - y0) // 3); ya, yb = max(0, y0 - pad), min(H, y1 + pad); xa, xb = max(0, x0 - pad), min(W, x1 + pad)
    reg = arr[ya:yb, xa:xb].reshape(-1, 3)
    bg = [int(v) for v in np.median(reg, axis=0)] if len(reg) else [0, 0, 0]
    ym = max(0, y0 - 3); row = arr[ym, :, :].astype(int); span = float((np.abs(row - np.array(bg)).sum(axis=1) < 40).mean())
    L.append({'span': round(span, 2), 'text': ' '.join(w['t'] for w in ws), 'conf': round(sum(w['c'] for w in ws) / len(ws), 1), 'min_word_conf': min(w['c'] for w in ws), 'box': [x0, y0, x1, y1], 'bg': bg, 'words': len(ws)})
L.sort(key=lambda l: (l['box'][1], l['box'][0]))
edge = arr[int(H * 0.15):, :3, :].reshape(-1, 3) if H > 20 else arr.reshape(-1, 3)
page_bg = [int(v) for v in np.median(edge, axis=0)]
good = [w['c'] for w in words]
out({'ok': True, 'sha256': sha, 'format': fmt, 'frames': frames, 'original_size': [w0, h0], 'oriented_size': [W, H], 'steps': steps, 'orientation': {'exif_applied': orient_applied, 'osd': osd, 'rotated_degrees_ccw': rot},
     'quality': quality, 'metadata': meta, 'qr_codes': qr, 'page_bg': page_bg, 'ocr': {'engine': 'tesseract', 'langs': langs, 'variant': vname, 'psm': vpsm, 'tried': tried, 'frame': 'oriented_image_pixels', 'word_count': len(words),
     'mean_conf': round(sum(good) / len(good), 1) if good else 0, 'lines': L[:400], 'text': '\n'.join(l['text'] for l in L)[:20000]}})
