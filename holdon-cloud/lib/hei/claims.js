'use strict';
/* Claim extraction: splits a submission into independent claim records. A long message is NEVER one claim. Pure/deterministic (no network, no LLM).
   Each claim: {id,text,type,entities,attributes,depends_on,checkable,time_sensitive,requested_action}. Types: authority_identity | payment_instruction | offer_promise | deadline_threat |
   requirement | legal_regulatory | contact_info | link_instruction | action_request | factual_statement. */
const urlx = require('../deeplink/urlx'); let INTENT = null; try { INTENT = require('../lang/intent'); } catch (e) { }
const BR = require('../deeplink/brand').BRANDS;
const RE = {
  money: /(?:₦|NGN|N|\$|USD|£|GBP|€|EUR|KES|GHS|ZAR)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|million|billion))?|\b\d[\d,]*(?:\.\d+)?\s?(?:naira|dollars|usd|ngn|pounds)\b/gi,
  date: /\b(?:\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?(?:,?\s+\d{4})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})\b/gi,
  time: /\b(?:before|by|within|in)\s+(?:\d+\s*(?:hours?|hrs?|minutes?|mins?|days?)|\d{1,2}(?::\d{2})?\s?(?:am|pm)|today|tonight|tomorrow|midnight)\b/gi,
  phone: /(?:\+?234|0)[789][01]\d{8}\b|\+\d{1,3}[\s-]?\d{2,4}[\s-]?\d{3,4}[\s-]?\d{3,4}\b/g,
  email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  account: /\b\d{10}\b/g,
};
const norm = (s, t) => t === 'money' ? String(s).replace(/[,\s]/g, '').toUpperCase().replace(/^NGN|^N(?=\d)/, '₦') : t === 'phone' ? String(s).replace(/[^\d+]/g, '').replace(/^\+?234/, '0') : String(s).toLowerCase().trim();
function splitSentences(t) { return String(t).replace(/\r/g, '').split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])|\n{1,}/).map(s => s.trim()).filter(s => s.length > 3); }
const AUTH = /\b(this is|i am|we are|from|official|officer|agent|manager|customer (care|service)|support team|on behalf of|representing|calling from|security (team|department))\b/i;
const OFFER = /\b(you (have )?(won|been selected|qualify|are eligible)|win|prize|grant|loan|free|bonus|guaranteed|earn|profit|returns?|interest|scholarship|job offer|vacancy|hiring|recruit|reward|cashback|refund)\b/i;
const THREAT = /\b(suspend|block|lock|deactivat|terminat|close[ds]?|arrest|legal action|expire|last chance|final (notice|warning)|will be (deleted|closed|blocked))\w*/i;
const REQ = /\b(requirement|required|must (submit|provide|pay|have)|you need to|eligible if|criteria|application (fee|deadline|link|portal)|registration fee|documents? needed)\b/i;
const LEGAL = /\b(act\b|section \d+|regulation|cbn|nafdac|efcc|firs|sec\b|ncc\b|law|court|compliance|licen[cs]e[sd]?)\b/i;
const PAY = /\b(send|transfer|pay|deposit|remit|credit)\b.{0,60}\b(account|acct|to|bank|wallet|number)\b|\b(account (number|no)|acct)\b/i;
function extract(text, { maxClaims = 40 } = {}) {
  const sents = splitSentences(String(text).slice(0, 8000)); const claims = []; const brandNames = Object.keys(BR);
  const urls = urlx.extract(text, 20);
  sents.forEach((s, i) => {
    const ent = []; for (const [t, re] of Object.entries(RE)) for (const m of s.matchAll(re)) ent.push({ type: t, text: m[0].trim(), normalised: norm(m[0], t) });
    for (const u of urlx.extract(s, 5)) ent.push({ type: 'url', text: u.host, normalised: u.url, flags: u.flags, shortener: u.isShortener });
    const low = s.toLowerCase(); for (const b of brandNames) if (new RegExp('\\b' + b.replace(/([a-z])(?=bank$)/, '$1') + '\\b', 'i').test(low) || (b === 'gtbank' && /\bgtb\b|\bguaranty trust\b/.test(low))) ent.push({ type: 'org', text: b, normalised: b });
    for (const m of s.matchAll(/\b(?:CBN|EFCC|FIRS|NAFDAC|NCC|NYSC|JAMB|WAEC|INEC|Central Bank of Nigeria|Federal Government|Ministry of [A-Z][a-z]+|Police|Customs)\b/g)) ent.push({ type: 'agency', text: m[0], normalised: m[0].toLowerCase() });
    let acts = []; if (INTENT) { try { acts = INTENT.analyse(s).acts.filter(a => a.counted && a.weight >= .4).map(a => a.act || a.id || a.type); } catch (e) { } }
    const types = []; if (AUTH.test(s) && ent.some(e => ['org', 'agency'].includes(e.type))) types.push('authority_identity'); if (PAY.test(s) || (ent.some(e => e.type === 'account') && ent.some(e => e.type === 'money'))) types.push('payment_instruction');
    if (OFFER.test(s)) types.push('offer_promise'); if (THREAT.test(s) || ent.some(e => e.type === 'time')) types.push('deadline_threat'); if (REQ.test(s)) types.push('requirement'); if (LEGAL.test(s) && ent.length) types.push('legal_regulatory');
    if (ent.some(e => ['phone', 'email'].includes(e.type))) types.push('contact_info'); if (ent.some(e => e.type === 'url') && /\b(click|visit|open|go to|log ?in|follow|tap|download|install|verify|apply|read|see|check|find|details|more info)\b/i.test(s)) types.push('link_instruction'); if (acts.length) types.push('action_request');
    if (!types.length && (ent.length || /\b(is|are|was|were|has|have|announced|launched|approved|will)\b/i.test(s)) && s.length > 25) types.push('factual_statement');
    if (!types.length) return;
    claims.push({ id: 'c' + (claims.length + 1), sentence_index: i, text: s.slice(0, 400), types, type: types[0], entities: ent, requested_action: acts.length ? acts : null, checkable: types.some(t => !['action_request'].includes(t)) || ent.length > 0, time_sensitive: ent.some(e => ['date', 'time'].includes(e.type)) || types.includes('deadline_threat') || types.includes('offer_promise'), depends_on: [] });
  });
  // dependencies: a claim that refers to an org/contact/link depends on the earlier claim that introduced the same entity (e.g. the payment claim depends on the identity claim)
  for (const c of claims) { const keys = c.entities.filter(e => ['org', 'agency'].includes(e.type)).map(e => e.normalised); for (const p of claims) if (p.id !== c.id && p.sentence_index < c.sentence_index && p.types.includes('authority_identity') && !c.types.includes('authority_identity')) { c.depends_on.push(p.id); break; } if (c.types.includes('payment_instruction') || c.types.includes('link_instruction')) { const id = claims.find(p => p.id !== c.id && p.types.includes('authority_identity')); if (id && !c.depends_on.includes(id.id)) c.depends_on.push(id.id); } }
  return { claims: claims.slice(0, maxClaims), urls: urls.map(u => u.url), truncated: claims.length > maxClaims, note: 'one record per claim; each is investigated independently' };
}
module.exports = { extract, splitSentences, RE, norm };
