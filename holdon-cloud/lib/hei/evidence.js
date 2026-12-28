'use strict';
/* Evidence store. A record can ONLY be created from a real retrieval (guarded fetch result with a content hash, or a named trusted integration response with a hash). The passage must literally occur in the
   retrieved text, so no model (or bug) can invent a source or a quotation. Persisted in SQLite (node:sqlite) so investigations can be audited and reproduced. */
const crypto = require('crypto'); const { DatabaseSync } = require('node:sqlite'); const sources = require('./sources'); const sx = require('../deeplink/staticx');
const sha = s => crypto.createHash('sha256').update(s).digest('hex'); const flat = s => String(s).replace(/\s+/g, ' ').trim().toLowerCase();
function pubDate(html) { const m = html.match(/(?:article:published_time|datePublished|og:published_time|pubdate|date)["']?\s*(?:content=|:)\s*["']([0-9]{4}-[0-9]{2}-[0-9]{2}[^"']*)["']/i) || html.match(/<time[^>]+datetime=["']([0-9]{4}-[0-9]{2}-[0-9]{2}[^"']*)["']/i); return m ? m[1].slice(0, 10) : null; }
function publisher(html, host) { const m = html.match(/<meta[^>]+(?:property=["']og:site_name["']|name=["']application-name["'])[^>]+content=["']([^"']+)["']/i); return (m ? m[1] : host).slice(0, 120); }
function freshness(published, now = Date.now()) { if (!published) return 'undated'; const d = (now - Date.parse(published)) / 864e5; return d < 0 ? 'future_dated' : d <= 30 ? 'recent' : d <= 365 ? 'within_year' : 'older_than_year'; }
class EvidenceStore {
  constructor(file = ':memory:') { this.db = new DatabaseSync(file); this.db.exec(`CREATE TABLE IF NOT EXISTS evidence(id TEXT PRIMARY KEY, inv TEXT, tenant TEXT, rec TEXT, at TEXT); CREATE INDEX IF NOT EXISTS e_inv ON evidence(inv,tenant);
    CREATE TABLE IF NOT EXISTS investigations(id TEXT PRIMARY KEY, tenant TEXT, status TEXT, created TEXT, updated TEXT, report TEXT, stop_reason TEXT, units INTEGER DEFAULT 0, attempts INTEGER DEFAULT 0, input_hash TEXT);`); }
  /** fromRetrieval: fetch = result of deeplink/fetcher.safeFetch OR {integration, url, text, sha256}. Throws unless real retrieval material is present. */
  add({ investigation, tenant = 'default', fetch, url, claimIds = [], relation = 'mentions', passage = null, method, now = Date.now(), officialRegistry, claimedOrg }) {
    let text, html = '', finalUrl, hash, tls = null, hops = [], title = '';
    if (fetch && fetch.final && fetch.final.body) { const f = fetch.final; if (!/html|text|xml|json/i.test(f.contentType || '')) throw new Error('evidence_requires_text_content'); html = f.body.toString('utf8'); text = /html/i.test(f.contentType) ? sx.visibleText(html) : html; finalUrl = f.url; hash = f.sha256; tls = f.tls; hops = fetch.hops.map(h => ({ url: h.url, status: h.status, ip: h.ip })); method = method || 'guarded_fetch'; title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || ''; }
    else if (fetch && fetch.integration && fetch.text && fetch.sha256 && sha(fetch.text) === fetch.sha256) { text = fetch.text; finalUrl = fetch.url || url; hash = fetch.sha256; method = 'integration:' + fetch.integration; title = fetch.title || ''; }
    else throw new Error('evidence_requires_real_retrieval: no retrieved content with a verifiable hash');
    if (passage != null && !flat(text).includes(flat(passage))) throw new Error('passage_not_found_in_retrieved_content');
    const host = new URL(finalUrl).hostname; const cl = sources.classify(finalUrl, { officialRegistry, claimedOrg, tls, finalHostDiffers: !!(url && new URL(url).hostname !== host) }); const published = html ? pubDate(html) : (fetch.published || null);
    const rec = { id: 'ev_' + sha(finalUrl + hash + (passage || '')).slice(0, 12), investigation, source_url: url || finalUrl, final_url: finalUrl, domain: host, page_title: title.replace(/\s+/g, ' ').trim().slice(0, 200), publisher: html ? publisher(html, host) : host, retrieved_at: new Date(now).toISOString(), published, passage: passage ? String(passage).slice(0, 600) : null, claim_ids: claimIds, relation, source_class: cl.class, authority_rank: cl.authority_rank, authentication: { factors: cl.factors, limits: cl.limits, official: cl.official, tls_valid: tls ? tls.authorized : null }, provenance: { hops }, retrieval_method: method, freshness: freshness(published, now), content_sha256: hash, text: text.slice(0, 60000), text_sha256: sha(text) };
    this.db.prepare('INSERT OR REPLACE INTO evidence VALUES(?,?,?,?,?)').run(rec.id, investigation, tenant, JSON.stringify(rec), rec.retrieved_at); return rec;
  }
  list(inv, tenant = 'default') { return this.db.prepare('SELECT rec FROM evidence WHERE inv=? AND tenant=?').all(inv, tenant).map(r => JSON.parse(r.rec)); }
  /** reproducibility check: stored text still hashes to stored hash */
  verify(rec) { return sha(rec.text) === rec.text_sha256; }
}
module.exports = { EvidenceStore, pubDate, freshness, sha, flat };
