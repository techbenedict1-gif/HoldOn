const { NativeModules, Platform, Linking } = require('react-native');

/** The optional Android module (see /native). In Expo Go and on iOS this is null and every call degrades gracefully. */
const N = NativeModules.HoldOn || null;
const hasNative = !!N && Platform.OS === 'android';

async function nativeStatus() {
  if (!hasNative) return null;
  try { return JSON.parse(await N.status()); } catch (e) { return null; }
}
async function nativeCall(fn, ...args) {
  if (!hasNative || typeof N[fn] !== 'function') return null;
  try { return await N[fn](...args); } catch (e) { return null; }
}
/** Opens a system settings screen. Android has dozens of direct screens; iOS only allows this app's own settings. */
async function openSystem(action) {
  try {
    if (Platform.OS === 'android' && action) { await Linking.sendIntent(action); return; }
    await Linking.openSettings();
  } catch (e) { try { await Linking.openSettings(); } catch (_) {} }
}
const ANDROID = {
  accessibility: 'android.settings.ACCESSIBILITY_SETTINGS',
  notificationAccess: 'android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS',
  security: 'android.settings.SECURITY_SETTINGS',
  apps: 'android.settings.APPLICATION_SETTINGS',
  privacy: 'android.settings.PRIVACY_SETTINGS',
  network: 'android.settings.WIRELESS_SETTINGS',
  date: 'android.settings.DATE_SETTINGS'
};
const openUrl = async u => { try { await Linking.openURL(u); } catch (e) {} };

module.exports.nativeStatus = nativeStatus;
module.exports.nativeCall = nativeCall;
module.exports.openSystem = openSystem;
module.exports.hasNative = hasNative;
module.exports.ANDROID = ANDROID;
module.exports.openUrl = openUrl;
module.exports.__esModule = true;
