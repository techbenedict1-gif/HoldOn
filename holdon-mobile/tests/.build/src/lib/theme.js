const { useColorScheme } = require('react-native');

const light = { bg: '#F2F6F7', card: '#FFFFFF', ink: '#12202A', mute: '#566872', line: '#D8E1E5', tide: '#0B7A75', tideD: '#075A56', tideL: '#DDF1EF', amber: '#E29A0B', amberL: '#FFF3D6', warn: '#D9661F', warnL: '#FDE9DC', siren: '#CC3326', sirenL: '#FCE4E1', ok: '#1E8E5A', okL: '#DFF3E8', white: '#FFFFFF' };
const dark = { bg: '#0C151B', card: '#141F27', ink: '#E7EFF2', mute: '#9AAEB8', line: '#243541', tide: '#2BB3AB', tideD: '#7FD6D0', tideL: '#12312F', amber: '#F0B13A', amberL: '#3A2E10', warn: '#F08A45', warnL: '#3B2314', siren: '#F0604F', sirenL: '#3D1B18', ok: '#41C487', okL: '#123223', white: '#FFFFFF' };

function useTheme() { return useColorScheme() === 'dark' ? dark : light; }
/** Risk level 0..3 -> colour and soft background. */
const lvColor = (c, l) => [c.ok, c.amber, c.warn, c.siren][l] || c.mute;
const lvSoft = (c, l) => [c.okL, c.amberL, c.warnL, c.sirenL][l] || c.card;
const lvOf = s => (s >= 70 ? 3 : s >= 40 ? 2 : s >= 15 ? 1 : 0);

module.exports.useTheme = useTheme;
module.exports.lvColor = lvColor;
module.exports.lvSoft = lvSoft;
module.exports.lvOf = lvOf;
module.exports.__esModule = true;
