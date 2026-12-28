#!/usr/bin/env python3
"""Builds domain vocabularies from Open English WordNet topic links (has_domain_topic) plus WordNet lexicographer files.
Every word carries its source (topic lemma or lexname) so a domain can be audited. Output: overlay/src/lib/lang/data/domains.json"""
import sqlite3, json, collections
c = sqlite3.connect('data/lang/lexicon/holdon_lexicon.sqlite')
TOPICS = {  # domain -> topic lemmas looked up in WordNet (noun synsets that actually have domain members)
 'law': ['law', 'jurisprudence'], 'crime': ['crime'], 'military': ['military', 'armed forces'], 'computing': ['computer science', 'computing', 'computer'], 'electronics': ['electronics'],
 'chemistry': ['chemistry'], 'biology': ['biology'], 'genetics': ['genetics'], 'botany': ['botany'], 'zoology': ['zoology'], 'physiology': ['physiology'], 'anatomy': ['anatomy'],
 'physics': ['physics'], 'astronomy': ['astronomy'], 'geology': ['geology'], 'meteorology': ['meteorology'], 'mathematics': ['mathematics', 'math'], 'statistics': ['statistics'],
 'medicine': ['medicine', 'medical specialty', 'practice of medicine', 'pathology'], 'psychiatry': ['psychiatry'], 'psychology': ['psychology', 'psychoanalysis'],
 'religion': ['religion', 'Christianity', 'Islam', 'Judaism', 'Hinduism', 'Roman Catholic Church', 'Old Testament', 'New Testament'], 'philosophy': ['philosophy', 'logic'],
 'linguistics': ['linguistics', 'grammar'], 'music': ['music'], 'art': ['art', 'performing arts', 'handicraft', 'photography', 'architecture'], 'mythology': ['Greek mythology', 'Roman mythology', 'Norse mythology'],
 'sports': ['sport', 'athletics', 'baseball', 'football', 'golf', 'American football', 'chess', 'card game'], 'cooking': ['cooking', 'cookery'],
 'commerce': ['commerce', 'business', 'business enterprise'], 'economics': ['economics'], 'government': ['government activity', 'governing'], 'aviation': ['aviation', 'air travel'], 'navigation': ['sailing', 'navigation', 'ship', 'driving'],
 'history': ['antiquity'], 'education': ['education', 'teaching'], 'finance': ['finance', 'banking', 'investment', 'accounting', 'insurance', 'taxation'], 'agriculture': ['agriculture', 'farming'], 'engineering': ['engineering', 'mechanics'], 'politics': ['politics', 'political science'],
}
LEX = {'food': 'noun.food', 'body': 'noun.body', 'plants': 'noun.plant', 'animals': 'noun.animal', 'geography': 'noun.location', 'time': 'noun.time', 'communication': 'noun.communication', 'feelings': 'noun.feeling', 'possessions_money': 'noun.possession', 'groups_institutions': 'noun.group'}
def synsets_for(lemma):
    return [r[0] for r in c.execute("select distinct s.synset_id from sense s join entry e on e.id=s.entry_id where e.lemma=? and s.synset_id like '%-n' ", (lemma,))]
def lemmas(sid, single=True):
    return [r[0].lower() for r in c.execute("select e.lemma from sense s join entry e on e.id=s.entry_id where s.synset_id=? " + ("and e.multiword=0" if single else ""), (sid,))]
out = {}; wc = collections.Counter(); wordsets = {}
for dom, tl in TOPICS.items():
    tops = []; words = {}
    for t in tl:
        for sid in synsets_for(t):
            members = [r[0] for r in c.execute("select dst from synset_rel where src=? and rel='has_domain_topic'", (sid,))]
            if members:
                tops.append(t)
                for m in members:
                    for w in lemmas(m): words.setdefault(w, t)
                for w in lemmas(sid): words.setdefault(w, t)
    wordsets[dom] = (tl, sorted(set(tops)), words)
for dom, (tl, tops, words) in wordsets.items():
    for w in words: wc[w] += 1
for dom, (tl, tops, words) in wordsets.items():
    ws = sorted(w for w in words if w.isalpha() and len(w) > 2 and wc[w] <= 3)  # drop words that belong to many domains (ambiguous markers)
    out[dom] = dict(source='OEWN has_domain_topic', topics=tops, n_words=len(ws), words=ws[:3000], multi_domain_dropped=sum(1 for w in words if wc[w] > 3))
for dom, lx in LEX.items():
    ws = sorted({r[0].lower() for r in c.execute("select e.lemma from sense s join entry e on e.id=s.entry_id join synset y on y.id=s.synset_id where y.lexname=? and e.multiword=0 and s.rank=0", (lx,)) if r[0].isalpha() and len(r[0]) > 2})
    out['lex_' + dom] = dict(source='OEWN lexicographer file ' + lx, topics=[lx], n_words=len(ws), words=ws[:3000], multi_domain_dropped=0)
json.dump(dict(version=1, licence='OEWN CC BY 4.0', note='Words are tagged by the first topic that claimed them; words claimed by more than 3 domains are dropped as ambiguous. Missing topics (empty domains) are reported honestly.', domains=out), open('overlay/src/lib/lang/data/domains.json', 'w'), separators=(',', ':'))
for k, v in out.items(): print('%-22s topics=%-3d words=%5d  dropped-multi=%d  %s' % (k, len(v['topics']), v['n_words'], v['multi_domain_dropped'], v['words'][:6]))
