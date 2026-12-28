'use strict';
/* Threat relationship graph. Nodes: url, domain, ip, brand, redirect, form_target, script_host, cert, evidence. Edges carry confidence in
   {confirmed, strong, possible, weak, unverified} + provenance + expiry. Correlation is NEVER proof; nothing here names a person; only technical artefacts are nodes. */
const LEVELS = ['unverified', 'weak', 'possible', 'strong', 'confirmed'];
class ThreatGraph {
  constructor() { this.nodes = new Map(); this.edges = []; }
  node(type, id, attrs = {}) { const k = type + ':' + id; if (!this.nodes.has(k)) this.nodes.set(k, { key: k, type, id, ...attrs }); return k; }
  edge(from, to, rel, confidence, provenance, ttlDays = 30) {
    if (!LEVELS.includes(confidence)) throw new Error('bad confidence ' + confidence);
    if (/(person|individual|owner|actor|nationalit|ethnic|human)/i.test(rel)) throw new Error('graph never links technical artefacts to people');
    const ex = this.edges.find(e => e.from === from && e.to === to && e.rel === rel); if (ex) { if (LEVELS.indexOf(confidence) > LEVELS.indexOf(ex.confidence)) ex.confidence = confidence; ex.provenance = [...new Set([...ex.provenance, provenance])]; return ex; }
    const e = { from, to, rel, confidence, provenance: [provenance], expires: new Date(Date.now() + ttlDays * 864e5).toISOString() }; this.edges.push(e); return e;
  }
  toJSON() { return { nodes: [...this.nodes.values()], edges: this.edges.map(e => ({ ...e })), note: 'Relationships are technical correlations with stated confidence; correlation is not proof, and no edge identifies a person.' }; }
}
function build(inv) {
  const g = new ThreatGraph(); const root = g.node('url', inv.input.url); const dom = g.node('domain', inv.registrable); g.edge(root, dom, 'hosted_on', 'confirmed', 'url_parse');
  let prev = root; for (const h of inv.hops || []) { const hd = (() => { try { return new URL(h.url).hostname; } catch (e) { return null; } })(); if (!hd) continue; const n = g.node('url', h.url); if (n !== prev) g.edge(prev, n, 'redirects_to', 'confirmed', 'observed_hop'); prev = n; if (h.ip) g.edge(g.node('domain', hd), g.node('ip', h.ip), 'resolved_to', 'confirmed', 'fetch_resolution'); }
  const st = inv.static; if (st) { for (const f of st.forms) if (f.offsite && f.actionHost) g.edge(root, g.node('domain', f.actionHost), 'form_posts_to', 'confirmed', 'html_form'); for (const h of st.externalScriptHosts) g.edge(root, g.node('domain', h), 'loads_script_from', 'confirmed', 'html_script'); }
  for (const h of (inv.js && inv.js.externalHosts) || []) g.edge(root, g.node('domain', h), 'referenced_in_script', 'weak', 'js_static');
  const b = inv.brand && inv.brand.strongest; if (b) g.edge(dom, g.node('brand', b.brand), 'resembles_brand', b.level === 'strong' ? 'strong' : b.level === 'possible' ? 'possible' : 'weak', 'brand_module');
  const t = inv.hops && inv.hops.length && inv.hops[inv.hops.length - 1].tls; if (t && t.fingerprint256) g.edge(dom, g.node('cert', t.fingerprint256.slice(0, 23)), 'presents_cert', 'confirmed', 'tls');
  for (const p of inv.providers || []) if (p.status === 'ok' && /^listed/.test(p.verdict || '')) g.edge(dom, g.node('evidence', p.provider), 'listed_by', p.verdict === 'listed_verified' || p.verdict === 'listed' ? 'strong' : 'weak', p.provider);
  return g;
}
module.exports = { ThreatGraph, build, LEVELS };
