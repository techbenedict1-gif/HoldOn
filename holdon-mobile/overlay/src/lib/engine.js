/* HoldOn detection engine. Same code as the HoldOn web app. No network, no keys. */

'use strict';
const esc=s=>String(s);

/* ---------- message rules ---------- */
const CRED='otp|one[- ]?time (?:pass)?(?:code|word)|verification code|passcode|pin|cvv|cvc|bvn|nin|password|security code|seed phrase|recovery phrase|private key|card number|secret code|login details';
const VERB='send|share|give|provide|confirm|tell|reply with|enter|verify|forward|read out|read';
const RULES=[
 {id:'cred',k:'credential',t:'Asks for a secret code',w:.62,neg:true,re:new RegExp('\\b(?:'+CRED+')\\b[^.\\n]{0,50}\\b(?:'+VERB+')\\b|\\b(?:'+VERB+')\\b[^.\\n]{0,50}\\b(?:'+CRED+')\\b','i'),
  why:'Real banks, exchanges and tax offices never ask you to share a code, PIN, password or recovery phrase. Those are the keys to your money.'},
 {id:'urg',k:'urgency',t:'Rushes you',w:.28,re:/\b(?:urgent(?:ly)?|immediately|right now|asap|within \d+ ?(?:hours?|hrs?|minutes?|mins?)|last chance|final (?:notice|warning)|expires? (?:today|soon|in)|act now|don'?t delay|before it'?s too late|today only|limited (?:time|slots|spots)|hurry)\b/i,
  why:'Pressure stops you from thinking and checking. Scammers rely on it. Real organisations give you time.'},
 {id:'acct',k:'threat',t:'Threatens your account',w:.34,re:/\b(?:account|card|sim|line|wallet|profile|number)\b[^.\n]{0,40}\b(?:suspend(?:ed)?|block(?:ed)?|clos(?:e|ed|ure)|deactivat(?:e|ed)|restrict(?:ed)?|lock(?:ed)?|terminat(?:e|ed)|compromis(?:e|ed)|frozen)\b|\b(?:unusual|suspicious) (?:login|sign[- ]?in|activity)\b/i,
  why:'Fear of losing access is a classic trigger. Your bank will not threaten you by text. Open the official app yourself instead.'},
 {id:'auth',k:'authority',t:'Claims to be an authority',w:.1,re:/\b(?:central bank|cbn|efcc|police|interpol|fbi|irs|hmrc|nimc|firs|customs|immigration|court|tax (?:office|authority)|revenue service|bank security|fraud (?:team|department)|security team|help ?desk|apple support|microsoft support)\b/i,
  why:'Impersonating banks, police or tax offices makes people obey. Anyone can type those names.'},
 {id:'pay',k:'payment',t:'Wants untraceable payment',w:.42,re:/\b(?:gift ?cards?|itunes card|google play card|steam card|western union|moneygram|cash ?app|zelle|recharge cards?|airtime)\b/i,
  why:'Gift cards, crypto and cash apps are hard to reverse. No real bill, tax or prize is paid this way.'},
 {id:'fee',k:'advance',t:'Asks for a fee first',w:.45,re:/\b(?:processing|clearance|release|registration|activation|insurance|customs|admin(?:istrative)?|unlock|tax|application) fee\b|\bpay (?:a |the )?(?:small )?fee\b|\bfee\b[^.\n]{0,30}\b(?:release|claim|receive|unlock|start)\b/i,
  why:'Prizes, jobs, loans and inheritances that need a payment first are advance-fee scams. The money is the whole point.'},
 {id:'prize',k:'bait',t:'Promises a prize',w:.45,re:/\b(?:you(?:'ve| have) (?:been )?(?:won|selected|chosen)|congratulations[^.\\n]{0,40}\\b(?:won|winner|selected|chosen|lucky|prize|reward|claim)\\b|(?:lucky )?winner of|lottery|jackpot|claim (?:your )?(?:prize|reward|gift|winnings)|free (?:iphone|gift|money|data)|giveaway|palliative)\b/i,
  why:'You cannot win a contest you never entered. Surprise rewards are bait to collect your details or a fee.'},
 {id:'inv',k:'bait',t:'Too-good returns',w:.42,re:/\b(?:guaranteed (?:returns?|profit)|double your (?:money|investment)|\d{2,}% (?:daily|weekly|monthly|returns?)|risk[- ]free|passive income|get rich|forex (?:signals?|trading)|trading (?:bot|signals?)|crypto (?:investment|mining)|investment (?:opportunity|plan))\b/i,
  why:'Guaranteed or very high returns do not exist. Early small payouts are used to make you invest more.'},
 {id:'job',k:'bait',t:'Easy-money job',w:.38,re:/\b(?:work from home|part[- ]time (?:job|work)|no experience (?:needed|required)|hiring now|earn [^.\n]{0,20}(?:daily|per day|per task|weekly)|like (?:and|&) (?:subscribe|share)|complete (?:simple )?tasks?|task(?:s)? (?:to|and) earn)\b/i,
  why:'Real employers do not pay big money for liking videos or simple tasks. These jobs end with you paying to "unlock" earnings.'},
 {id:'sec',k:'secrecy',t:'Tells you to keep it secret',w:.36,re:/\b(?:don'?t (?:tell|inform|share with|let)|keep (?:this|it) (?:secret|confidential|between us|private)|do not (?:tell|disclose|inform)|tell no one|nobody (?:must|should) know|stay on the (?:line|call)|(?:keep|be) discreet)\b/i,
  why:'Secrecy cuts you off from the people who could say "this is a scam." Genuine requests can be checked with anyone.'},
 {id:'rem',k:'access',t:'Wants control of your device',w:.55,re:/\b(?:anydesk|teamviewer|ultraviewer|quick ?support|remote (?:access|desktop|control|session)|install (?:this|the|our) (?:app|software|apk)|download (?:this|the|our) (?:app|apk)|\.apk)\b/i,
  why:'Remote-access apps let a stranger see your screen and move your money. Never install an app because someone told you to.'},
 {id:'fam',k:'emotion',t:'Pretends to be someone close',w:.34,re:/\b(?:hi|hello|hey),? (?:mum|mom|dad|mummy|daddy)\b|\bnew number\b|\blost my phone\b|\bphone (?:fell|broke|is broken|got stolen)\b/i,
  why:'"Hi Mum" and "new number" messages copy a loved one. Call the real person on the old number before doing anything.'},
 {id:'del',k:'bait',t:'Fake delivery problem',w:.32,re:/\b(?:package|parcel|delivery|shipment|courier|dhl|fedex|ups|usps|royal mail)\b[^.\n]{0,60}\b(?:held|failed|unable|reschedul\w*|address|fee|customs|pay|confirm|click)\b/i,
  why:'Fake delivery texts ask for a small fee or your card details. Track parcels only in the shop or courier\'s official app.'},
 {id:'thr',k:'threat',t:'Threatens arrest or legal action',w:.4,re:/\b(?:arrest(?:ed)?|warrant|legal action|prosecut(?:e|ion)|lawsuit|jail|prison|penalty|criminal (?:charges|case)|money laundering|your (?:name|number|account) (?:is|was|has been) (?:linked|used|involved))\b/i,
  why:'Real authorities do not demand payment or secrecy over the phone. Threats are meant to make you panic.'},
 {id:'loan',k:'bait',t:'Instant loan offer',w:.3,re:/\b(?:instant loan|loan (?:is )?approved|pre-?approved|no collateral|loan offer|credit limit increase)\b/i,
  why:'Unrequested loan offers often lead to upfront fees or apps that steal your contacts and photos.'},
 {id:'sex',k:'threat',t:'Blackmail',w:.55,re:/\b(?:your (?:nude|intimate|private) (?:photos?|videos?)|expose you|send (?:them )?to your (?:contacts|family|friends)|i (?:have|recorded) (?:you|your))\b/i,
  why:'Paying a blackmailer never ends it. Stop replying, keep the evidence and get help (see the "It happened" tab).'},
 {id:'wal',k:'credential',t:'Crypto wallet trap',w:.5,re:/\b(?:connect (?:your )?wallet|airdrop|claim (?:your )?(?:airdrop|tokens?)|validate (?:your )?wallet|wallet (?:sync|validation))\b/i,
  why:'Fake airdrops and wallet "validation" pages drain your funds the moment you connect.'},
 {id:'bec',k:'authority',t:'Changed bank details',w:.5,re:/\b(?:new (?:bank|account) (?:details|number)|chang(?:ed?|ing) (?:of )?(?:bank|account) (?:details|number)|updated (?:bank|payment) details)\b/i,
  why:'Fraudsters impersonate bosses and suppliers to redirect payments. Confirm changes by phoning a number you already have.'},
 {id:'greet',k:'authority',t:'Impersonal greeting',w:.1,re:/\b(?:dear (?:customer|user|client|beneficiary|friend|sir\/?madam|account holder|winner)|valued customer)\b/i,
  why:'Companies you deal with use your name. Mass-sent scams do not know it.'},
 {id:'clk',k:'link',t:'Tells you to tap a link',w:.2,re:/\b(?:click|tap|open|visit|follow|log ?in|sign ?in|verify|update|confirm)\b[^.\n]{0,25}\b(?:link|here|below|now)\b/i,
  why:'Scam links look real. Go to the site or app yourself instead of using the link.'},
 {id:'mon',k:'payment',t:'Asks you to send money',w:.2,re:/\b(?:send|transfer|wire|deposit|pay)\b[^.\n]{0,30}(?:₦|\$|£|€|#\s?\d|ngn|usd|naira|dollars?|\b\d{3,})|\b(?:pay|send|transfer|buy)\b[^.\n]{0,20}\b(?:bills?|money|cash|airtime|gift cards?)\b[^.\n]{0,15}\bfor me\b/i,
  why:'Any message that starts with a stranger or surprise and ends with "send money" deserves a full stop.'},
 {id:'chan',k:'secrecy',t:'Moves you to a private chat',w:.22,re:/\b(?:contact|message|text|chat|reach|add|dm|join)\b[^.\n]{0,25}\b(?:whatsapp|telegram|signal)\b|\b(?:whatsapp|telegram|signal)\b[^.\n]{0,20}\b(?:number|link|group|channel|\+?\d{6,})/i,
  why:'Scammers push you to private apps where there are no filters and no record.'}
];
const NEG=/(?:never|not|don'?t|do not|won'?t|no one|nobody|without)\s*$/i;

/* ---------- link analysis ---------- */
const SHORT=new Set(['bit.ly','tinyurl.com','t.co','goo.gl','is.gd','cutt.ly','rebrand.ly','shorturl.at','ow.ly','buff.ly','tiny.cc','rb.gy','s.id','t.ly','v.gd','bl.ink']);
const BADTLD=new Set(['zip','mov','top','xyz','click','link','icu','cfd','sbs','buzz','rest','gq','tk','ml','ga','cf','work','support','vip','monster','quest','cyou','bond','lol','cam','date','loan','win','bid','stream','download','racing','review','party','trade','webcam']);
const SLD=new Set(['co.uk','org.uk','gov.uk','ac.uk','com.ng','org.ng','gov.ng','edu.ng','net.ng','com.au','net.au','org.au','gov.au','co.za','org.za','gov.za','co.ke','go.ke','or.ke','co.in','gov.in','nic.in','com.br','co.jp','com.sg','com.gh','gov.gh','co.nz','com.pk']);
const BRANDS={paypal:['paypal.com','paypal.me','paypalobjects.com'],google:['google.com','gmail.com','googleusercontent.com','googleapis.com','youtube.com','g.co'],apple:['apple.com','icloud.com'],amazon:['amazon.com','amazon.co.uk','amazon.in','amazon.de','amazon.ca'],microsoft:['microsoft.com','live.com','office.com','microsoftonline.com'],facebook:['facebook.com','fb.com'],instagram:['instagram.com'],whatsapp:['whatsapp.com','wa.me'],netflix:['netflix.com'],dhl:['dhl.com','dhl.de'],fedex:['fedex.com'],usps:['usps.com'],binance:['binance.com'],coinbase:['coinbase.com'],metamask:['metamask.io'],chase:['chase.com'],wellsfargo:['wellsfargo.com'],bankofamerica:['bankofamerica.com'],hsbc:['hsbc.com','hsbc.co.uk'],barclays:['barclays.co.uk','barclays.com'],paystack:['paystack.com'],flutterwave:['flutterwave.com'],opay:['opay.com','opayweb.com'],palmpay:['palmpay.com'],moniepoint:['moniepoint.com'],gtbank:['gtbank.com','gtco.com'],zenithbank:['zenithbank.com'],firstbank:['firstbanknigeria.com'],mtn:['mtn.com','mtn.ng','mtnonline.com'],airtel:['airtel.com','airtel.africa','airtel.in'],jumia:['jumia.com.ng','jumia.com']};
const KEYW=/(?:login|signin|verify|secure|update|account|wallet|claim|bonus|billing|unlock|confirm|reward|support)/;

function lev(a,b){const m=a.length,n=b.length;if(!m)return n;if(!n)return m;let p=Array.from({length:n+1},(_,i)=>i);for(let i=1;i<=m;i++){const c=[i];for(let j=1;j<=n;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}return p[n]}
const leet=s=>s.replace(/0/g,'o').replace(/1/g,'l').replace(/3/g,'e').replace(/5/g,'s').replace(/rn/g,'m').replace(/vv/g,'w').replace(/[-_]/g,'');
function regDomain(h){const p=h.split('.');if(p.length<=2)return h;const l2=p.slice(-2).join('.');return(SLD.has(l2)&&p.length>=3)?p.slice(-3).join('.'):l2}

function analyzeURL(raw){
  let s=String(raw).trim().replace(/[),.;!?]+$/,'');
  if(!s)return null;
  const hadScheme=/^[a-z][a-z0-9+.-]*:\/\//i.test(s);
  let u;try{u=new URL(hadScheme?s:'https://'+s)}catch(e){return{raw:s,bad:true,host:s,score:0,flags:[{w:0,text:'This does not look like a valid web address.'}]}}
  const host=u.hostname.toLowerCase().replace(/\.$/,'');
  const flags=[];const add=(w,text)=>flags.push({w,text});
  const reg=regDomain(host);const label=reg.split('.')[0];const tld=host.split('.').pop();
  if(hadScheme&&u.protocol==='http:')add(.2,'Not encrypted (http). Real login and payment pages use https.');
  if(!/^https?:$/.test(u.protocol))add(.4,'Unusual link type ('+esc(u.protocol)+').');
  if(u.username||u.password)add(.6,'Contains an @ trick. Everything before the @ is ignored, so the real site is the part after it.');
  if(/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host)||/^\[.*\]$/.test(host)||/^0x[0-9a-f]+$/i.test(host)||/^\d+$/.test(host))add(.55,'Uses a number instead of a website name. Legitimate companies do not do this.');
  const sub0=host.slice(0,host.length-reg.length);
  if(sub0&&/\.(?:com|net|org|gov|edu)\./.test('.'+sub0))add(.5,'Puts a real-looking name in front of the true site. The real domain is '+esc(reg)+'.');
  if(host.includes('xn--'))add(.5,'Contains look-alike characters (punycode) that can imitate a real brand.');
  if(SHORT.has(host)||SHORT.has(reg))add(.3,'Shortened link. You cannot see where it goes. Ask for the full link or search the company yourself.');
  if(BADTLD.has(tld))add(.3,'Ends in .'+esc(tld)+', a cheap ending that scammers favour.');
  if(host.split('.').length>4)add(.2,'Many sub-parts in the address, a trick to hide the real domain.');
  if((label.match(/-/g)||[]).length>=2)add(.2,'Lots of hyphens in the name, typical of throwaway scam sites.');
  if(u.pathname.length+u.search.length>90)add(.1,'Very long address with a lot of hidden detail.');
  let brandHit=false;const toks=host.split(/[.\-_]/).map(leet).filter(Boolean);const nl=leet(label);
  for(const b in BRANDS){
    if(BRANDS[b].includes(reg)||(label===b&&!BADTLD.has(tld))){brandHit=true;continue}
    if(b.length>=4&&toks.includes(b)){add(.65,'Uses the name "'+b+'" but belongs to someone else. The real site is '+esc(BRANDS[b][0])+'.');brandHit=true;break}
    if(b.length>=5&&nl!==b&&(nl.startsWith(b)||nl.endsWith(b))&&KEYW.test(nl)){add(.6,'Looks like "'+b+'" with extra words added, but it belongs to someone else. The real site is '+esc(BRANDS[b][0])+'.');brandHit=true;break}
    const d=lev(nl,b);
    if(b.length>=5&&d>0&&d<=(b.length>=8?2:1)){add(.65,'Spelled almost like "'+b+'" but it is a different site. The real one is '+esc(BRANDS[b][0])+'.');brandHit=true;break}
  }
  if(!brandHit&&KEYW.test(host))add(.25,'Uses words like login, verify or claim in the address. Scam pages love these.');
  let keep=1;flags.forEach(f=>keep*=1-f.w);
  const score=Math.min(99,Math.round((1-keep)*100));
  const sub=host.slice(0,host.length-reg.length);
  return{raw:s,host,reg,sub,score,flags,official:brandHit&&!flags.some(f=>f.w>=.5)};
}
function extractLinks(t){
  const re=/(?:https?:\/\/|www\.)[^\s<>"']+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|ng|info|xyz|top|click|link|site|online|club|icu|vip|buzz|cfd|sbs|shop|live|co|io|me|ly|app|gl|ee|cc)(?:\/[^\s<>"']*)?/gi;
  const out=[];let m;while((m=re.exec(t))){if(/@/.test(m[0])&&!/^https?:/i.test(m[0]))continue;out.push(m[0])}
  return[...new Set(out)].slice(0,6);
}

/* ---------- message analysis ---------- */
function markText(text,ranges){
  const rs=ranges.slice().sort((a,b)=>a[0]-b[0]||b[1]-a[1]);const out=[];let pos=0;
  for(const[s,e,w]of rs){if(s<pos||e<=s)continue;out.push(esc(text.slice(pos,s)));out.push('<mark'+(w>=.4?' class="hi"':'')+'>'+esc(text.slice(s,e))+'</mark>');pos=e}
  out.push(esc(text.slice(pos)));return out.join('');
}
function nextSteps(r){
  const s=[];
  if(r.score<15)return['A clean result does not prove safety. If it asks for money, a code or a login, confirm through the official app or a number you find yourself.','If you were not expecting it at all, treat it as suspicious anyway.'];
  s.push('Do not reply, tap links or call numbers inside the message.');
  if(r.hasId('cred'))s.push('Never share OTPs, PINs, passwords or recovery phrases. No real organisation asks for them.');
  if(r.has('payment')||r.has('advance'))s.push('Do not pay. Real prizes, jobs and refunds never charge you first or ask for gift cards or crypto.');
  if(r.hasId('rem'))s.push('Do not install any app or let anyone control your phone or computer.');
  if(r.hasId('fam'))s.push('Call the real person on the number you already have. Agree a family code word (Learn tab).');
  if(r.links.length)s.push('If it might be real, open the official app or type the website address yourself.');
  s.push('Block the sender and report it. The "It happened" tab lists where to report in your country.');
  return s;
}
/* ---------- password ---------- */
const COMMON=['password','123456','12345678','123456789','qwerty','abc123','111111','iloveyou','admin','welcome','monkey','dragon','letmein','football','login','passw0rd','password1','1234567890','000000','qwerty123','nigeria','naija','lagos','chelsea','arsenal','freedom','blessing','jesus','godisgood','flower','sunshine','princess'];
function pwScore(p){
  if(!p)return{bits:0,label:'',lvl:0,pct:0,tips:[]};
  let pool=0;if(/[a-z]/.test(p))pool+=26;if(/[A-Z]/.test(p))pool+=26;if(/\d/.test(p))pool+=10;if(/[^A-Za-z0-9]/.test(p))pool+=32;
  let bits=p.length*Math.log2(pool||1);const tips=[];
  const low=p.toLowerCase();
  if(COMMON.some(c=>low===c||low.replace(/\d+$/,'')===c)){bits=Math.min(bits,10);tips.push('This is among the most guessed passwords in the world.')}
  if(/(.)\1{2,}/.test(p)){bits*=.7;tips.push('Repeated characters make it easier to guess.')}
  if(/(?:0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf)/i.test(p)){bits*=.7;tips.push('Keyboard or number runs are the first thing attackers try.')}
  if(/(?:19|20)\d\d$/.test(p)){bits*=.85;tips.push('A year at the end is very common and easy to guess.')}
  if(p.length<12)tips.push('Aim for at least 12 characters. Length beats complexity.');
  bits=Math.max(0,Math.round(bits));
  const lvl=bits<28?3:bits<40?2:bits<64?1:0;
  const label=['Strong','Okay, could be longer','Weak','Very weak'][lvl];
  return{bits,label,lvl,pct:Math.min(100,Math.round(bits/80*100)),tips};
}
let HOME=null,BLOCK=[];
function negated(t,i){return /\b(?:never|do not|don'?t|must not|should not|cannot|can'?t|won'?t|will not)\s+(?:\w+\s+)?$|\b(?:never|not)\s+(?:ask|asks|request|requests|require|requires|call|text|email|tell)\b[^.\n]{0,25}$|\b(?:no one|nobody)\b[^.\n]{0,25}$/i.test(t.slice(Math.max(0,i-60),i))}
RULES.push(
 {id:'rom',k:'emotion',t:'Romance or sympathy hook',w:.22,re:/\b(?:my love|darling|beloved|soulmate|widow(?:er)?|deployed|oil rig|inheritance|trust fund|stuck (?:at|in|abroad)|can'?t access my (?:funds|account)|i have fallen for you)\b/i,why:'Scammers build affection or sympathy first, then ask for money. Never send money to someone you have not met in person.'},
 {id:'ml',k:'threat',t:'Warning words in another language',w:.35,re:/\b(?:compte (?:bloqu|suspendu)\w*|code de v[eé]rification|cuenta (?:bloqueada|suspendida)|c[oó]digo de verificaci[oó]n|verifique su cuenta|your account don (?:block|close)|abeg (?:send|confirm)|oga (?:send|pay))/i,why:'The same account-block and code tricks are used in French, Spanish and Pidgin messages.'}
);
const CC={'1':'the US, Canada or the Caribbean','7':'Russia or Kazakhstan','20':'Egypt','27':'South Africa','33':'France','34':'Spain','39':'Italy','44':'the UK','49':'Germany','52':'Mexico','55':'Brazil','60':'Malaysia','61':'Australia','62':'Indonesia','63':'the Philippines','65':'Singapore','81':'Japan','82':'South Korea','86':'China','90':'Turkey','91':'India','92':'Pakistan','94':'Sri Lanka','212':'Morocco','213':'Algeria','216':'Tunisia','220':'Gambia','221':'Senegal','225':"Cote d'Ivoire",'230':'Mauritius','231':'Liberia','232':'Sierra Leone','233':'Ghana','234':'Nigeria','237':'Cameroon','243':'DR Congo','244':'Angola','250':'Rwanda','251':'Ethiopia','254':'Kenya','255':'Tanzania','256':'Uganda','260':'Zambia','263':'Zimbabwe','351':'Portugal','353':'Ireland','358':'Finland','380':'Ukraine','420':'Czechia','880':'Bangladesh','966':'Saudi Arabia','971':'the UAE','972':'Israel','977':'Nepal'};
const WANGIRI=new Set(['242','246','264','268','284','345','441','473','649','664','721','758','767','784','809','829','849','868','869','876']);
function extractPhones(t){const out=[];const re=/(?:\+|\b00)?\d[\d\s().-]{7,17}\d/g;let m;while((m=re.exec(t))){const raw=m[0].trim();const d=raw.replace(/\D/g,'');if(d.length<8||d.length>15)continue;if(!/^(?:\+|00|0)/.test(raw)&&d.length<10)continue;out.push(raw)}return[...new Set(out)].slice(0,4)}
function analyzePhone(raw,home,claim){
  const s=String(raw).trim();let d=s.replace(/\D/g,'');const explicit=/^(?:\+|00)/.test(s);
  if(/^00/.test(s))d=d.slice(2);
  let cc=null;
  if(explicit)cc=[3,2,1].map(n=>d.slice(0,n)).find(p=>CC[p])||null;
  else if(d.startsWith('0')&&home){d=home+d.slice(1);cc=home}
  const flags=[];const add=(w,text)=>flags.push({w,text});const country=cc?CC[cc]:null;
  if(!cc)add(0,'Could not tell which country this number is from.');
  if(cc&&explicit&&home&&cc!==home)add(.25,'International number from '+country+'. Local banks, police and couriers rarely call from abroad.');
  if(cc==='1'){const ac=d.slice(1,4);if(WANGIRI.has(ac))add(.4,'This area code is often used for "one ring" callback scams. Do not call back.')}
  if(cc==='44'){const r=d.slice(2);if(/^9/.test(r))add(.35,'Premium-rate number. Calling or replying can cost a lot.');if(/^70/.test(r))add(.3,'Personal-redirect number (070). Often used to hide who is behind it.')}
  if(!explicit&&d.length<=6)add(.2,'Short code. Sender names can be faked, so only trust it if you signed up.');
  if(claim&&['bank','gov','courier'].includes(claim)&&cc&&home&&cc!==home)add(.35,'They say they are a local organisation but the number is from '+country+'.');
  if(claim==='family')add(.3,'If this is someone you know on a new number, call their old number before replying.');
  let keep=1;flags.forEach(f=>keep*=1-f.w);const score=Math.min(99,Math.round((1-keep)*100));
  return{digits:d,cc,country,flags,score,risky:score>=25,explicit};
}
function blockMatch(kind,v){v=String(v).toLowerCase();return BLOCK.find(b=>b.k===kind&&(kind==='phone'?(v.length>=8&&b.v.slice(-9)===v.slice(-9)):(v===b.v||v.endsWith('.'+b.v))))}
const FAMS=[
 {n:'Bank impersonation',ids:['cred','acct','auth','urg','clk','ml'],book:0,next:'They will ask you to read out a code or confirm details, then push you to move money to a "safe account".',verify:'Ignore the message. Call the number printed on your card or open your banking app yourself.'},
 {n:'Fake investment',ids:['inv','chan','mon','pay'],book:1,next:'Small early "profits", then pressure to deposit more, then fees to withdraw.',verify:'Check the firm on your regulator\'s official register. Never pay to withdraw.'},
 {n:'Crypto wallet trap',ids:['wal'],book:13,next:'A page asks you to connect your wallet or enter a recovery phrase, then drains it.',verify:'Never type a recovery phrase into a website. Reach projects only through links you found yourself.'},
 {n:'Romance or long-con friendship',ids:['rom','mon','sec'],book:2,next:'Weeks of affection, then a crisis that needs money.',verify:'Ask for a live video call and reverse-image search their photos. Never send money to someone you have not met.'},
 {n:'Fake job or task offer',ids:['job','fee','chan'],book:3,next:'Easy early tasks and small payouts, then deposits to "unlock" earnings.',verify:'Find the company on its official site and contact HR there. Never pay to get a job.'},
 {n:'Family emergency impersonation',ids:['fam','mon','sec','urg'],book:5,next:'A request for urgent money plus a reason you cannot call.',verify:'Call the person on the number you already have, or ask for your family code word.'},
 {n:'Tech support and remote access',ids:['rem','auth'],book:6,next:'They ask you to install a remote tool, then open your banking.',verify:'Close the page or hang up. Real companies do not cold-call about viruses.'},
 {n:'Police, tax or government threat',ids:['thr','auth','pay','sec'],book:7,next:'Threats grow until you pay by gift card, crypto or transfer.',verify:'Hang up and contact the agency using a number from its official website.'},
 {n:'Fake delivery or fee text',ids:['del','clk','fee'],book:8,next:'A page collects your card details for a small fee.',verify:'Track the parcel in the shop or courier\'s own app.'},
 {n:'Prize or giveaway',ids:['prize','fee','clk'],book:9,next:'A fee or personal details are requested to release the prize.',verify:'Check the brand\'s official page. Real winners never pay.'},
 {n:'Predatory loan',ids:['loan','fee'],book:10,next:'Fees up front, then harassment and contact scraping.',verify:'Use only licensed lenders listed by your regulator.'},
 {n:'Boss or supplier impersonation',ids:['bec','auth','urg','pay'],book:11,next:'Pressure to pay a new account or buy gift cards quickly.',verify:'Phone the person on a number you already have before paying.'},
 {n:'Blackmail',ids:['sex'],book:12,next:'Countdown threats and escalating demands. Payment does not end it.',verify:'Do not pay. Screenshot, block and report.'}
];
const GENERIC=new Set(['urg','auth','clk','mon','sec','chan','pay','ml']);
function classify(r){let best=null,bs=0;const ids=new Set(r.hits.map(h=>h.r.id));
 for(const f of FAMS){const m=f.ids.filter(i=>ids.has(i));if(!m.some(i=>!GENERIC.has(i)))continue;const sc=m.reduce((a,i)=>a+(RULES.find(x=>x.id===i)||{w:0}).w,0);if(sc>bs){bs=sc;best=f}}
 return bs>=.3?best:null}
const STAGES=['Hook','Trust','The ask','Pressure','Drain'];
function stageOf(r){const a=['cred','pay','fee','mon','rem','wal','bec'].some(i=>r.hasId(i));const p=r.hasId('urg')||r.has('threat')||r.hasId('sec');let s=0;if(r.has('authority')||r.has('emotion')||r.has('bait'))s=1;if(a)s=2;if(a&&p)s=3;return s}
function analyzeText(text){
  const hits=[],ranges=[];
  for(const r of RULES){
    const g=new RegExp(r.re.source,'gi');let m,found=null;
    while((m=g.exec(text))){
      if(m[0].length===0){g.lastIndex++;continue}
      if(r.neg&&negated(text,m.index))continue;
      if(!found)found={r,match:m[0].trim()};
      ranges.push([m.index,m.index+m[0].length,r.w]);
    }
    if(found)hits.push(found);
  }
  const links=extractLinks(text).map(analyzeURL).filter(Boolean);
  const phones=extractPhones(text).map(p=>analyzePhone(p,HOME));
  const blk=[];
  links.forEach(l=>{if(l.host&&blockMatch('domain',l.host)){blk.push(l.host);l.score=95;l.flags.unshift({w:.9,text:'This site is on your personal blocklist.'})}});
  phones.forEach(p=>{if(blockMatch('phone',p.digits)){blk.push('+'+p.digits);p.score=95;p.flags.unshift({w:.9,text:'This number is on your personal blocklist.'})}});
  if(blk.length)hits.push({r:{id:'blk',k:'link',t:'On your blocklist',w:.9,why:'You flagged this before. Treat it as a scam.'},match:blk.join(', ')});
  let keep=1;hits.forEach(h=>keep*=1-h.r.w);
  links.forEach(l=>keep*=1-l.score/100*.8);phones.forEach(p=>{if(p.risky)keep*=.8});
  const letters=text.replace(/[^A-Za-z]/g,'');
  const caps=letters.length>25&&(text.replace(/[^A-Z]/g,'').length/letters.length)>.5;
  if(caps){keep*=.9;hits.push({r:{id:'caps',k:'urgency',t:'Shouting in capitals',w:.1,why:'Lots of capitals and exclamation marks are used to create alarm.'},match:'ALL CAPS'})}
  let score=Math.round((1-keep)*100);
  const has=k=>hits.some(h=>h.r.k===k);const hasId=i=>hits.some(h=>h.r.id===i);
  if(hasId('cred'))score=Math.max(score,80);
  if(hasId('rem')||hasId('sex'))score=Math.max(score,75);
  if(hasId('blk')||links.some(l=>l.score>=60))score=Math.max(score,hasId('blk')?90:70);
  score=Math.min(99,score);if(!hits.length&&!links.length&&!phones.some(p=>p.risky))score=Math.min(score,4);
  const lvl=score>=70?3:score>=40?2:score>=15?1:0;
  hits.sort((a,b)=>b.r.w-a.r.w);
  const res={score,lvl,hits,links,phones,ranges,has,hasId,text};
  res.family=classify(res);res.stage=stageOf(res);return res;
}
/* ---- extra rules: scholarship, overpayment, fake payment proof, charity, fake support, token approvals ---- */
RULES.push(
 {id:'sch',k:'bait',t:'Scholarship, grant or visa offer',w:.34,re:/\b(?:scholarship|grant|bursary|visa sponsorship|work permit|admission letter|funding)\b[^.\n]{0,60}\b(?:fee|pay|deposit|apply now|selected|approved|claim|limited)\b/i,why:'Real scholarships and grants never charge to "release" money. Check the official programme site yourself.'},
 {id:'over',k:'payment',t:'Overpayment or refund trick',w:.42,re:/\b(?:over-?paid|sent (?:too much|extra)|send back the (?:difference|balance|excess)|refund (?:the )?(?:difference|excess)|pay (?:the )?shipping agent|my (?:shipping|pickup) agent|courier will (?:pick|collect))\b/i,why:'Fake buyers "overpay" and ask for the difference back. The first payment is fake or reversed.'},
 {id:'rcpt',k:'payment',t:'Fake payment proof pressure',w:.4,re:/\b(?:payment (?:has been )?(?:sent|made|confirmed)|credit alert|transfer (?:successful|done)|see (?:the )?(?:screenshot|receipt)|check your (?:account|app) now)\b[^.\n]{0,60}\b(?:release|send|ship|dispatch|deliver|hand over)\b/i,why:'Screenshots of receipts and alerts are easily faked. Release goods only after the money shows in YOUR own bank app.'},
 {id:'char',k:'emotion',t:'Fake charity appeal',w:.3,re:/\b(?:donat(?:e|ion)s?|help (?:the )?(?:victims|orphans|flood|earthquake|surgery|operation)|urgent fundrais\w+)\b[^.\n]{0,60}\b(?:send|transfer|account|bitcoin|usdt|gift card|whatsapp)\b/i,why:'Scammers copy real disasters and sick children. Give only through charities you find yourself.'},
 {id:'supp',k:'authority',t:'Fake customer care',w:.28,re:/\b(?:customer (?:care|service|support)|support agent|helpline)\b[^.\n]{0,50}\b(?:whatsapp|telegram|call us|dial|number|chat with)\b/i,why:'Real support is reached through the official app or website. Numbers sent to you or found in ads can be fake.'},
 {id:'appr',k:'credential',t:'Risky token approval',w:.45,re:/\b(?:setApprovalForAll|unlimited (?:spend|approval|allowance)|approve (?:all|unlimited)|sign (?:this )?(?:message|transaction) to (?:claim|verify|unlock))\b/i,why:'Signing the wrong approval can let a stranger empty your wallet. Never sign something you do not understand.'}
);
FAMS.push(
 {n:'Scholarship or grant scam',ids:['sch','fee','prize'],book:null,next:'A fee or documents are requested to "release" the award.',verify:'Find the programme on its official site and apply there. Never pay to receive a scholarship or grant.'},
 {n:'Overpayment or fake payment proof',ids:['over','rcpt'],book:null,next:'They ask you to send goods or "the difference" before you confirm real money arrived.',verify:'Open your own bank app. If the money is not there, nothing was paid.'},
 {n:'Fake charity',ids:['char'],book:null,next:'Pressure to give by transfer or crypto to a personal account.',verify:'Donate only through the charity\'s official website and check its registration.'},
 {n:'Fake customer care',ids:['supp','clk','cred'],book:null,next:'They ask you to move to WhatsApp or share codes to "fix" an issue.',verify:'Use the support section inside the real app or website.'}
);

/* ---- round 2 rules, written from failure analysis of the first evaluation ---- */
RULES.push(
 {id:'cred2',k:'credential',t:'Asks for a secret code',w:.6,neg:true,re:/\b(?:send|share|give|read|forward|tell|reply with)\b[^.\n]{0,30}\b(?:\d[- ]?digit (?:code|pin|otp)|code (?:we|that was|which was|just) (?:sent|texted)|code sent to (?:your|the) (?:phone|number))|\b(?:\d[- ]?digit (?:code|pin|otp)|code (?:we|that was|which was|just) (?:sent|texted))\b[^.\n]{0,40}\b(?:send|share|give|read|forward|tell|reply)\b/i,why:'Real banks never ask you to send back the code they texted you. That code approves a transfer or unlocks your account.'},
 {id:'sec2',k:'secrecy',t:'Keeps you on the line or in secret',w:.36,re:/\b(?:do not|don'?t) (?:disconnect|hang up|end the call|switch off|tell (?:your )?(?:family|friends|anyone))\b|\bconfidential (?:task|matter|request)\b|\bsecret between us\b/i,why:'Isolating you from family and the bank is how scammers stop you from checking.'},
 {id:'gc',k:'payment',t:'Wants gift card codes',w:.42,re:/\b(?:google play|itunes|apple|steam|amazon|razer|vanilla) (?:gift )?cards?\b|\bgift ?cards?\b[^.\n]{0,40}\b(?:codes?|photos?|pictures?)\b/i,why:'Gift card codes are cash for criminals and cannot be traced or reversed. No real boss, tax office or company asks for them.'},
 {id:'ret',k:'bait',t:'Too-good returns',w:.42,re:/\bbinary options?\b|\b(?:forex|crypto) (?:trading )?(?:class|signals?|group|mentor\w*)\b|\b(?:put|invest|deposit|stake)\b[^.\n]{0,20}\b(?:get|receive|earn|returns?)\b[^.\n]{0,20}\b(?:back|in \d+ (?:days?|weeks?)|daily|weekly)\b|\b\d+% (?:win rate|every|per) (?:day|single day|week)\b/i,why:'Doubling or tripling money in weeks is how every Ponzi and fake platform recruits. Early payouts are bait.'},
 {id:'fee2',k:'advance',t:'Asks for a fee first',w:.4,re:/\b(?:send|pay|transfer|deposit)\b[^.\n]{0,25}\bfor (?:processing|clearance|registration|verification|release|activation|training|starter kit|medical)\b/i,why:'Genuine prizes, jobs and loans never need money first. The fee is the scam.'},
 {id:'prize2',k:'bait',t:'You were "selected" or "won"',w:.32,re:/\byou (?:don|have|just) (?:win|won)\b|\byou(?:'ve)? (?:are|been) (?:among the )?(?:selected|picked|chosen)\b/i,why:'Unexpected wins and selections are bait. Scammers need you excited before you think.'},
 {id:'job2',k:'bait',t:'Easy-money job',w:.38,re:/\bget paid (?:per|for each|for every)\b|\brate (?:products?|videos?|apps?)\b|\bextra income\b|\bearn (?:\$|\u20A6|N)?\d[\d,k]* (?:daily|every day|a day|weekly|per week)\b/i,why:'Paying well for tiny tasks is a hook. These jobs end with you paying to "unlock" earnings.'}
);
(function(){const a=(n,ids)=>{const f=FAMS.find(x=>x.n===n);if(f)f.ids.push(...ids)};
 a('Bank impersonation',['cred2']);a('Fake investment',['ret']);a('Fake job or task offer',['job2','fee2']);a('Prize or giveaway',['prize2','fee2']);a('Boss or supplier impersonation',['gc','sec2']);a('Police, tax or government threat',['sec2']);a('Scholarship or grant scam',['fee2','prize2']);})();
RULES.push({id:'cry',k:'payment',t:'Mentions cryptocurrency',w:.1,re:/\b(?:bitcoin|btc|usdt|ethereum|crypto(?:currency)?|paxful|binance)\b/i,why:'Crypto is normal for many people, but scammers love it because it cannot be reversed. Only a concern when you are pressured or unsure who you pay.'});
function setHome(h){HOME=h}
function setBlock(b){BLOCK=b}
module.exports={analyzeText,analyzeURL,analyzePhone,extractLinks,extractPhones,pwScore,regDomain,RULES,FAMS,STAGES,setHome,setBlock,blockMatch,classify};
