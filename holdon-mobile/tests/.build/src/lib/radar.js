/** Scam radar: turns the campaigns the community is seeing right now into plain-language alerts for the phone. */
const ADVICE = { cred: 'Never share a code, PIN or password.', pay: 'Do not send money to a stranger.', fee: 'Real prizes, jobs and loans never charge a fee first.', access: 'Do not install apps or share your screen.', docs: 'Do not send ID documents.', click: 'Do not tap links in unexpected messages.', channel: 'Be careful when someone wants to move you to WhatsApp or Telegram.' };
function radarAlerts(strategies, seenIds) {
  const seen = new Set(seenIds || []); const out = [];
  for (const c of (strategies && strategies.campaigns) || []) {
    if (!c || !c.id || seen.has(c.id)) continue; if (c.status !== 'emerging' && c.status !== 'confirmed') continue;
    const tip = Object.values(ADVICE).find(a => String(c.pattern || '').toLowerCase().includes(a.split(' ')[2] || '__')) || 'If a message pushes you to act fast, stop and check through an official channel.';
    out.push({ id: c.id, kind: 'radar', title: 'New scam spreading' + (c.family ? ': ' + c.family : ''), body: (c.pattern || 'A new scam pattern is being reported.') + '. ' + tip, t: Date.now() });
  }
  return out.slice(0, 3);
}

module.exports.radarAlerts = radarAlerts;
module.exports.__esModule = true;
