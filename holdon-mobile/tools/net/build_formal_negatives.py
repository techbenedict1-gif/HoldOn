"""Builds formal-English LEGITIMATE training messages from UD English-EWT (CC BY-SA 4.0): reviews, answers, newsgroup, weblog.
EXCLUDED: the 'email' genre (it comes from Enron emails, which is the independent evaluation corpus) and all dev/test splits.
Consecutive sentences of one document are joined into 100-600 character pseudo-messages. These are NOT real SMS/emails sent to a person; they teach the net that formal/long English is not itself a scam signal.
python3 -I tools/net/build_formal_negatives.py /home/claude/ud/ewt/en_ewt-ud-train.conllu data/train_cand/formal_ewt.jsonl"""
import sys, json, re, random
src, out = sys.argv[1], sys.argv[2]
docs, cur = {}, None
for line in open(src, encoding='utf-8'):
    if line.startswith('# sent_id = '):
        sid = line.split('=', 1)[1].strip(); cur = sid; gen = sid.split('-')[0]
    elif line.startswith('# text = ') and cur:
        gen = cur.split('-')[0]
        if gen == 'email': continue
        doc = re.sub(r'-\d+$', '', cur)
        docs.setdefault((gen, doc), []).append(line[9:].strip())
rng = random.Random(11); rows = []
for (gen, doc), sents in docs.items():
    i = 0
    while i < len(sents):
        target = rng.choice([100, 160, 250, 400, 600]); buf = ''
        while i < len(sents) and len(buf) < target: buf += (' ' if buf else '') + sents[i]; i += 1
        if 40 <= len(buf) <= 700: rows.append({'x': buf, 'y': 'legit', 'src': 'ud_ewt_' + gen})
rng.shuffle(rows)
with open(out, 'w', encoding='utf-8') as f:
    for r in rows: f.write(json.dumps(r, ensure_ascii=False) + '\n')
print(len(rows), 'messages; genres', {g: sum(1 for r in rows if r['src'].endswith(g)) for g in {r['src'][8:] for r in rows}})
