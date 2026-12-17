const React = (require('react').default || require('react')); const { useState } = require('react');
const { View, Text } = require('react-native');
const Speech = require('expo-speech');
const { useRouter } = require('expo-router');
const { Card, T, Btn, Row, Field, shareText } = require('./ui');
const { ResultView } = require('./ResultView');
const { analyze } = require('../lib/analyze');
const { useTheme, lvColor } = require('../lib/theme');
const { useStore } = require('../lib/store');
const { tr } = require('../lib/i18n');

const h = React.createElement;

/** One big box, one big button, one traffic light, one sentence. For people who just want to know. */
function SimpleCheck({ region }) {
  const c = useTheme(); const router = useRouter(); const [lang] = useStore('lang', 'en');
  const [text, setText] = useState(''); const [r, setR] = useState(null); const [more, setMore] = useState(false);
  const say = lvl => tr(lang, 'v' + lvl) + ' ' + (lvl >= 2 ? tr(lang, 'act') : tr(lang, 'ok'));
  return h(View, null,
    h(T, { k: 'big', style: { fontSize: 30, marginBottom: 10 } }, tr(lang, 'q')),
    h(Field, { value: text, onChangeText: setText, multiline: true, placeholder: tr(lang, 'hint'), style: { fontSize: 18, minHeight: 160 } }),
    h(Row, null, h(Btn, { label: tr(lang, 'check'), style: { flex: 1, paddingVertical: 18 }, onPress: () => { if (text.trim().length > 5) { setR(analyze(text)); setMore(false); } } })),
    r ? h(View, { style: { alignItems: 'center', marginTop: 20 } },
      h(View, { style: { width: 130, height: 130, borderRadius: 65, backgroundColor: lvColor(c, r.lvl), alignItems: 'center', justifyContent: 'center' }, accessibilityLabel: 'Risk ' + r.score + ' out of 100' }, h(Text, { style: { color: '#FFFFFF', fontSize: 40, fontWeight: '800' } }, r.lvl >= 2 ? '!' : r.lvl === 1 ? '?' : '\u2713')),
      h(T, { k: 'big', style: { textAlign: 'center', marginTop: 14 } }, tr(lang, 'v' + r.lvl)),
      h(T, { k: 'p', style: { textAlign: 'center', marginTop: 8, fontSize: 18, lineHeight: 26 } }, r.lvl >= 2 ? tr(lang, 'act') : tr(lang, 'ok')),
      h(Row, { style: { justifyContent: 'center' } },
        h(Btn, { label: tr(lang, 'read'), onPress: () => { try { Speech.stop(); Speech.speak(say(r.lvl), { language: lang === 'pcm' ? 'en-NG' : 'en' }); } catch (e) {} } }),
        h(Btn, { label: tr(lang, 'share'), kind: 'ghost', onPress: () => shareText('Please look at this message with me before I do anything:\n\n' + text) })),
      h(Row, { style: { justifyContent: 'center' } },
        h(Btn, { label: more ? tr(lang, 'less') : tr(lang, 'more'), kind: 'ghost', onPress: () => setMore(!more) }),
        r.lvl >= 2 ? h(Btn, { label: tr(lang, 'help'), kind: 'danger', onPress: () => router.push('/rescue') }) : null)) : null,
    r && more ? h(ResultView, { r, region }) : null);
}

module.exports.SimpleCheck = SimpleCheck;
module.exports.__esModule = true;
