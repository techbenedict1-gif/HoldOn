'use strict';
/* Screenshot intelligence on top of OCR geometry. Rules that matter:
   - Message bubbles are rebuilt from line boxes + background colour. A message's SIDE (left/right) is reported only from measured alignment; WHO is "sender"/"recipient" is reported only as a
     low-confidence convention unless app cues confirm it, and is never a name. If the evidence does not support it the side is "unknown". Nothing missing is invented.
   - The screenshot KIND (chat / bank receipt / payment confirmation / investment ad / job offer / email) is decided from visible text cues and states which cues; it is not visual understanding. */
const IND = require('./indicators');
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const CUES = {
  whatsapp: /\b(whatsapp|last seen|typing\.\.\.|messages and calls are end-to-end encrypted)\b/i, telegram: /\btelegram\b|\bsubscribers?\b.*\bonline\b/i, messenger: /\b(messenger|active now|active \d+ ?m ago)\b/i, instagram: /\binstagram\b|\bseen (just now|\d+ ?[mh] ago)\b/i, facebook: /\bfacebook\b|\bsponsored\b/i,
  sms: /\b(text message|sms|imessage)\b/i, email: /\b(from:|to:|subject:|reply|forward|unsubscribe|inbox)\b/i,
};
const KINDS = [
  ['bank_transfer_receipt', /\b(transfer (successful|completed|receipt)|transaction (successful|receipt|details)|beneficiary|debit alert|credit alert|session id|sent to)\b/i, 2],
  ['payment_confirmation', /\b(payment (successful|received|confirmed|confirmation)|receipt|paid|invoice|order (confirmed|number)|reference number)\b/i, 2],
  ['investment_ad', /\b(invest|returns?|roi|profit|double your|crypto|forex|trading|binary|guaranteed (returns?|profit)|passive income|% (daily|weekly|monthly))\b/i, 2],
  ['job_offer', /\b(job (offer|vacancy)|vacancy|we are hiring|recruit(ing|ment)|salary|apply (now|here|at)|work from home|interview|application fee)\b/i, 2],
  ['email', CUES.email, 2],
];
function sideOf(box, W) { const l = box[0], r = W - box[2]; if (l < r - 0.12 * W) return 'left'; if (r < l - 0.12 * W) return 'right'; return 'center'; }
function parse(ocr, { width, height, page_bg } = {}) {
  const W = width || 1, H = height || 1; const lines = (ocr.lines || []).filter(l => l.text && l.text.trim().length > 0);
  const limitations = ['Structure is inferred from OCR line positions and background colours, not from a visual model.', 'No names or identities are inferred; "side" is screen alignment only.'];
  if (!lines.length) return { kind: 'no_text_found', kind_evidence: [], app_cues: [], messages: [], header: null, layout: {}, indicators: [], injection_attempts: [], text: '', limitations: [...limitations, 'No readable text was found; the image may contain only pictures, be too blurry/small, or use an unsupported script.'] };
  // quality gate: garbage OCR must not become "structure". Lines under 45% confidence are excluded from indicators and bubbles; a mostly-unreadable image is reported as such.
  const readable = lines.filter(l => l.conf >= 45); const reliability = !readable.length || ocr.mean_conf < 50 || readable.length < lines.length / 2 ? 'low' : ocr.mean_conf < 75 ? 'medium' : 'high';
  if (reliability === 'low') return { kind: 'unreadable_low_confidence', kind_evidence: [`mean OCR confidence ${ocr.mean_conf}% over ${ocr.word_count} words`], app_cues: [], messages: [], header: null, layout: {}, indicators: [], injection_attempts: [], text: '', ocr_reliability: 'low', limitations: [...limitations, 'The text could not be read reliably (blurry, tiny, rotated or unsupported script). Nothing was extracted rather than guessing; retry with a sharper, larger screenshot.'] };
  const text = readable.map(l => l.text).join('\n');
  const pbg = page_bg || (() => { const c = readable.map(l => l.bg); return [0, 1, 2].map(i => c.map(x => x[i]).sort((a, b) => a - b)[c.length >> 1]); })();
  const header = []; const body = [];
  for (const l of readable) { const top = l.box[3] < 0.15 * H && (l.span || 0) > 0.8 && dist(l.bg, pbg) > 40; (top ? header : body).push(l); }
  // bubbles: merge consecutive body lines of similar bg, near x, small vertical gap, same side
  const bubbles = []; for (const l of body) {
    const side = sideOf(l.box, W), lh = l.box[3] - l.box[1], last = bubbles[bubbles.length - 1];
    if (last && last.side === side && dist(last.bg, l.bg) < 30 && l.box[1] - last.box[3] < 1.1 * lh + 10 && Math.abs(l.box[0] - last.box[0]) < 0.08 * W) { last.lines.push(l); last.box = [Math.min(last.box[0], l.box[0]), last.box[1], Math.max(last.box[2], l.box[2]), l.box[3]]; }
    else bubbles.push({ side, bg: l.bg, box: l.box.slice(), lines: [l] });
  }
  const TIME = /^\s*\d{1,2}:\d{2}\s?(?:am|pm)?\s*(?:[✓v/]+)?\s*$/i; const messages = [];
  for (const b of bubbles) { const ls = b.lines.filter(l => !TIME.test(l.text)); const time = (b.lines.find(l => TIME.test(l.text)) || {}).text; if (!ls.length) { if (time && messages.length) messages[messages.length - 1].time = time.trim(); continue; }
    messages.push({ id: 'm' + (messages.length + 1), side: b.side, text: ls.map(l => l.text).join('\n'), time: time ? time.trim() : null, box: b.box, bg: b.bg, ocr_conf: +(ls.reduce((a, l) => a + l.conf, 0) / ls.length).toFixed(1), min_word_conf: Math.min(...ls.map(l => l.min_word_conf)), lines: ls.map(l => ({ text: l.text, conf: l.conf, box: l.box })) }); }
  // layout evidence
  const sides = new Set(messages.map(m => m.side).filter(s => s !== 'center')); const bgs = { left: messages.filter(m => m.side === 'left').map(m => m.bg), right: messages.filter(m => m.side === 'right').map(m => m.bg) };
  const avg = a => [0, 1, 2].map(i => a.reduce((x, c) => x + c[i], 0) / a.length); const bgDiffer = bgs.left.length && bgs.right.length && dist(avg(bgs.left), avg(bgs.right)) > 18;
  const cues = Object.entries(CUES).filter(([k, re]) => re.test(text)).map(([k]) => k);
  const chatLike = sides.size === 2 && bgDiffer && messages.length >= 2;
  const roles = chatLike ? { basis: cues.some(c => ['whatsapp', 'telegram', 'messenger', 'instagram', 'sms'].includes(c)) ? 'alignment + bubble colour + app text cue; common convention is right = the phone owner, left = the other party' : 'alignment + bubble colour only; common chat-app convention is right = the phone owner, left = the other party, NOT verified for this app', confidence: cues.some(c => ['whatsapp', 'telegram', 'messenger', 'instagram', 'sms'].includes(c)) ? 'medium' : 'low', left: 'other_party_probable', right: 'device_owner_probable' } : { basis: 'not enough layout evidence (needs two aligned sides with different bubble colours)', confidence: 'none', left: 'unknown', right: 'unknown' };
  for (const m of messages) m.role = roles.confidence === 'none' ? 'unknown' : m.side === 'left' ? roles.left : m.side === 'right' ? roles.right : 'unknown';
  // kind
  const kindScores = []; for (const [k, re, need] of KINDS) { const hits = [...new Set((text.match(new RegExp(re.source, 'gi')) || []).map(x => x.toLowerCase()))]; if (hits.length >= (k === 'email' ? 2 : 1)) kindScores.push({ kind: k, hits }); }
  let kind = 'unknown', ev = []; if (chatLike) { kind = 'chat_conversation'; ev = ['two aligned sides with different bubble colours', ...cues.map(c => 'text cue: ' + c)]; }
  const strong = kindScores.sort((a, b) => b.hits.length - a.hits.length)[0]; if (strong && (kind === 'unknown' || strong.hits.length >= 3)) { kind = strong.kind; ev = strong.hits.map(h => 'text cue: ' + h); } if (kind === 'unknown' && messages.length) { kind = 'text_screenshot'; ev = ['readable text, no further structure recognised']; }
  const all = []; for (const l of readable) all.push(...IND.find(l.text, { ref: 'ocr_line', conf: l.conf, box: l.box }, 70));
  const inj = []; for (const l of readable) inj.push(...IND.injectionAttempts(l.text, { ref: 'ocr_line', box: l.box }));
  return { kind, kind_evidence: ev, kind_basis: 'visible text cues and layout only', app_cues: cues, header: header.length ? { text: header.map(l => l.text).join(' '), conf: +(header.reduce((a, l) => a + l.conf, 0) / header.length).toFixed(1), note: 'title-bar text; may name a contact or group; names are not evidence' } : null,
    messages: chatLike ? messages : [], blocks: chatLike ? undefined : messages.map(m => ({ id: m.id, text: m.text, box: m.box, ocr_conf: m.ocr_conf, min_word_conf: m.min_word_conf })), ocr_reliability: reliability, layout: { alignment_groups: [...sides], bubble_colours_differ: !!bgDiffer, roles }, indicators: IND.dedupe(all), injection_attempts: inj, text, limitations };
}
module.exports = { parse };
