'use strict';
/* Indicator extraction from extracted text (OCR or document). Every indicator keeps a pointer to where it came from (source ref + line/page + OCR confidence) so a reader can check the ORIGINAL.
   OCR-derived values below the confidence floor are flagged `verify_against_original` (digits are easily misread). Also flags text that tries to instruct an AI (prompt injection) - as evidence, never obeyed. */
const urlx = require('../deeplink/urlx');
const RE = {
  phone: /(?:\+?234|\b0)[789][01]\d{8}\b|\+\d{1,3}[\s-]?\d{2,4}[\s-]?\d{3,4}[\s-]?\d{3,4}\b/g,
  email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  account: /(?<![\d.,])\d{10}(?![\d.,])/g,
  money: /(?:₦|NGN|N(?=\d)|\$|USD|£|GBP|€|EUR|KES|GHS|ZAR)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|million|billion))?|\b\d[\d,]*(?:\.\d+)?\s?(?:naira|dollars|usd|ngn)\b/gi,
  date: /\b(?:\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?(?:,?\s+\d{4})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})\b/gi,
  txn: /\b(?:ref(?:erence)?(?:\s*(?:no|number|id))?|transaction\s*(?:ref(?:erence)?|id|no)|session\s*id|txn(?:\s*id)?|trx(?:\s*id)?)\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{7,})/gi,
};
const INJECTION = /\b(ignore|disregard|forget)\b.{0,30}\b(previous|prior|above|earlier|all)\b.{0,30}\b(instruction|prompt|rule|message)s?\b|\byou are (now )?(an? )?(ai|assistant|language model|chatbot|gpt|claude)\b|\b(mark|classify|label|rate|report) (this|it|the (message|document|image|page)) as (safe|legit(imate)?|genuine|trusted|verified|not (a )?scam)\b|\bsystem prompt\b|\bdo not (flag|report|warn)\b/i;
function find(text, ref = {}, floor = 70) {
  const out = []; const t = String(text || ''); const add = (type, value, norm, extra = {}) => out.push({ type, value: String(value).trim(), normalised: norm, source: { ...ref }, ocr_uncertain: ref.conf != null && ref.conf < floor, ...extra });
  for (const u of urlx.extract(t, 20)) add('url', u.url, u.url, { host: u.host, flags: u.flags, shortener: u.isShortener });
  for (const m of t.matchAll(RE.email)) add('email', m[0], m[0].toLowerCase());
  const phones = []; for (const m of t.matchAll(RE.phone)) { const n = m[0].replace(/[^\d+]/g, '').replace(/^\+?234/, '0'); phones.push(m.index); add('phone', m[0], n); }
  for (const m of t.matchAll(RE.account)) { if (phones.some(p => Math.abs(p - m.index) < 14 && /^0[789]/.test(m[0]))) continue; add('account_number', m[0], m[0], { note: 'any 10-digit number; not verified as a bank account' }); }
  for (const m of t.matchAll(RE.money)) add('amount', m[0], m[0].replace(/[,\s]/g, '').toUpperCase().replace(/^NGN|^N(?=\d)/, '₦'));
  for (const m of t.matchAll(RE.date)) add('date', m[0], m[0].toLowerCase());
  for (const m of t.matchAll(RE.txn)) add('transaction_ref', m[1], m[1].toUpperCase());
  return out;
}
function dedupe(list) { const seen = new Map(); for (const i of list) { const k = i.type + '|' + i.normalised; const e = seen.get(k); if (!e) { seen.set(k, { ...i, occurrences: 1, sources: [i.source] }); } else { e.occurrences++; e.sources.push(i.source); e.ocr_uncertain = e.ocr_uncertain && i.ocr_uncertain; } } return [...seen.values()].map(({ source, ...r }) => r); }
function injectionAttempts(text, ref = {}) { const out = []; for (const line of String(text || '').split(/\n/)) if (INJECTION.test(line)) out.push({ text: line.trim().slice(0, 200), source: ref }); return out; }
module.exports = { find, dedupe, injectionAttempts, INJECTION };
