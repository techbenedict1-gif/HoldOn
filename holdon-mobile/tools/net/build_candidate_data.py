"""Builds extra training files for CANDIDATE nets (never the shipped net): real smishing positives (NCSU, MIT; exact group < 40; <=3 per campaign) and ordinary-text negatives (NaijaSenti train, CC BY 4.0).
python3 -I tools/net/build_candidate_data.py data/train_cand_b"""
import sqlite3, hashlib, json, random, sys, os
out = sys.argv[1]; os.makedirs(out, exist_ok=True); random.seed(5)
grp = lambda x: int(hashlib.md5(' '.join(x.lower().split()[:4]).encode()).hexdigest(), 16) % 100
db = sqlite3.connect('data/store/holdon_data.sqlite'); per = {}; pos = []
for c, g in db.execute("SELECT content, duplicate_group FROM records WHERE source='ncsu_sms_gateways'"):
    if grp(c) >= 40: continue
    if g: per[g] = per.get(g, 0) + 1
    if g and per[g] > 3: continue
    pos.append(c)
neg = []
for lang in ('pcm', 'yo', 'ig', 'ha'):
    rows = [r[0] for r in db.execute("SELECT content FROM records WHERE source='naijasenti' AND source_split='train' AND leakage_flag=0 AND duplicate_group IS NULL AND language=?", (lang,))]; random.shuffle(rows); neg += rows[:2500]
w = lambda f, rows, y: open(os.path.join(out, f), 'w').write(''.join(json.dumps({'x': t, 'y': y, 'src': f}, ensure_ascii=False) + '\n' for t in rows))
w('ncsu_pos.jsonl', pos, 'scam'); w('naijasenti_neg.jsonl', neg, 'legit'); print(len(pos), 'positives', len(neg), 'negatives')
