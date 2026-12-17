/* Run once after setup: node tools/patch-config.js [--native] */
const fs = require('fs');
const f = 'app.json'; const j = JSON.parse(fs.readFileSync(f, 'utf8')); const e = j.expo || (j.expo = {});
e.name = 'HoldOn'; e.slug = 'holdon'; e.scheme = 'holdon'; e.userInterfaceStyle = 'automatic';
e.android = Object.assign({}, e.android, { package: 'com.holdon.shield' }); e.ios = Object.assign({}, e.ios, { bundleIdentifier: 'com.holdon.shield', supportsTablet: true });
e.plugins = (e.plugins || []).filter(p => (Array.isArray(p) ? p[0] : p) !== 'expo-camera' && (Array.isArray(p) ? p[0] : p) !== './plugins/withHoldOnAndroid');
e.plugins.push(['expo-camera', { cameraPermission: 'HoldOn uses the camera to read QR codes. Nothing is uploaded.' }]);
if (process.argv.includes('--native')) e.plugins.push('./plugins/withHoldOnAndroid');
fs.writeFileSync(f, JSON.stringify(j, null, 2)); console.log('app.json updated' + (process.argv.includes('--native') ? ' (Android native plugin enabled)' : ''));
