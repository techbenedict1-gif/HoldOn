const fs=require('fs'),D=require(process.cwd()+'/overlay/src/lib/detect');
const rd=f=>fs.readFileSync(f,'utf8').split('\n').filter(Boolean).map(JSON.parse);
const sets={train:['ng','en_pcm','round2','round3'].flatMap(n=>rd('data/train/'+n+'.jsonl')),dev:rd('data/dev.jsonl'),sealed:rd('data/sealed.jsonl'),
 exais:rd('data/real_local/exais.jsonl').filter(r=>r.direction==='receive'&&!r.label_conflict).map(r=>({x:r.x,y:r.orig_label==='SPAM'?'spam':'legit',lang:'real'})),
 psy:rd('data/real_local/psyscam.jsonl').map(r=>({x:r.x,y:'scam',lang:'real'}))};
const out=fs.createWriteStream('/tmp/v1scores.jsonl');
for(const [k,rows] of Object.entries(sets))rows.forEach((r,i)=>{const a=D.assess(r.x);out.write(JSON.stringify({set:k,i,x:r.x,y:r.y,lang:r.lang,prob:a.prob,score:a.score,state:a.state,alarm:!!(a.alarm||a.state==='scam'||a.state==='warn')})+'\n')});
out.end();
