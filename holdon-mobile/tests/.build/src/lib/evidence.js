/* Evidence pack: what a bank, the police or a regulator needs, built on the phone. The full message never leaves unless you choose to share it. */
const redact = t => String(t || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<email>').replace(/\d{6,}/g, m => '#'.repeat(m.length));
async function buildEvidencePack({ result: r, text, sha, region, now = Date.now() }) {
  return { version: 1, createdAt: new Date(now).toISOString(), region: region || null, sha256: sha ? await sha(String(text || '')) : null, state: r.state || null, score: r.score, family: r.family ? r.family.n : null,
    reasons: (r.hits || []).slice(0, 6).map(h => h.r.why), pattern: { asks: ((r.tactics && r.tactics.asks) || []).map(a => a.t), levers: ((r.tactics && r.tactics.levers) || []).map(l => l.t) },
    indicators: [...(r.links || []).map(l => ({ kind: 'link', value: l.host, risk: l.score })), ...(r.phones || []).map(p => ({ kind: 'phone', value: '+' + p.digits, country: p.country || null, risk: p.score }))], excerpt: redact(text).slice(0, 600) };
}
function evidenceText(p) {
  return ['SCAM EVIDENCE PACK (prepared by HoldOn on the sender\'s device)', 'Created: ' + p.createdAt + (p.region ? ' | Region: ' + p.region : ''), 'Fingerprint of the original message (SHA-256): ' + (p.sha256 || 'not available'), 'Assessment: ' + (p.state || 'n/a') + ', risk ' + p.score + '/100' + (p.family ? ', looks like: ' + p.family : ''), '',
    p.pattern.asks.length ? 'What the sender wants: ' + p.pattern.asks.join('; ') : '', p.pattern.levers.length ? 'How they pressure: ' + p.pattern.levers.join('; ') : '', '', 'Why it looks like a scam:', ...p.reasons.map(x => '- ' + x), '', 'Links and numbers seen:', ...(p.indicators.length ? p.indicators.map(i => '- ' + i.kind + ': ' + i.value + ' (risk ' + i.risk + ')' + (i.country ? ' ' + i.country : '')) : ['- none']), '', 'Message excerpt (personal details removed):', '"' + p.excerpt + '"', '',
    'Notes: This is an automated assessment, not a legal finding. A phone number or link in a scam message is a clue, not proof about its owner. Keep the original message and any screenshots; do not delete them.'].filter(x => x !== '').join('\n');
}
module.exports = { buildEvidencePack, evidenceText, redact };
