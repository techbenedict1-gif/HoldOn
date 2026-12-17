/* Story-agnostic analysis. Scammers can invent endless stories, but every scam must (1) pull a psychological LEVER and (2) ask you to
   hand over something irreversible. This module finds those two things, whatever the story is, and explains them in plain words. */
const R = x => new RegExp(x, 'i');
const ASKS = {
  pay: { t: 'Money by a route that cannot be reversed', w: .55, re: R("\\b(?:gift ?cards?|itunes|google play|bitcoin|btc|usdt|crypto|western union|moneygram|airtime|recharge|wire|cash ?app)\\b|\\b(?:send|transfer|pay|deposit|wire|remit)\\b[^.\\n]{0,40}(?:\\b(?:account|wallet|agent|number|address)\\b|[\\u20A6$\\u00A3\\u20AC]\\s?\\d|\\d[\\d,]{2,})|\\benvoy\\w+ .{0,20}argent|\\bnatuma pesa|\\btuma pesa|\\bsend small money") },
  cred: { t: 'A secret code, PIN, password or recovery phrase', w: .85, re: R("\\b(?:otp|pin|cvv|cvc|bvn|password|passcode|seed phrase|recovery phrase|private key|card number|verification code|security code|login details|\\d[- ]?digit code|code (?:we|that was|which was) sent)\\b[^.\\n]{0,45}\\b(?:send|share|give|provide|read|tell|reply|enter|type|confirm|forward|paste)\\b|\\b(?:send|share|give|provide|read|tell|reply|enter|type|confirm|forward|paste)\\b[^.\\n]{0,45}\\b(?:otp|pin|cvv|bvn|password|passcode|seed phrase|recovery phrase|private key|card number|verification code|security code|login details|\\d[- ]?digit code|code (?:we|that was|which was) sent)\\b|\\b(?:envoyez|enviar|confirme)\\b[^.\\n]{0,30}\\b(?:code|clave|pin)\\b") },
  access: { t: 'Control of your phone or computer', w: .8, re: R("\\b(?:anydesk|teamviewer|remote access|screen ?share|share your screen|install (?:this|the|our)|download (?:this|the|our)|\\.apk|allow (?:the )?app to|grant access|enable macros|connect (?:your )?wallet|approve (?:all|the transaction))\\b") },
  docs: { t: 'Your ID documents or personal details', w: .5, re: R("\\b(?:send|submit|upload|provide|email)\\b[^.\\n]{0,40}\\b(?:passport|id card|driver'?s? licen[cs]e|selfie|nin|ssn|social security|bank statement|signature|date of birth|account number|bank details|card)\\b") },
  fee: { t: 'A fee before you get anything', w: .6, re: R("\\b(?:processing|registration|clearance|activation|verification|insurance|release|application|training|starter|admin|refundable)\\b[^.\\n]{0,20}\\b(?:fee|charge|deposit|kit|pack)\\b|\\bpay (?:a )?(?:small )?(?:fee|deposit)\\b|\\bpay [^.\\n]{0,20}to (?:unlock|release|claim|receive|activate)\\b|\\b(?:fee|tax|shipping cost)\\b[^.\\n]{0,25}\\b(?:first|before)\\b") },
  channel: { t: 'Moving you to a private chat or phone number', w: .3, re: R("\\b(?:whatsapp|telegram|signal|dm me|text me|add my number|call (?:this|my) number|contact (?:our )?(?:agent|officer|manager))\\b") },
  click: { t: 'Tapping a link or scanning a code', w: .25, re: R("\\b(?:click|tap|follow|scan|open|visit|log ?in|verify|update)\\b[^.\\n]{0,25}(?:\\blink\\b|\\bqr\\b|https?:|www\\.|\\b[a-z0-9-]+\\.(?:top|xyz|click|icu|info|site|vip|buzz|link|cfd|sbs|support)\\b)") }
};
const LEVERS = {
  urgency: { t: 'Rushing you', w: .35, re: R("\\b(?:urgent(?:ly)?|immediately|right away|right now|asap|within \\d+ ?(?:hours?|hrs?|minutes?|mins?)|expires?|last chance|final (?:notice|warning)|hurry|do not delay|time is running out|cannot wait|time sensitive|dans les|haraka)\\b") },
  authority: { t: 'Pretending to be an authority', w: .22, re: R("\\b(?:official (?:notice|communication)|security (?:unit|team|department)|compliance|cybercrime|police|tax office|ministry|director|ceo|your manager|account officer|customs|immigration|helpdesk|customer care|verified representative)\\b") },
  fear: { t: 'Frightening you', w: .4, re: R("\\b(?:arrest|warrant|prosecut\\w+|legal action|blacklist\\w*|permanently (?:closed|suspended)|account (?:will be )?(?:closed|blocked|suspended)|leak\\w*|expose|hacked|fined?|disconnect\\w*|police will|your family will find out|accident|custody|ransom)\\b") },
  greed: { t: 'Promising easy money or a prize', w: .35, re: R("\\b(?:guaranteed|risk[- ]free|double your|triple your|you(?:'ve| have)? won|winner|jackpot|life[- ]changing|free (?:cash|money|data|airtime)|earn \\S+ (?:daily|weekly|every day)|passive income|get paid (?:just )?for|once in a lifetime|get rich|exclusive reward|secret method|ganaste|felicitations)\\b") },
  sympathy: { t: 'Playing on your emotions', w: .3, re: R("\\b(?:my only hope|dying|hospital|stranded|widow|orphan|surgery|i have nobody|i trust only you|god will bless|desperate|ashamed to ask|my love|darling|soulmate|i love you|lonely)\\b") },
  scarcity: { t: 'Making it seem rare or running out', w: .2, re: R("\\b(?:only \\d+ (?:places?|slots?|spots?|left)|limited (?:slots|spots|time|offer)|first come|never come again|almost full|closing (?:registration|tonight)|offer (?:ends|closes)|exclusive invitation)\\b") },
  secrecy: { t: 'Asking for secrecy or isolating you', w: .45, re: R("\\b(?:do not|don'?t) (?:tell|inform|share this|mention|discuss|hang up|disconnect)\\b|\\bkeep (?:this|it) (?:between us|quiet|secret|confidential)\\b|\\bnobody (?:else )?(?:must|should) know\\b|\\bdelete this message\\b|\\bconfidential\\b") },
  proof: { t: 'Fake proof that others succeeded', w: .2, re: R("\\b(?:thousands of (?:people|members|clients)|testimon\\w+|i (?:already )?received my|check my (?:alert|screenshot)|everyone (?:in|is)|positive reviews|trusted by (?:many|thousands)|changed their lives)\\b") }
};
const SAFE = [R("\\b(?:we|bank|company|staff)\\b[^.\\n]{0,25}\\b(?:will )?never (?:ask|request|call|text)\\b"), R("\\b(?:never|do not|don'?t) share (?:this|your|the) (?:code|otp|pin|password)\\b"), R("\\bif (?:this was|it was) you\\b|\\bif you did not (?:request|make|authori[sz]e)\\b|\\bignore this (?:message|email)\\b"), R("\\b(?:official|our) (?:app|website|portal)\\b|\\bat any branch\\b|\\bon the (?:school |official )?portal\\b|\\bcall the number on (?:the back of )?your card\\b|\\bno payment is required\\b|\\bcapital is at risk\\b")];
const combine = a => 1 - a.reduce((k, w) => k * (1 - w), 1);
/** Returns the extraction vectors and levers found, plus a story-agnostic risk score from 0 to 100. */
function tactics(text) {
  const t = String(text || ''), asks = [], levers = [];
  for (const k in ASKS) if (ASKS[k].re.test(t)) asks.push({ id: k, t: ASKS[k].t, w: ASKS[k].w });
  for (const k in LEVERS) if (LEVERS[k].re.test(t)) levers.push({ id: k, t: LEVERS[k].t, w: LEVERS[k].w });
  const safe = SAFE.filter(r => r.test(t)).length; const E = combine(asks.map(a => a.w)), Lv = combine(levers.map(l => l.w));
  let score = asks.length ? 100 * E * (0.3 + 0.7 * Lv) : 14 * Lv;
  if (asks.some(a => a.id === 'cred') && !safe) score = Math.max(score, 78);
  score *= safe ? Math.pow(0.45, safe) : 1;
  return { asks, levers, safe, score: Math.min(99, Math.round(score)) };
}
module.exports = { tactics, ASKS, LEVERS };
