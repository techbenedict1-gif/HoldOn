"""Ingests Open English WordNet (WN-LMF XML, CC BY 4.0) into an indexed SQLite lexicon and a JSONL export.

    python3 tools/lang/build_lexicon.py /path/english-wordnet-2024.xml.gz

Outputs (data/lang/lexicon/):
    holdon_lexicon.sqlite   full indexed store (entries, senses, synsets, relations, forms, pronunciations, examples, meta)
    oewn_export.jsonl.gz    one JSON object per entry, consumed by tools/lang/build_packs.js
    ingest_report.json      verified counts (what was actually read, not advertised numbers)
Every row carries its source and licence through the `meta` table and the `source` column.
"""
import gzip, json, pathlib, sqlite3, sys, xml.etree.ElementTree as ET, collections, re, hashlib, time

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
OUT = ROOT / "data/lang/lexicon"
OUT.mkdir(parents=True, exist_ok=True)
src = pathlib.Path(sys.argv[1])
DC = "{https://globalwordnet.github.io/schemas/dc/}"
t0 = time.time()
sha = hashlib.sha256(src.read_bytes()).hexdigest()

db_path = OUT / "holdon_lexicon.sqlite"
if db_path.exists():
    db_path.unlink()
db = sqlite3.connect(db_path)
db.executescript("""
PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;
CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE entry(id TEXT PRIMARY KEY, lemma TEXT, lemma_lc TEXT, pos TEXT, n_senses INT, multiword INT, source TEXT);
CREATE TABLE form(entry_id TEXT, form TEXT, form_lc TEXT);
CREATE TABLE pron(entry_id TEXT, variety TEXT, ipa TEXT);
CREATE TABLE sense(id TEXT PRIMARY KEY, entry_id TEXT, synset_id TEXT, rank INT, subcat TEXT);
CREATE TABLE synset(id TEXT PRIMARY KEY, pos TEXT, lexname TEXT, definition TEXT, ili TEXT, n_members INT);
CREATE TABLE example(synset_id TEXT, text TEXT);
CREATE TABLE sense_rel(src TEXT, rel TEXT, dst TEXT);
CREATE TABLE synset_rel(src TEXT, rel TEXT, dst TEXT);
""")

entries, senses, synsets = [], [], []
cnt = collections.Counter()
export = gzip.open(OUT / "oewn_export.jsonl.gz", "wt", encoding="utf8")
sense_entry = {}
sense_syn = {}

ctx = ET.iterparse(gzip.open(src), events=("end",))
lex_meta = {}
batch = collections.defaultdict(list)
for _, el in ctx:
    tag = el.tag
    if tag == "LexicalEntry":
        lem = el.find("Lemma")
        w, pos = lem.get("writtenForm"), lem.get("partOfSpeech")
        eid = el.get("id")
        forms = [f.get("writtenForm") for f in el.findall("Form")]
        prons = [(p.get("variety") or "", (p.text or "").strip()) for lem2 in (lem,) for p in lem2.findall("Pronunciation")]
        prons += [(p.get("variety") or "", (p.text or "").strip()) for f in el.findall("Form") for p in f.findall("Pronunciation")]
        sn = []
        for r, s in enumerate(el.findall("Sense")):
            rels = [(x.get("relType"), x.get("target")) for x in s.findall("SenseRelation")]
            sn.append({"id": s.get("id"), "syn": s.get("synset"), "rank": r, "rels": rels, "subcat": s.get("{http://globalwordnet.github.io/schemas/wn#}subcat") or s.get("subcat") or ""})
            sense_entry[s.get("id")] = eid
            sense_syn[s.get("id")] = s.get("synset")
        multi = int(bool(re.search(r"[\s\-_]", w)))
        batch["entry"].append((eid, w, w.lower(), pos, len(sn), multi, "oewn-2024"))
        batch["form"] += [(eid, f, f.lower()) for f in forms]
        batch["pron"] += [(eid, v, ipa) for v, ipa in prons if ipa]
        for s in sn:
            batch["sense"].append((s["id"], eid, s["syn"], s["rank"], s["subcat"]))
            batch["sense_rel"] += [(s["id"], r, t) for r, t in s["rels"]]
        export.write(json.dumps({"id": eid, "w": w, "pos": pos, "forms": forms, "pron": sorted(set(ipa for _, ipa in prons)), "senses": [{"id": s["id"], "syn": s["syn"], "rels": s["rels"], "subcat": s["subcat"]} for s in sn]}, ensure_ascii=False) + "\n")
        cnt["entry"] += 1; cnt["sense"] += len(sn); cnt["form"] += len(forms); cnt["pron"] += len(prons)
        el.clear()
    elif tag == "Synset":
        sid = el.get("id")
        d = el.find("Definition")
        members = (el.get("members") or "").split()
        batch["synset"].append((sid, el.get("partOfSpeech"), el.get(DC + "subject") or el.get("lexfile") or "", (d.text or "").strip() if d is not None else "", el.get("ili") or "", len(members)))
        for ex in el.findall("Example"):
            batch["example"].append((sid, (ex.text or "").strip())); cnt["example"] += 1
        for r in el.findall("SynsetRelation"):
            batch["synset_rel"].append((sid, r.get("relType"), r.get("target"))); cnt["synset_rel"] += 1
        cnt["synset"] += 1
        el.clear()
    elif tag == "Lexicon":
        lex_meta = dict(el.attrib)

