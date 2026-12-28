// node build_emoji_kb.js <gemoji/db/emoji.json> <out.json>
// Source: github/gemoji db/emoji.json (MIT, Copyright 2019 GitHub, Inc.). Keeps name, category, tags, unicode_version only. Keys have VS16 and skin-tone modifiers stripped.
const fs = require('fs'); const [src, out] = process.argv.slice(2); const d = JSON.parse(fs.readFileSync(src, 'utf8'));
const key = e => [...e].filter(c => !/[\uFE0F\uFE0E]/.test(c)).join('');
const kb = {}; for (const r of d) kb[key(r.emoji)] = { n: r.description, c: r.category, t: r.tags, v: r.unicode_version };
fs.writeFileSync(out, JSON.stringify({ source: 'github/gemoji@fadaeaf1 db/emoji.json (MIT)', count: Object.keys(kb).length, kb }));
console.log(Object.keys(kb).length);
