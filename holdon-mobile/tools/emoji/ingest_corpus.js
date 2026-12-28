// Ingest the user-supplied emoji corpus (CSS custom property) into HoldOn's emoji KB coverage report.
// Usage: node tools/emoji/ingest_corpus.js [css]
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..','..');
const css=process.argv[2]||path.join(root,'data/emoji/holdon-emoji-corpus.css');
const txt=fs.readFileSync(css,'utf8');
const m=txt.match(/--holdon-emoji-corpus:\s*"([\s\S]*?)";/);
if(!m){console.error('corpus property not found');process.exit(1);}
const seg=new Intl.Segmenter('en',{granularity:'grapheme'});
const clusters=[...seg.segment(m[1])].map(s=>s.segment).filter(s=>/\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3/u.test(s));
const stripVS=s=>s.replace(/\uFE0F/g,'');
const kb=JSON.parse(fs.readFileSync(path.join(root,'overlay/src/lib/lang/data/emoji_kb.json'),'utf8')).kb;
const kbKeys=new Set(Object.keys(kb).flatMap(k=>[k,stripVS(k)]));
const uniq=[...new Set(clusters)];
const kind=c=>/^\p{Regional_Indicator}{2}$/u.test(c)?'flag':/\u200D/.test(c)?'zwj':/[\u{1F3FB}-\u{1F3FF}]/u.test(c)?'skin':/\u20E3/.test(c)?'keycap':/\u{E0020}-?/u.test(c)?'tagflag':'single';
const by={};const missing=[];
for(const c of uniq){const k=kind(c);by[k]=(by[k]||{total:0,covered:0});by[k].total++;
  if(kbKeys.has(c)||kbKeys.has(stripVS(c)))by[k].covered++;else missing.push({e:c,kind:k,cp:[...c].map(x=>x.codePointAt(0).toString(16)).join(' ')});}
const out={source:path.basename(css),rawClusters:clusters.length,uniqueClusters:uniq.length,duplicatesInCorpus:clusters.length-uniq.length,byKind:by,kbSize:Object.keys(kb).length,missingFromKB:missing.length,missing};
fs.writeFileSync(path.join(root,'models/emoji_corpus_coverage.json'),JSON.stringify(out,null,1));
fs.writeFileSync(path.join(root,'data/emoji/corpus_unique.json'),JSON.stringify(uniq));
console.log(JSON.stringify({rawClusters:out.rawClusters,unique:out.uniqueClusters,dups:out.duplicatesInCorpus,byKind:by,missing:out.missingFromKB},null,1));
console.log('sample missing:',missing.slice(0,25).map(x=>x.e).join(' '));
