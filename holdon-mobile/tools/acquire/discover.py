#!/usr/bin/env python3 -I
"""Dataset discovery over the GitHub search API (the only dataset index reachable from this sandbox).
Writes data/acquire/candidates.jsonl (append-only, deduped by full_name). Licence class is derived from
GitHub's SPDX detection and is a *hint*; acquire.py's licence gate still decides.  Stdlib only.
Usage: discover.py [--queries file.json] [--max N]"""
import json,os,sys,time,urllib.request,urllib.parse,urllib.error
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CAND=os.path.join(ROOT,'data/acquire/candidates.jsonl')
QUERIES=[
 ("smishing dataset","scam_sms"),("sms phishing dataset","scam_sms"),("sms spam dataset","spam_sms"),
 ("phishing email dataset","phish_email"),("business email compromise dataset","bec"),
 ("scam messages dataset","scam_text"),("fraud sms dataset","scam_sms"),
 ("nigerian pidgin dataset","pidgin"),("nigerian email scam corpus","scam_email"),
 ("phishing urls dataset","urls"),("legitimate bank sms dataset","legit_sms"),
 ("mobile money fraud sms","scam_sms"),("african languages sms corpus","african"),
 ("enron email dataset","legit_email"),("spam email corpus","spam_email"),
 ("social engineering conversations dataset","scam_dialog"),("scam call transcripts dataset","scam_dialog"),
]
GOOD={'mit','apache-2.0','bsd-2-clause','bsd-3-clause','cc0-1.0','cc-by-4.0','cc-by-3.0','unlicense','odbl-1.0','isc','cc-by-sa-4.0','cc-by-sa-3.0','cdla-permissive-2.0','pddl-1.0'}
def lclass(spdx):
    if not spdx: return 'none'
    s=spdx.lower()
    if s in GOOD: return 'open'
    if 'nc' in s.split('-'): return 'noncommercial'
    if s.startswith(('gpl','agpl','lgpl')): return 'copyleft_review'
    return 'review'
def get(url):
    req=urllib.request.Request(url,headers={'Accept':'application/vnd.github+json','User-Agent':'holdon-discover'})
    tok=os.environ.get('GITHUB_TOKEN')
    if tok: req.add_header('Authorization','Bearer '+tok)
    with urllib.request.urlopen(req,timeout=30) as r: return json.load(r)
def do_import(path):
    seen=set()
    if os.path.exists(CAND):
        for l in open(CAND): seen.add(json.loads(l)['full_name'])
    n=0
    with open(CAND,'a') as out:
        for l in open(path):
            r=json.loads(l)
            if r['full_name'] in seen: continue
            r.setdefault('licence_class',lclass(r.get('spdx'))); r['via']='web_search'
            r['discovered_at']=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()); out.write(json.dumps(r)+'\n'); n+=1
    print('imported',n)
def main():
    if '--import' in sys.argv: return do_import(sys.argv[sys.argv.index('--import')+1])
    seen=set()
    if os.path.exists(CAND):
        for l in open(CAND): seen.add(json.loads(l)['full_name'])
    mx=int(sys.argv[sys.argv.index('--max')+1]) if '--max' in sys.argv else 15
    new=0;errs=0
    with open(CAND,'a') as out:
        for q,cat in QUERIES:
            url='https://api.github.com/search/repositories?'+urllib.parse.urlencode({'q':q,'per_page':mx,'sort':'stars'})
            try: res=get(url)
            except urllib.error.HTTPError as e:
                body=e.read().decode('utf8','replace')[:200]
                errs+=1; print('HTTP',e.code,q,body)
                if e.code==403 and 'No linked GitHub' in body:
                    print('GitHub search API unavailable (no linked account). Use `discover.py --import file.jsonl` with web-search finds.'); break
                if e.code in(403,429): time.sleep(30)
                continue
            except Exception as e: errs+=1; print('ERR',q,e); continue
            for it in res.get('items',[]):
                fn=it['full_name']
                if fn in seen: continue
                seen.add(fn); new+=1
                spdx=(it.get('license') or {}).get('spdx_id')
                if spdx=='NOASSERTION': spdx=None
                rec={'full_name':fn,'category':cat,'query':q,'description':it.get('description'),'spdx':spdx,
                     'licence_class':lclass(spdx),'stars':it['stargazers_count'],'size_kb':it['size'],
                     'pushed_at':it['pushed_at'],'archived':it['archived'],'fork':it['fork'],'topics':it.get('topics',[]),
                     'discovered_at':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())}
                out.write(json.dumps(rec)+'\n')
            time.sleep(7)
    print(f'new={new} total={len(seen)} errors={errs}')
main()
