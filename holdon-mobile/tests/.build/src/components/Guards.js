const React = (require('react').default || require('react')); const { useEffect, useRef } = require('react');
const { AppState } = require('react-native');
const Clipboard = require('expo-clipboard');
const { useStore } = require('../lib/store');
const { analyze } = require('../lib/analyze');
const { notify, initNotifications } = require('../lib/notify');
const { radarAlerts } = require('../lib/radar');
const { ready, strategies } = require('../lib/cloud');

/** Invisible. Keeps watch while the app is open: scam radar from the community, and (if you turn it on) a check of what you just copied. */
function Guards() {
  const [prefs] = useStore('prefs', { radar: true, clip: false }); const [cloud] = useStore('cloud', { on: false, base: '', key: '' });
  const [alerts, setAlerts] = useStore('alerts', []); const [seen, setSeen] = useStore('seenCampaigns', []); const last = useRef('');
  useEffect(() => { initNotifications(); }, []);
  const check = async () => {
    try {
      if (prefs.radar && ready(cloud)) { const fresh = radarAlerts(await strategies(cloud), seen); if (fresh.length) { setAlerts(a => [...fresh, ...a].slice(0, 50)); setSeen(s => [...s, ...fresh.map(f => f.id)].slice(-200)); for (const f of fresh) await notify(f.title, f.body, { id: f.id }); } }
      if (prefs.clip) { const t = (await Clipboard.getStringAsync()) || ''; if (t.length >= 12 && t !== last.current) { last.current = t; const r = analyze(t); if (r.alarm) { const a = { id: 'clip' + Date.now(), kind: 'clipboard', title: 'Careful: what you just copied looks like a scam', body: 'Open HoldOn to see why before you reply, click or pay.', t: Date.now() }; setAlerts(x => [a, ...x].slice(0, 50)); await notify(a.title, a.body); } } }
    } catch (e) {}
  };
  useEffect(() => { check(); const sub = AppState.addEventListener('change', s => { if (s === 'active') check(); }); return () => { try { sub.remove(); } catch (e) {} }; }, [prefs.radar, prefs.clip, cloud && cloud.on, cloud && cloud.base]);
  return null;
}

module.exports.Guards = Guards;
module.exports.__esModule = true;