for table, rows in batch.items():
    n = len(rows[0])
    db.executemany(f"INSERT OR IGNORE INTO {table} VALUES ({','.join('?' * n)})", rows)
cnt["sense_rel"] = len(batch["sense_rel"])
db.executescript("""
CREATE INDEX i_entry_lc ON entry(lemma_lc); CREATE INDEX i_form ON form(form_lc); CREATE INDEX i_sense_entry ON sense(entry_id);
CREATE INDEX i_sense_syn ON sense(synset_id); CREATE INDEX i_ex ON example(synset_id);
CREATE INDEX i_srel ON sense_rel(src, rel); CREATE INDEX i_yrel ON synset_rel(src, rel); CREATE INDEX i_yrel_dst ON synset_rel(dst);
""")
meta = {"source": "Open English WordNet", "version": lex_meta.get("version", ""), "license": lex_meta.get("license", ""),
        "url": lex_meta.get("url", ""), "file_sha256": sha,
        "attribution": "Open English WordNet 2024 (McCrae et al.), CC BY 4.0, derived from Princeton WordNet 3.1 (https://wordnet.princeton.edu/license-and-commercial-use)",
        "ingested_by": "tools/lang/build_lexicon.py"}
db.executemany("INSERT INTO meta VALUES (?,?)", meta.items())
db.commit()
export.close()

pos_counts = dict(db.execute("SELECT pos, COUNT(*) FROM entry GROUP BY pos").fetchall())
rel_counts = dict(db.execute("SELECT rel, COUNT(*) FROM synset_rel GROUP BY rel ORDER BY 2 DESC").fetchall())
srel_counts = dict(db.execute("SELECT rel, COUNT(*) FROM sense_rel GROUP BY rel ORDER BY 2 DESC").fetchall())
lex = dict(db.execute("SELECT lexname, COUNT(*) FROM synset GROUP BY lexname ORDER BY 2 DESC").fetchall())
rep = {"verified_counts": dict(cnt), "entries_by_pos": pos_counts, "synset_relations": rel_counts, "sense_relations": srel_counts,
       "single_word_entries": db.execute("SELECT COUNT(*) FROM entry WHERE multiword=0").fetchone()[0],
       "multiword_entries": db.execute("SELECT COUNT(*) FROM entry WHERE multiword=1").fetchone()[0],
       "distinct_lowercase_lemmas": db.execute("SELECT COUNT(DISTINCT lemma_lc) FROM entry").fetchone()[0],
       "lexnames": lex, "meta": meta, "seconds": round(time.time() - t0, 1)}
(OUT / "ingest_report.json").write_text(json.dumps(rep, indent=1))
print(json.dumps({k: rep[k] for k in ("verified_counts", "entries_by_pos", "single_word_entries", "multiword_entries", "distinct_lowercase_lemmas", "seconds")}, indent=1))
print("sqlite MB", round(db_path.stat().st_size / 1e6, 1))
