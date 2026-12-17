const React = (require('react').default || require('react')); const { useState } = require('react');
const { View } = require('react-native');
const { Screen, Seg, T, Card } = require('../components/ui');
const { MessageTool, LinkTool, NumberTool, QRTool, PasswordTool, CallTool, FileTool } = require('../components/CheckTools');
const { useRouter } = require('expo-router');
const { Btn, Row } = require('../components/ui');
const { SimpleCheck } = require('../components/Simple');
const { useStore } = require('../lib/store');
const { useRegion } = require('../lib/hooks');

const h = React.createElement;
function CheckScreen() {
  const [region] = useRegion(); const [alerts] = useStore('alerts', []); const router = useRouter(); const [simple] = useStore('simple', false); const [tab, setTab] = useState('msg');
  return h(Screen, { title: simple ? undefined : 'Check anything', sub: simple ? undefined : 'Paste it. See what they are after. Everything is checked on your phone.' },
    alerts.length ? h(Card, { accent: '#CC3326' }, h(T, { k: 'hint' }, 'SCAM RADAR'), h(T, { k: 'b', style: { marginTop: 2 } }, alerts[0].title), h(T, { k: 'hint', style: { marginTop: 2 } }, alerts[0].body), h(Row, null, h(Btn, { label: 'See all alerts (' + alerts.length + ')', kind: 'ghost', onPress: () => router.push('/alerts') }))) : null,
    simple ? h(SimpleCheck, { region }) : h(View, null,
      h(Seg, { items: [['msg', 'Message'], ['link', 'Link'], ['num', 'Number'], ['qr', 'QR code'], ['file', 'File'], ['pw', 'Password'], ['call', 'On a call']], value: tab, onChange: setTab }),
      tab === 'msg' ? h(MessageTool, { region }) : null, tab === 'link' ? h(LinkTool) : null, tab === 'num' ? h(NumberTool, { region }) : null,
      tab === 'qr' ? h(QRTool, { region }) : null, tab === 'file' ? h(FileTool) : null, tab === 'pw' ? h(PasswordTool) : null, tab === 'call' ? h(CallTool) : null,
      h(Card, null, h(T, { k: 'b' }, 'Why pause?'), h(T, { k: 'hint', style: { marginTop: 4 } }, 'In a 2025 survey of 46,000 adults in 42 markets, 57% met a scam in the past year, 23% lost money, and 73% said they could spot one. Scammers win by rushing you. Source: Global Anti-Scam Alliance and Feedzai, Global State of Scams 2025.'))));
}

module.exports.default = CheckScreen;
module.exports.__esModule = true;
