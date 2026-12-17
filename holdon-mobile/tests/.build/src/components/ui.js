const React = (require('react').default || require('react')); const { useEffect, useState } = require('react');
const { View, Text, Pressable, ScrollView, TextInput, Linking, Share } = require('react-native');
const { SafeAreaView } = require('react-native-safe-area-context');
const Svg = (require('react-native-svg').default || require('react-native-svg')); const { Circle, Text : SvgText } = require('react-native-svg');
const { useTheme, lvColor, lvSoft } = require('../lib/theme');
const { useStore } = require('../lib/store');

const h = React.createElement;

function Screen({ title, sub, children }) {
  const c = useTheme();
  return h(SafeAreaView, { style: { flex: 1, backgroundColor: c.bg }, edges: ['top'] },
    h(ScrollView, { contentContainerStyle: { padding: 16, paddingBottom: 48 }, keyboardShouldPersistTaps: 'handled' },
      title ? h(View, { style: { marginBottom: 14 } },
        h(Text, { style: { fontSize: 28, fontWeight: '800', color: c.ink } }, title),
        sub ? h(Text, { style: { color: c.mute, marginTop: 6, fontSize: 15, lineHeight: 21 } }, sub) : null) : null,
      children));
}
function Card({ children, style, accent }) {
  const c = useTheme();
  return h(View, { style: [{ backgroundColor: c.card, borderRadius: 16, padding: 16, marginTop: 12, borderWidth: 1, borderColor: accent || c.line }, accent ? { borderWidth: 1.5 } : null, style] }, children);
}
/** k: h2 | b | p | hint | big */
function T({ k = 'p', children, style, color }) {
  const c = useTheme(); const [sc] = useStore('scale', 1);
  const S = { h2: { fontSize: 18, fontWeight: '800', color: c.ink }, b: { fontSize: 15, fontWeight: '700', color: c.ink }, p: { fontSize: 15, lineHeight: 22, color: c.ink }, hint: { fontSize: 13, lineHeight: 19, color: c.mute }, big: { fontSize: 22, fontWeight: '800', color: c.ink } }[k];
  const sized = { ...S, fontSize: S.fontSize * (sc || 1), lineHeight: S.lineHeight ? S.lineHeight * (sc || 1) : undefined };
  return h(Text, { style: [sized, color ? { color } : null, style] }, children);
}
function Btn({ label, onPress, kind = 'primary', disabled, style }) {
  const c = useTheme();
  const bg = kind === 'primary' ? c.tide : kind === 'danger' ? c.siren : 'transparent';
  const fg = kind === 'ghost' ? c.ink : '#FFFFFF';
  return h(Pressable, { onPress: disabled ? undefined : onPress, accessibilityRole: 'button', accessibilityLabel: label, style: ({ pressed }) => [{ backgroundColor: bg, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16, opacity: disabled ? 0.45 : pressed ? 0.8 : 1, borderWidth: kind === 'ghost' ? 1.5 : 0, borderColor: c.line, alignItems: 'center' }, style] },
    h(Text, { style: { color: fg, fontWeight: '700', fontSize: 15 } }, label));
}
function Row({ children, style }) { return h(View, { style: [{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, alignItems: 'center' }, style] }, children); }
function Chip({ label, on, onPress, color }) {
  const c = useTheme();
  return h(Pressable, { onPress, accessibilityRole: 'button', accessibilityState: { selected: !!on }, style: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: on ? (color || c.tide) : c.line, backgroundColor: on ? (color || c.tide) : c.card } },
    h(Text, { style: { color: on ? '#FFFFFF' : c.ink, fontWeight: '600', fontSize: 14 } }, label));
}
/** Segmented control that scrolls sideways when there are many items. */
function Seg({ items, value, onChange }) {
  const c = useTheme();
  return h(ScrollView, { horizontal: true, showsHorizontalScrollIndicator: false, style: { marginVertical: 10 }, contentContainerStyle: { gap: 6 } },
    ...items.map(([k, label]) => h(Pressable, { key: k, onPress: () => onChange(k), accessibilityRole: 'tab', accessibilityState: { selected: value === k }, style: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 12, backgroundColor: value === k ? c.tide : c.card, borderWidth: 1, borderColor: value === k ? c.tide : c.line } },
      h(Text, { style: { color: value === k ? '#FFFFFF' : c.mute, fontWeight: '700', fontSize: 14 } }, label))));
}
function Field(props) {
  const c = useTheme();
  return h(TextInput, { placeholderTextColor: c.mute, autoCorrect: false, ...props, style: [{ backgroundColor: c.card, borderWidth: 1.5, borderColor: c.line, borderRadius: 14, padding: 12, fontSize: 15, color: c.ink, minHeight: 46 }, props.multiline ? { minHeight: 140, textAlignVertical: 'top' } : null, props.style] });
}
function Ring({ pct = 0, color, label, sub, size = 96 }) {
  const c = useTheme();
  const [p, setP] = useState(0);
  useEffect(() => {
    let t0 = Date.now(); const id = setInterval(() => { const t = Math.min(1, (Date.now() - t0) / 700); setP(pct * (1 - Math.pow(1 - t, 3))); if (t >= 1) clearInterval(id); }, 16);
    return () => clearInterval(id);
  }, [pct]);
  const C = 326.73;
  return h(Svg, { width: size, height: size, viewBox: '0 0 120 120', accessibilityLabel: label + ' ' + (sub || '') },
    h(Circle, { cx: 60, cy: 60, r: 52, stroke: c.line, strokeWidth: 10, fill: 'none' }),
    h(Circle, { cx: 60, cy: 60, r: 52, stroke: color || c.tide, strokeWidth: 10, fill: 'none', strokeLinecap: 'round', strokeDasharray: [C, C], strokeDashoffset: C * (1 - p / 100), transform: 'rotate(-90 60 60)' }),
    h(SvgText, { x: 60, y: sub ? 60 : 68, fontSize: 30, fontWeight: 'bold', fill: c.ink, textAnchor: 'middle' }, String(label)),
    sub ? h(SvgText, { x: 60, y: 78, fontSize: 11, fill: c.mute, textAnchor: 'middle' }, sub) : null);
}
function Verdict({ lvl, score, title, sub, ringLabel, ringSub }) {
  const c = useTheme();
  return h(View, { accessibilityLiveRegion: 'polite', style: { flexDirection: 'row', gap: 14, alignItems: 'center', padding: 14, borderRadius: 16, borderWidth: 1.5, borderColor: lvColor(c, lvl), backgroundColor: lvSoft(c, lvl), marginTop: 14 } },
    score !== undefined ? h(Ring, { pct: score, color: lvColor(c, lvl), label: ringLabel !== undefined ? ringLabel : score, sub: ringSub === undefined ? 'risk' : ringSub }) : null,
    h(View, { style: { flex: 1 } }, h(T, { k: 'h2' }, title), sub ? h(T, { k: 'p', style: { marginTop: 4 } }, sub) : null));
}
function Tick({ label, on, onPress, tone = 'danger' }) {
  const c = useTheme(); const col = tone === 'ok' ? c.ok : c.siren, soft = tone === 'ok' ? c.okL : c.sirenL;
  return h(Pressable, { onPress, accessibilityRole: 'checkbox', accessibilityState: { checked: !!on }, style: { flexDirection: 'row', gap: 12, padding: 13, marginTop: 8, borderRadius: 14, borderWidth: 1.5, borderColor: on ? col : c.line, backgroundColor: on ? soft : c.card } },
    h(View, { style: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: on ? col : c.line, backgroundColor: on ? col : 'transparent', alignItems: 'center', justifyContent: 'center' } }, on ? h(Text, { style: { color: '#FFFFFF', fontWeight: '800' } }, '\u2713') : null),
    h(Text, { style: { flex: 1, color: c.ink, fontSize: 15, lineHeight: 21 } }, label));
}
function Bullets({ items, style }) {
  const c = useTheme();
  return h(View, { style }, ...items.map((x, i) => h(View, { key: i, style: { flexDirection: 'row', gap: 8, marginTop: 6 } }, h(Text, { style: { color: c.tide, fontWeight: '800' } }, '\u2022'), h(Text, { style: { flex: 1, color: c.ink, fontSize: 15, lineHeight: 21 } }, x))));
}
function Steps({ items }) {
  const c = useTheme();
  return h(View, null, ...items.map((x, i) => h(View, { key: i, style: { flexDirection: 'row', gap: 10, marginTop: 8 } }, h(View, { style: { width: 24, height: 24, borderRadius: 12, backgroundColor: c.tideL, alignItems: 'center', justifyContent: 'center' } }, h(Text, { style: { color: c.tideD, fontWeight: '800', fontSize: 13 } }, String(i + 1))), h(Text, { style: { flex: 1, color: c.ink, fontSize: 15, lineHeight: 21 } }, x))));
}
function LinkRow({ title, note, url }) {
  const c = useTheme();
  return h(Pressable, { onPress: url ? () => Linking.openURL(url).catch(() => {}) : undefined, accessibilityRole: url ? 'link' : 'text', style: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.line } },
    h(Text, { style: { color: url ? c.tideD : c.ink, fontWeight: '700', fontSize: 15 } }, title + (url ? '  \u2197' : '')),
    note ? h(Text, { style: { color: c.mute, fontSize: 13, lineHeight: 19, marginTop: 2 } }, note) : null);
}
function Hit({ chip, quote, why, high }) {
  const c = useTheme();
  return h(View, { style: { borderLeftWidth: 5, borderLeftColor: high ? c.siren : c.amber, backgroundColor: c.card, borderRadius: 10, padding: 12, marginTop: 8, borderWidth: 1, borderColor: c.line } },
    h(Text, { style: { alignSelf: 'flex-start', backgroundColor: c.amberL, color: c.ink, fontWeight: '700', fontSize: 12, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99, overflow: 'hidden' } }, chip),
    quote ? h(Text, { style: { color: c.ink, fontWeight: '600', marginTop: 6 } }, '\u201C' + String(quote).slice(0, 120) + '\u201D') : null,
    h(Text, { style: { color: c.mute, fontSize: 14, lineHeight: 20, marginTop: 4 } }, why));
}
function shareText(msg) { return Share.share({ message: msg }).catch(() => {}); }

module.exports.Screen = Screen;
module.exports.Card = Card;
module.exports.T = T;
module.exports.Btn = Btn;
module.exports.Row = Row;
module.exports.Chip = Chip;
module.exports.Seg = Seg;
module.exports.Field = Field;
module.exports.Ring = Ring;
module.exports.Verdict = Verdict;
module.exports.Tick = Tick;
module.exports.Bullets = Bullets;
module.exports.Steps = Steps;
module.exports.LinkRow = LinkRow;
module.exports.Hit = Hit;
module.exports.shareText = shareText;
module.exports.__esModule = true;
