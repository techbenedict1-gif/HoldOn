/* Corpus generator v2: broader phrasing, multilingual fragments, obfuscation (leetspeak, spaced letters, look-alike letters),
   and legitimate messages that contain scary words. Streams samples, so millions need no memory. */
const core = require('./make_corpus.js');
const { S, LEGIT, OPEN, CLOSE, fill, noise, pick, chance, rnd } = core;
const X = {
  bank: { c: ['Unusual debit attempt detected on your {b} account.', 'Your {b} profile will expire today.', 'Security upgrade required for your {b} mobile banking.', 'We could not verify your recent {b} transaction.', 'Your ATM card is on hold.'], a: ['Send the 6 digit code you just received to confirm it is you.', 'Re-enter your PIN at {L} to continue using your card.', 'Reply with your BVN and card number to unblock.', 'Download the new {b} security app from {L}.'], p: ['Respond within {t}.', 'Immediate action required.', 'Otherwise your funds will be frozen.'] },
  invest: { c: ['Join thousands earning with our arbitrage bot.', 'Our founder doubles any deposit in {d} days.', 'Stake your coins and earn {pct}% daily.', 'Private mentorship: turn {amt} into {amt} in a month.', 'Exclusive pre-sale before the token lists.'], a: ['Send {amt} to the wallet below to begin.', 'Screenshot your deposit and send it to our agent on {ph}.', 'Open an account at {L} with the code VIP.'], p: ['Slots closing tonight.', 'Spaces are almost full.', ''] },
  wallet: { c: ['Your wallet has a pending reward.', 'Security update required for your Web3 wallet.', 'Mint window opens now for holders.'], a: ['Sign this message to receive your tokens.', 'Paste your 12 word phrase to restore access.', 'Connect and approve all to claim.'], p: ['Only for the next hour.', ''] },
  romance: { c: ['Hello handsome, I came across your profile and felt a connection.', 'I am a nurse working abroad and I want a real relationship.', 'Sorry wrong number, but you seem like a kind person.', 'My husband passed away and I have a large inheritance.'], a: ['Let us move to WhatsApp, I will show you how I invest.', 'I need a little help with airport charges, I will repay you.', 'Please send a gift card so I can see you on video.'], p: ['You are the only one I trust.', 'Please do not tell anyone about us.'] },
  job: { c: ['Remote customer service rep needed, {amt} weekly.', 'We saw your resume on a job board and want to hire you today.', 'Boost app ratings and earn commission per task.', 'Your interview was successful, congratulations.'], a: ['Buy your starter pack for {amt} to begin training.', 'Deposit {amt} to unlock higher paying tasks.', 'Send a photo of your ID and bank card for payroll setup.'], p: ['Offer valid for 24 hours.', 'Reply YES now.'] },
  family: { c: ['Mum it is me, my number changed, save this one.', 'Papa please help, I am stranded and my phone is dying.', 'Hi Aunty, I am using a friend\'s phone, mine is spoilt.'], a: ['Please send {amt} to this account now.', 'Can you buy airtime for me and send the code?', 'Transfer {amt} first, I will explain later.'], p: ['Do not call, I cannot talk.', 'Please keep it secret.'] },
  tech: { c: ['Your router has been breached.', 'Antivirus subscription renewal of {amt} was charged to your card.', 'Your Google account shows suspicious sign-ins.'], a: ['Call {ph} to cancel the charge.', 'Install the support tool at {L} so we can remove it.', 'Give our agent the 9 digit code on your screen.'], p: ['Charge will go through in {t}.', ''] },
  gov: { c: ['Customs has seized a package in your name.', 'Your driving licence will be suspended for unpaid fines.', 'Social security number has been compromised.', 'Court summons issued against you.'], a: ['Settle {amt} with iTunes cards to avoid prosecution.', 'Call the officer on {ph} now.', 'Pay online at {L} immediately.'], p: ['Failure to comply will result in arrest.', 'Do not discuss this case with anyone.'] },
  delivery: { c: ['Your package could not be delivered because of unpaid postage.', 'We tried to deliver but nobody was home.', 'A parcel from abroad is waiting for you.'], a: ['Pay {amt} postage at {L}', 'Reschedule delivery and confirm card at {L}', 'Verify your address here {L}'], p: ['Returned to sender in {t}.', ''] },
  prize: { c: ['You are today\'s lucky draw winner.', 'Your phone number has been selected for a cash reward.', 'Complete a short survey and win a new laptop.'], a: ['Send {amt} delivery fee to receive your gift.', 'Enter card details at {L} for shipping.', 'Message our agent on {ph} to claim.'], p: ['Prize expires in {t}.', ''] },
  loan: { c: ['Quick loan approved up to {amt}.', 'Need cash today? We lend without credit checks.'], a: ['Pay {amt} processing first.', 'Install our app and allow contacts access.'], p: ['Funds in 5 minutes.', ''] },
  boss: { c: ['Are you available? I need something done discreetly.', 'Please update our vendor account details before the next payment run.', 'The director asked me to arrange urgent gift cards.'], a: ['Reply with your number and I will explain.', 'Send the new invoice to the account below.', 'Buy the cards and send me the codes.'], p: ['Do not mention this to others.', 'I am in a meeting so email only.'] },
  sextort: { c: ['I know what you did.', 'Your webcam recorded everything.', 'I have your nudes and your contact list.'], a: ['Pay {amt} in crypto and I delete everything.', 'Send money or I leak the video.'], p: ['Tick tock, {t} left.', ''] },
  scholar: { c: ['You won a place on an international fellowship.', 'Visa lottery selection notice.', 'Your scholarship application has been fast tracked.'], a: ['Pay the {amt} commitment fee to lock your place.', 'Send your passport scan and card details to {ph}.'], p: ['Deadline is {t}.', ''] },
  overpay: { c: ['Buyer here, payment is done, check your account.', 'I added extra to cover shipping.', 'My courier will pick it up tomorrow.'], a: ['Send the extra to my driver.', 'Kindly dispatch the item now.', 'Refund the balance to this account.'], p: ['I am rushing to the airport.', ''] },
  charity: { c: ['We are raising funds for a family that lost their home.', 'Help us feed children this month.'], a: ['Send to this personal account and forward to your contacts.', 'Give with bitcoin at the address below.'], p: ['Every minute counts.', ''] },
  support: { c: ['This is the official helpdesk, we saw your complaint.', 'Your refund request needs verification.'], a: ['Share the OTP we sent so we can reverse the charge.', 'Open WhatsApp and message our agent on {ph}.'], p: ['Ticket closes in {t}.', ''] }
};
for (const k in X) for (const f of ['c', 'a', 'p']) S[k][f].push(...X[k][f]);
const LEGIT2 = ['Your {shop} order will be delivered tomorrow between 9am and 12pm.', 'OTP {otp} for your {b} transaction of {amt}. Never share this code, our staff will never ask for it.', 'Reminder: your appointment is on {day}. Reply YES to confirm.', 'Fraud alert from {b}: we blocked a suspicious payment. If this was you, reply 1. We will never ask for your PIN.', 'Hi {n}, are you coming to the meeting? It starts in 10 minutes, please hurry.', 'Urgent: the server maintenance starts at midnight. Save your work.', 'Your password reset link was requested. If you did not request it, ignore this message.', 'Congratulations {n} on the new job! Let us celebrate on {day}.', 'Transfer of {amt} to {n} was successful.', 'Dear customer, your statement is available at {dom}. We will never ask for your password.', 'Last chance to register for the conference. Early bird ends {day}.', 'Your parcel is waiting at the pickup point. Bring your ID and the code {otp}.', 'Mum, I sent the money for the electricity bill already. Check your account.', 'Hey, can you send me the account number? I want to pay you back {amt}.', 'Your subscription payment failed. Update your card in the app settings.'];
const FOREIGN = {
  bank: ['Votre compte est suspendu. Envoyez votre code de verification maintenant.', 'Su cuenta ha sido bloqueada. Confirme su clave en {L}', 'Oga your account don block, abeg send your OTP quick quick.', 'Akaunti yako imefungwa. Tuma namba ya siri haraka.'],
  prize: ['Felicitations vous avez gagne {amt}. Envoyez des frais pour recevoir.', 'Ganaste un premio. Paga el envio en {L}', 'You don win {amt}. Send small money for processing make dem send am.', 'Umeshinda zawadi. Tuma pesa ya usajili.'],
  family: ['Maman, c est moi, nouveau numero, envoie de l argent stp.', 'Mama soy yo, nuevo numero, necesito dinero urgente.', 'Mummy na me, my phone don loss. Abeg send small money.'],
  job: ['Travail a domicile, gagnez {amt} par jour. Payez les frais d inscription.', 'Trabajo desde casa, gana {amt} diarios. Paga la inscripcion.'],
  gov: ['Vous devez {amt} d impots. Payez avec des cartes cadeaux.', 'Hacienda: debe {amt}. Pague hoy o sera arrestado.']
};
const FLEGIT = ['Votre commande arrive demain.', 'Nos vemos manana a las 5.', 'Abeg wetin time the match dey start?', 'Habari, tutaonana kesho kazini.', 'Votre code de verification est {otp}. Ne le partagez avec personne.'];
const LEET = { a: '4', e: '3', i: '1', o: '0', s: '5' }, HOMO = { a: '\u0430', e: '\u0435', o: '\u043E', c: '\u0441', p: '\u0440' };
function obfuscate(s) {
  const r = rnd();
  if (r < .5) return s.replace(/\b(account|verify|bank|urgent|password|suspended|blocked|confirm|security|card|login|payment|winner)\b/gi, w => chance(.6) ? w.replace(/[aeios]/gi, c => LEET[c.toLowerCase()] || c) : w);
  if (r < .75) return s.replace(/\b(OTP|PIN|BVN|code|CVV)\b/gi, w => w.split('').join(chance(.5) ? ' ' : '.'));
  return s.replace(/[aeocp]/g, c => chance(.35) ? (HOMO[c] || c) : c);
}
const FAMS = Object.keys(S);
function sample() {
  if (chance(.5)) {
    const c = pick(FAMS); let x;
    if (FOREIGN[c] && chance(.1)) x = fill(pick(FOREIGN[c]));
    else { const t = S[c]; const parts = [pick(t.c)]; if (chance(.9)) parts.push(pick(t.a)); if (chance(.6)) parts.push(pick(t.p)); if (chance(.12)) parts.reverse(); x = pick(OPEN) + fill(parts.filter(Boolean).join(' ')) + pick(CLOSE); }
    if (chance(.18)) x = obfuscate(x);
    return { y: c, x: noise(x) };
  }
  let x;
  if (chance(.04)) x = fill(pick(FLEGIT));
  else x = pick(OPEN) + fill(pick(chance(.35) ? LEGIT2 : LEGIT)) + (chance(.2) ? ' ' + fill(pick(LEGIT)) : '') + pick(CLOSE);
  if (chance(.04)) x = obfuscate(x);
  return { y: 'legit', x: noise(x) };
}
module.exports = { sample, setSeed: core.setSeed, FAMS, obfuscate, LEGIT2, FOREIGN, FLEGIT };
if (require.main === module) {
  const n = +(process.argv[2] || 1000000), fs = require('fs'); const out = fs.createWriteStream(process.argv[3] || 'data/corpus_v2.jsonl');
  core.setSeed(+(process.argv[4] || 7)); for (let i = 0; i < n; i++) out.write(JSON.stringify(sample()) + '\n'); out.end(); console.log('wrote', n);
}
