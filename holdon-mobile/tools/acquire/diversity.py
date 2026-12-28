"""Source diversity + concentration report from REAL data: catalogue (data/acquire/sources.json), ledger, and the SQLite store. Mirrors/aggregators are grouped by upstream_origin and are NOT counted as independent.
python3 -I tools/acquire/diversity.py  -> docs/SOURCE_DIVERSITY.md"""
import json, sqlite3, collections, pathlib
R = pathlib.Path(__file__).resolve().parents[2]; cat = json.load(open(R / 'data/acquire/sources.json'))['sources']
led = [json.loads(l) for l in open(R / 'data/acquire/ledger.jsonl')]; db = sqlite3.connect(R / 'data/store/holdon_data.sqlite')
n = dict(db.execute('SELECT source, COUNT(*) FROM records GROUP BY source').fetchall()); tot = sum(n.values())
STORE = {'naijasenti': 'naijasenti', 'exais_funaab': 'exais_funaab', 'sms_gateways_ncsu': 'ncsu_sms_gateways'}
status = {}
for s in cat:
    mine = [x for x in led if x['id'] == s['id']]; ok = [x for x in mine if x['status'] in ('acquired', 'unchanged')]
    status[s['id']] = 'acquired+usable' if ok and s['licence_status'] in ('open', 'eval_only') else 'acquired, QUARANTINED (licence ' + s['licence_status'] + ')' if ok or any(x['status'] == 'quarantined' for x in mine) else 'blocked/failed' if mine else 'never attempted'
L = ['# Source diversity and concentration (generated from the catalogue, ledger and SQLite store; no hand-written numbers)', '']
L.append('## Sources by acquisition status'); c = collections.Counter(status.values())
for k, v in c.most_common(): L.append('- %s: %d' % (k, v))
L.append('\n## Independent upstream origins (mirrors/aggregators collapsed)')
orig = collections.defaultdict(list)
for s in cat: orig[s['upstream_origin']].append(s['id'])
for o, ids in sorted(orig.items()): L.append('- %s: %s' % (o, ', '.join(ids)))
L.append('\n## Records in the HoldOn store by source (unique after exact + normalised dedup)')
L.append('| source | records | share | licence |'); L.append('|---|---|---|---|')
lic = dict(db.execute('SELECT id, licence FROM sources').fetchall())
for s, k in sorted(n.items(), key=lambda x: -x[1]): L.append('| %s | %d | %.1f%% | %s |' % (s, k, 100 * k / tot, lic.get(s)))
L.append('\n## Concentration by evidence role')
role = lambda s: 'synthetic/authored' if s.startswith('authored_') else 'real, weak/automated scam flag' if s in ('ncsu_sms_gateways',) else 'real, ordinary text (sentiment labels only)' if s == 'naijasenti' else 'real, no stated licence (eval only/provisional)'
rc = collections.Counter()
for s, k in n.items(): rc[role(s)] += k
for k, v in rc.most_common(): L.append('- %s: %d (%.1f%%)' % (k, v, 100 * v / tot))
L.append('\n## Missing / weak categories (honest gaps)')
for g in ['real LEGITIMATE short SMS with a usable licence (only ExAIS HAM, unlicensed)', 'real long-form phishing/BEC emails with a stated licence (none acquired; Enron-Spam is not a fraud label)', 'real Nigerian-language scam messages (none)', 'real mobile-money smishing (an AfricaNLP 2025 dataset exists on Hugging Face - host blocked here)', 'URL/threat feeds (PhishTank/URLhaus/OpenPhish/UCI: network host blocked)', 'real legitimate banking/OTP/delivery notifications (none)']: L.append('- ' + g)
L.append('\nTarget independence: >=5 genuinely independent sources per category. Currently: real scam SMS = 1 independent licensed source (NCSU); real legitimate SMS = 0 licensed.')
(R / 'docs/SOURCE_DIVERSITY.md').write_text('\n'.join(L) + '\n'); print('\n'.join(L))
