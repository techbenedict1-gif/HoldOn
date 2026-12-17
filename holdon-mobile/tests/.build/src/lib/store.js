const { useEffect, useState, useCallback } = require('react');
const AsyncStorage = (require('@react-native-async-storage/async-storage').default || require('@react-native-async-storage/async-storage'));

const cache = {};
const subs = {};

/** Tiny persisted state hook: const [value, setValue] = useStore('key', default). Everything stays on the device. */
function useStore(key, def) {
  const [v, setV] = useState(cache[key] !== undefined ? cache[key] : def);
  useEffect(() => {
    let live = true;
    const fn = x => { if (live) setV(x); };
    (subs[key] = subs[key] || new Set()).add(fn);
    (async () => {
      if (cache[key] === undefined) {
        try { const raw = await AsyncStorage.getItem('holdon:' + key); cache[key] = raw ? JSON.parse(raw) : def; } catch (e) { cache[key] = def; }
      }
      if (live) setV(cache[key]);
    })();
    return () => { live = false; subs[key].delete(fn); };
  }, [key]);
  const set = useCallback(async nv => {
    const cur = cache[key] !== undefined ? cache[key] : def;
    const val = typeof nv === 'function' ? nv(cur) : nv;
    cache[key] = val;
    if (subs[key]) subs[key].forEach(f => f(val));
    try { await AsyncStorage.setItem('holdon:' + key, JSON.stringify(val)); } catch (e) {}
  }, [key]);
  return [v, set];
}

async function wipeAll() {
  try { const ks = await AsyncStorage.getAllKeys(); await AsyncStorage.multiRemove(ks.filter(k => k.startsWith('holdon:'))); } catch (e) {}
  Object.keys(cache).forEach(k => delete cache[k]);
}

module.exports.useStore = useStore;
module.exports.wipeAll = wipeAll;
module.exports.__esModule = true;
