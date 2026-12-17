const React = (require('react').default || require('react')); const { useEffect } = require('react');
const { Tabs } = require('expo-router');
const { StatusBar } = require('expo-status-bar');
const { Ionicons } = require('@expo/vector-icons');
const { useTheme } = require('../lib/theme');
const { useStore } = require('../lib/store');
const { guessRegion, HOMES } = require('../lib/region');
const { setHome, setBlock } = require('../lib/analyze');
const { nativeCall } = require('../lib/native');
const { ready, register, fetchFeed, mergeFeed } = require('../lib/cloud');
const { Guards } = require('../components/Guards');

const h = React.createElement;
const tab = (name, title, icon) => h(Tabs.Screen, { key: name, name, options: { title, tabBarIcon: ({ color, size }) => h(Ionicons, { name: icon, color, size }) } });

function Layout() {
  const c = useTheme();
  const [region] = useStore('region', null);
  const [block] = useStore('block', []); const [cloud, setCloud] = useStore('cloud', { on: false, base: '', key: '' }); const [feed, setFeed] = useStore('feed', { version: 0, items: [] });
  useEffect(() => { setHome(HOMES[region || guessRegion()] || null); }, [region]);
  useEffect(() => { const b = [...(block || []), ...((feed && feed.items) || []).map(i => ({ k: i.k === 'phone' ? 'phone' : 'domain', v: i.v }))]; setBlock(b); nativeCall('setBlocklist', b.filter(x => x.k === 'domain').map(x => x.v), b.filter(x => x.k === 'phone').map(x => x.v)); }, [block, feed]);
  useEffect(() => {
    if (!cloud || !cloud.on || !cloud.base) return; let live = true;
    (async () => { try { let c = cloud; if (!c.key) { const key = await register(c); c = { ...c, key }; if (live) setCloud(c); } const upd = await fetchFeed(c, feed.version); if (live) setFeed(mergeFeed(feed, upd)); } catch (e) {} })();
    return () => { live = false; };
  }, [cloud && cloud.on, cloud && cloud.base]);
  return h(React.Fragment, null,
    h(StatusBar, { style: 'auto' }), h(Guards),
    h(Tabs, { screenOptions: { headerShown: false, tabBarActiveTintColor: c.tide, tabBarInactiveTintColor: c.mute, tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line }, tabBarLabelStyle: { fontWeight: '700', fontSize: 11 } } },
      tab('index', 'Check', 'shield-checkmark'), tab('verify', 'Verify', 'search'), tab('rescue', 'It happened', 'medkit'), tab('train', 'Train', 'school'), tab('shield', 'Shield', 'lock-closed'), h(Tabs.Screen, { key: 'plans', name: 'plans', options: { href: null } }), h(Tabs.Screen, { key: 'alerts', name: 'alerts', options: { href: null } })));
}

module.exports.default = Layout;
module.exports.__esModule = true;
