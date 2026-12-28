#!/usr/bin/env node
'use strict';
/* Builds the offline threat-intelligence pack from a local clone of mitchellkrogza/Phishing.Database (MIT).
   usage: node tools/intel/build_threat_pack.js <clone_dir> [--ttl-days 14]
   Output: overlay/src/lib/intel/data/threat_domains.json (active phishing domains + URL host index), overlay/src/lib/intel/data/threat_manifest.json (provenance, counts, checksums, expiry). */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const dir = process.argv[2]; if (!dir) { console.error('clone dir required'); process.exit(2); }
const ti = process.argv.indexOf('--ttl-days'), ttl = ti > 0 ? +process.argv[ti + 1] : 14;
const readAll = sub => fs.readdirSync(path.join(dir, sub)).filter(f => /^phishing-(domains|links)-ACTIVE\d*\.txt$/.test(f)).flatMap(f => fs.readFileSync(path.join(dir, sub, f), 'utf8').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#')));
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const DOM = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const rawDom = readAll('phishing-domains-ACTIVE'), rawLinks = readAll('phishing-links-ACTIVE');
const rej = { badFormat: 0, dup: 0 }, domains = new Set();
for (const d of rawDom) { const x = d.toLowerCase().replace(/^\*\./, '').replace(/\.$/, ''); if (!DOM.test(x)) { rej.badFormat++; continue; } if (domains.has(x)) { rej.dup++; continue; } domains.add(x); }
let linkHosts = 0; for (const u of rawLinks) { try { const h = new URL(/^[a-z]+:\/\//i.test(u) ? u : 'http://' + u).hostname.toLowerCase(); if (DOM.test(h) && !domains.has(h)) { domains.add(h); linkHosts++; } } catch (e) { rej.badFormat++; } }
const snap = cp.execSync('git log -1 --format=%cI', { cwd: dir }).toString().trim(), commit = cp.execSync('git rev-parse HEAD', { cwd: dir }).toString().trim();
fs.mkdirSync('overlay/src/lib/intel/data', { recursive: true });
const list = [...domains].sort();
// compact index: 6-byte (48-bit) FNV-1a-style hash per host, sorted, base64. Collision chance per lookup ~ n/2^48 (~1e-9). Hosts are NOT recoverable from the pack.
function h48(str) { let a = 0x811c9dc5, b = 0x01000193 ^ 0x9e3779b9; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ (c + i), 0x85ebca6b) >>> 0; b ^= b >>> 13; } return [(b >>> 0) & 0xffff, a >>> 0]; }
const hs = list.map(h48).map(([hi, lo]) => hi * 4294967296 + lo).sort((x, y) => x - y).filter((v, i, ar) => !i || v !== ar[i - 1]);
const buf = Buffer.alloc(hs.length * 6); hs.forEach((v, i) => { buf.writeUIntBE(v, i * 6, 6); });
const body = JSON.stringify({ n: hs.length, h: buf.toString('base64') });
 fs.writeFileSync('overlay/src/lib/intel/data/threat_domains.json', body);
const expires = new Date(new Date(snap).getTime() + ttl * 864e5).toISOString();
const manifest = { id: 'phishing-database-active', kind: 'time-sensitive-threat-intel', publisher: 'Phishing.Database (Mitchell Krog, Nissar Chababy, contributors)', source: 'https://github.com/mitchellkrogza/phishing.database', upstreamCommit: commit, snapshotDate: snap, builtAt: new Date().toISOString(), licence: 'MIT', commercialUse: true, redistribution: true, attribution: 'Copyright (c) 2018-2025 Mitchell Krog, Nissar Chababy, Phishing.Database Contributors (MIT)', provenanceNote: 'Aggregated community feed; entries are tested for liveness by PyFunceble but are NOT individually human-verified. Listing is an indicator, not proof.', records: { activeDomainFile: rawDom.length, activeLinkFile: rawLinks.length, uniqueHostsInPack: list.length, hashedEntries: hs.length, hashBits: 48, hostsAddedFromLinks: linkHosts, rejected: rej }, ttlDays: ttl, expiresAt: expires, afterExpiryBehaviour: 'lookups return status "stale" (never "active threat") until the pack is refreshed', sha256: sha(body), bytes: body.length, knownLimits: ['no legitimate negatives', 'shared-hosting parent domains may be listed for one bad subpath', 'no first-seen per record (snapshot-level date only)'] };
fs.writeFileSync('overlay/src/lib/intel/data/threat_manifest.json', JSON.stringify(manifest, null, 1)); console.log(JSON.stringify(manifest, null, 1));
