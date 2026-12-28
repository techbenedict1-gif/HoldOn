import re, math, unicodedata
def strip_marks(t): return ''.join(c for c in unicodedata.normalize('NFKD', t) if not unicodedata.combining(c))
NB = 1 << 17
def fnv(s):
    h = 0x811c9dc5
    for b in s.encode('utf-8'):
        h ^= b; h = (h * 0x01000193) & 0xffffffff
    return h
def feats(text, strip=False):
    if strip: text = strip_marks(text)
    ws = re.findall(r'[a-z0-9]+', text.lower()); f = {}
    def add(k): i = fnv(k) % NB; f[i] = f.get(i, 0) + 1
    for i, w in enumerate(ws):
        add('w:' + w)
        if i: add('b:' + ws[i-1] + ' ' + w)
        p = ' ' + w + ' '
        for n in (3, 4, 5):
            for j in range(len(p) - n + 1): add('c:' + p[j:j+n])
    v = {i: 1 + math.log(c) for i, c in f.items()}; nr = math.sqrt(sum(x*x for x in v.values())) or 1
    return {i: x / nr for i, x in v.items()}
