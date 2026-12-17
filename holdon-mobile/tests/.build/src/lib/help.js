/** Where to get help. Links and numbers change, so the UI always says "confirm on the official site". */
const LINKS = {
  gsb: { t: 'Report a phishing page to Google', u: 'https://safebrowsing.google.com/safebrowsing/report_phish/' },
  netcraft: { t: 'Report a scam site to Netcraft (takedown)', u: 'https://report.netcraft.com/' },
  apwg: { t: 'Forward phishing emails to APWG', u: 'mailto:reportphishing@apwg.org' },
  msft: { t: 'Report an unsafe site to Microsoft', u: 'https://www.microsoft.com/en-us/wdsi/support/report-unsafe-site' },
  ncmec: { t: 'Remove an image under 18: Take It Down', u: 'https://takeitdown.ncmec.org' },
  ncii: { t: 'Remove intimate images (adults): StopNCII', u: 'https://stopncii.org' },
  hibp: { t: 'Check if your email was in a breach', u: 'https://haveibeenpwned.com' },
  econ: { t: 'Report cross-border scams: econsumer.gov', u: 'https://www.econsumer.gov' }
};
const HOW = {
  wa: 'WhatsApp: open the chat, tap the name, then Report and Block.',
  tg: 'Telegram: open the profile, tap the three dots, then Report.',
  fb: 'Facebook or Instagram: tap the three dots on the profile or post, then Report.',
  sms: 'Text messages: report to your carrier. Many accept forwards to a free short code (UK 7726, Kenya Safaricom 333, Nigeria 2442 for marketing SMS).',
  bank: 'Your bank: call the number on the back of your card or in the official app. Say "fraud" and ask them to freeze or recall the transfer.',
  mail: 'Email: mark it as phishing or spam in your mail app, then delete it.'
};
/** Recovery pages for hijacked accounts. */
const RECOVER = [
  ['Google / Gmail', 'https://g.co/recover'],
  ['Facebook', 'https://www.facebook.com/hacked'],
  ['Instagram', 'https://help.instagram.com'],
  ['WhatsApp', 'https://faq.whatsapp.com'],
  ['Apple ID', 'https://iforgot.apple.com'],
  ['Microsoft', 'https://account.live.com/acsr'],
  ['Telegram', 'https://telegram.org/faq#q-my-account-was-hacked']
];
/** What to do per scam family: why it works, how to end it, where to report. */
const PLAYS = {
  'Bank impersonation': { why: 'They fake urgency and authority to get a code that approves a transfer.', end: ['Do not reply or tap the link. Silence ends the attempt.', 'Call the number on your card. Ask if anything is pending.', 'Report the number and link (below) so it gets blocked for others.'], rep: ['gsb', 'netcraft'], how: ['sms', 'bank'] },
  'Fake investment': { why: 'Early fake profits build trust, then they ask for bigger deposits and fees to withdraw.', end: ['Stop sending money. Never pay to withdraw.', 'Keep screenshots of chats, wallet addresses and receipts.', 'Check the firm on your regulator\'s official register.'], rep: ['netcraft', 'econ'], how: ['wa', 'tg'] },
  'Crypto wallet trap': { why: 'A signature or recovery phrase gives them permission to empty your wallet.', end: ['Never enter a recovery phrase on any site.', 'If you already connected: revoke approvals and move funds to a new wallet.', 'Report the site and the wallet address to your exchange.'], rep: ['gsb', 'netcraft'], how: [] },
  'Romance or long-con friendship': { why: 'Affection is built first, then a "crisis" needs money.', end: ['Stop all payments, even small ones.', 'Reverse-image search their photos and ask for a live video call.', 'Tell a friend. Secrecy is what keeps this going.'], rep: ['econ'], how: ['fb', 'wa'] },
  'Fake job or task offer': { why: 'Small early payouts hide a pattern of deposits to "unlock" earnings.', end: ['Stop paying. Real employers never charge to hire you.', 'Verify the company and recruiter on the official website.', 'Report the account on the platform where they contacted you.'], rep: ['netcraft'], how: ['tg', 'wa'] },
  'Family emergency impersonation': { why: 'A cloned voice or "new number" creates panic so you skip checking.', end: ['Call the person on the number you already have.', 'Use your family code word.', 'Warn relatives who may be targeted next.'], rep: [], how: ['wa', 'sms'] },
  'Tech support and remote access': { why: 'Remote-control apps let them see your screen and move your money.', end: ['Hang up. Uninstall any app they asked you to install.', 'If you already allowed access: turn off data, call your bank from another phone.', 'Change passwords from a clean device.'], rep: ['msft', 'netcraft'], how: ['bank'] },
  'Police, tax or government threat': { why: 'Fear of arrest makes people obey and keep secrets.', end: ['Hang up. Real agencies do not demand gift cards or secrecy.', 'Contact the agency using a number from its official website.', 'Tell family. Scammers rely on isolating you.'], rep: ['econ'], how: ['sms'] },
  'Fake delivery or fee text': { why: 'A small fee page steals your card details.', end: ['Do not tap the link. Open the courier or shop app yourself.', 'If you entered card details: block the card now.'], rep: ['gsb', 'netcraft'], how: ['sms'] },
  'Prize or giveaway': { why: 'The "fee" or your ID details are the real prize for them.', end: ['Ignore it. You cannot win what you did not enter.', 'Never pay to receive a prize.'], rep: ['netcraft'], how: ['sms', 'wa'] },
  'Predatory loan': { why: 'Upfront fees, then contact scraping and harassment.', end: ['Do not install the app or allow contacts access.', 'Use only licensed lenders.'], rep: ['gsb'], how: ['sms'] },
  'Boss or supplier impersonation': { why: 'A familiar name plus urgency bypasses normal approval.', end: ['Phone the person on a number you already have.', 'Never change payment details from an email alone.', 'Alert your finance team.'], rep: ['apwg'], how: ['mail', 'bank'] },
  'Blackmail': { why: 'Fear and shame make people pay, and paying brings more demands.', end: ['Do not pay and do not reply. Block the account.', 'Screenshot everything first.', 'Use the removal services below if images exist.'], rep: ['ncii', 'ncmec'], how: ['fb', 'wa'] },
  'Scholarship or grant scam': { why: 'Hope plus a small fee is hard to refuse.', end: ['Apply only on the official programme site.', 'Never send ID or pay "processing fees".'], rep: ['netcraft'], how: ['mail', 'wa'] },
  'Overpayment or fake payment proof': { why: 'A fake alert or screenshot makes you ship goods or refund "extra" money.', end: ['Check your own bank app. Ignore screenshots.', 'Do not ship or refund anything until funds clear.'], rep: [], how: ['bank'] },
  'Fake charity': { why: 'Disasters and sick children trigger quick giving to personal accounts.', end: ['Give only through charities you look up yourself.', 'Do not forward the appeal.'], rep: ['netcraft'], how: ['fb', 'wa'] },
  'Fake customer care': { why: 'A fake support line asks for codes or remote access to "fix" things.', end: ['Use the support option inside the official app.', 'Never share codes with support.'], rep: ['gsb'], how: ['wa'] }
};
const GENERIC_PLAY = { why: 'Several known scam tricks appear together.', end: ['Do not reply, click or pay.', 'Verify through an official app or number you look up yourself.', 'Block the sender and report it.'], rep: ['gsb', 'netcraft'], how: ['sms', 'wa'] };
/** Agencies per country. t = type: web | tel | mail | text */
const AGENCIES = {
  GL: [['Your bank or payment app', 'Call the number on your card first. Speed matters.', null], ['Local police or cybercrime unit', 'Ask for a report reference number.', null], ['econsumer.gov', 'Report cross-border online scams.', 'https://www.econsumer.gov']],
  NG: [['Your bank or payment app', 'Call the number on your card or in the official app first.', null], ['EFCC', 'Report financial and cyber fraud. Check the website for online and phone reporting.', 'https://www.efcc.gov.ng'], ['Nigeria Police Force', 'Report at the nearest police station and keep the reference.', null], ['NCC (telecoms)', 'Call 622 for unresolved telecom complaints. Text STOP to 2442 to block marketing SMS.', 'tel:622'], ['CBN consumer protection', 'Escalate if your bank does not resolve a fraud complaint.', 'https://www.cbn.gov.ng'], ['SEC Nigeria', 'Check if an investment platform is registered.', 'https://sec.gov.ng'], ['NDPC (data protection)', 'Complain about misuse of your personal data.', 'https://ndpc.gov.ng']],
  US: [['Your bank or card issuer', 'Call immediately and ask for a fraud claim.', null], ['FTC', 'reportfraud.ftc.gov', 'https://reportfraud.ftc.gov'], ['FBI IC3', 'Internet crime and wire fraud.', 'https://www.ic3.gov'], ['IdentityTheft.gov', 'If personal details were stolen.', 'https://www.identitytheft.gov']],
  UK: [['Your bank', 'Call 159 to reach your bank securely.', 'tel:159'], ['Report Fraud', 'reportfraud.police.uk (formerly Action Fraud).', 'https://reportfraud.police.uk'], ['Forward scam texts to 7726', 'Free report to your mobile network.', null]],
  IN: [['Your bank', 'Call the number on your card and request a block.', null], ['Cyber Crime Helpline', 'Call 1930 as fast as possible.', 'tel:1930'], ['Cyber Crime Portal', 'cybercrime.gov.in', 'https://cybercrime.gov.in']],
  AU: [['Your bank', 'Call the number on your card.', null], ['Scamwatch', 'scamwatch.gov.au', 'https://www.scamwatch.gov.au'], ['ReportCyber', 'cyber.gov.au', 'https://www.cyber.gov.au'], ['IDCARE', 'Free identity theft support.', 'https://www.idcare.org']],
  CA: [['Your bank or card issuer', 'Call immediately.', null], ['Canadian Anti-Fraud Centre', 'antifraudcentre-centreantifraude.ca', 'https://antifraudcentre-centreantifraude.ca'], ['Local police', 'File a report and keep the number.', null]],
  ZA: [['Your bank', 'Call the fraud line on your card.', null], ['SAPS', 'Open a case and keep the case number.', null], ['SAFPS', 'Victim support and protective registration.', 'https://www.safps.org.za']],
  KE: [['Your bank or mobile money provider', 'Call the official fraud line immediately.', null], ['DCI cybercrime unit', 'Report to the Directorate of Criminal Investigations.', null], ['Safaricom', 'Forward scam SMS to 333.', null]]
};
/** Registries for verifying a business, per country. */
const REGISTRY = { NG: [['CAC (company registry)', 'https://www.cac.gov.ng'], ['SEC Nigeria (investments)', 'https://sec.gov.ng']], US: [['SEC EDGAR', 'https://www.sec.gov/edgar'], ['FINRA BrokerCheck', 'https://brokercheck.finra.org']], UK: [['Companies House', 'https://find-and-update.company-information.service.gov.uk'], ['FCA Register', 'https://register.fca.org.uk']], IN: [['MCA company search', 'https://www.mca.gov.in'], ['SEBI', 'https://www.sebi.gov.in']], AU: [['ASIC', 'https://asic.gov.au'], ['ABN Lookup', 'https://abr.business.gov.au']], CA: [['Corporations Canada', 'https://ised-isde.canada.ca']], ZA: [['CIPC', 'https://www.cipc.co.za'], ['FSCA', 'https://www.fsca.co.za']], KE: [['Business Registration Service', 'https://brs.go.ke']], GL: [['Search "<company> registry" for your country and check the official government site.', null]] };

module.exports.LINKS = LINKS;
module.exports.HOW = HOW;
module.exports.RECOVER = RECOVER;
module.exports.PLAYS = PLAYS;
module.exports.GENERIC_PLAY = GENERIC_PLAY;
module.exports.AGENCIES = AGENCIES;
module.exports.REGISTRY = REGISTRY;
module.exports.__esModule = true;
