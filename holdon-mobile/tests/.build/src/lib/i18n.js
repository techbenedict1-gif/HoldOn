/** Plain-language strings. English and Nigerian Pidgin. Have native speakers review before launch, and add Hausa, Yoruba, Igbo, Swahili, French. */
const S = {
  en: { q: 'Is this a scam?', hint: 'Paste or type the message here', check: 'Check it', v0: 'Nothing bad found. Still be careful.', v1: 'Some warning signs. Slow down and ask someone.', v2: 'This is probably a scam.', v3: 'This is a scam.', act: 'Do not reply. Do not click. Do not send money or codes. Show someone you trust.', ok: 'If it asks for money or a code, check with the real company first.', read: 'Read it to me', share: 'Show someone I trust', more: 'See details', less: 'Hide details', help: 'I already lost money' },
  pcm: { q: 'Na scam be this?', hint: 'Paste or type di message here', check: 'Check am', v0: 'Nothing bad dey here for now. But still carry eye.', v1: 'Small wahala dey. Slow down and ask person.', v2: 'E fit be scam.', v3: 'Na scam be this.', act: 'No reply. No click. No send money or code. Show person wey you trust.', ok: 'If dem ask for money or code, first confirm with di real company.', read: 'Read am for me', share: 'Show person wey I trust', more: 'See more', less: 'Hide am', help: 'I don already lose money' }
};
const LANGS = [['en', 'English'], ['pcm', 'Pidgin']];
const tr = (lang, k) => (S[lang] && S[lang][k]) || S.en[k] || k;

module.exports.LANGS = LANGS;
module.exports.tr = tr;
module.exports.__esModule = true;
