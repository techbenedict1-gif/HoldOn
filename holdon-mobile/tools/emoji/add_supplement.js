// Adds emoji present in the user's corpus but absent from gemoji (Unicode 15.1/16 sequences).
// Names follow the Unicode standard names; marked s:"supplement" (authored, not from gemoji).
const fs=require('fs'),path=require('path');
const f=path.join(__dirname,'../../overlay/src/lib/lang/data/emoji_kb.json');
const j=JSON.parse(fs.readFileSync(f,'utf8'));
const S={
 '🙂\u200d↔':['head shaking horizontally','Smileys & Emotion',['no','disagree'],'15.1'],
 '🙂\u200d↕':['head shaking vertically','Smileys & Emotion',['yes','agree','nod'],'15.1'],
 '🐦\u200d🔥':['phoenix','Animals & Nature',['rebirth'],'15.1'],
 '🍋\u200d🟩':['lime','Food & Drink',[],'15.1'],
 '🍄\u200d🟫':['brown mushroom','Food & Drink',[],'15.1'],
 '⛓\u200d💥':['broken chain','Objects',['freedom','broken'],'15.1'],
 '🧑\u200d🧑\u200d🧒':['family: adult, adult, child','People & Body',['family'],'15.1'],
 '🧑\u200d🧑\u200d🧒\u200d🧒':['family: adult, adult, child, child','People & Body',['family'],'15.1'],
 '🧑\u200d🧒':['family: adult, child','People & Body',['family'],'15.1'],
 '🧑\u200d🧒\u200d🧒':['family: adult, child, child','People & Body',['family'],'15.1'],
};
let n=0;for(const[k,[nm,c,t,v]] of Object.entries(S)){if(!j.kb[k]){j.kb[k]={n:nm,c,t,v,s:'supplement'};n++;}}
j.count=Object.keys(j.kb).length;j.supplement='10 sequences from user emoji corpus not in gemoji; names per Unicode 15.1';
fs.writeFileSync(f,JSON.stringify(j));console.log('added',n,'count',j.count);
