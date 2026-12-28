/* Data loading adapter. Every JSON pack is loaded through a STATIC require so Metro (Expo / React Native) and the web bundler can include it; no fs, path or Buffer is needed.
   Node, Expo and the browser bundle therefore share one code path. Packs load lazily on first use. */
const cache = {};
const loaders = {
  vectors: () => require('./data/vectors.json'), concepts: () => require('./data/concepts.json'), domains: () => require('./data/domains.json'),
  fusion: () => { try { return require('./data/fusion_model.json'); } catch (e) { return null; } },
  knowledge: () => require('./data/knowledge.json'),
  pos: () => require('./data/pos_model.json'),
  dep: () => require('./data/dep_model.json'),
  emoji: () => require('./data/emoji_kb.json')
};
function get(name) { if (!(name in cache)) { if (!loaders[name]) throw new Error('unknown data pack ' + name); try { cache[name] = loaders[name](); } catch (e) { if (name === 'fusion') cache[name] = null; else throw e; } } return cache[name]; }
/** base64 -> Uint8Array without Buffer (uses atob when Buffer is absent). */
function b64(str) {
  if (typeof Buffer !== 'undefined' && Buffer.from) { const b = Buffer.from(str, 'base64'); return new Uint8Array(b.buffer, b.byteOffset, b.length); }
  const bin = (typeof atob === 'function' ? atob : g => { throw new Error('no base64 decoder'); })(str), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out;
}
module.exports = { get, b64 };
