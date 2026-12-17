/* OPTIONAL Expo config plugin: adds the Android native shield (notification alerts, DNS shield, call guard, app audit).
   Not needed for Expo Go or iOS. Untested against every Expo SDK, so build it in a dev build first. */
const { withDangerousMod, withAndroidManifest, withMainApplication } = require('@expo/config-plugins');
const fs = require('fs'), path = require('path');

module.exports = function withHoldOnAndroid(config) {
  const pkg = (config.android && config.android.package) || 'com.holdon.shield';
  config = withDangerousMod(config, ['android', async c => {
    const src = path.join(c.modRequest.projectRoot, 'native/android');
    const dir = path.join(c.modRequest.platformProjectRoot, 'app/src/main/java', ...pkg.split('.')); fs.mkdirSync(dir, { recursive: true });
    for (const f of fs.readdirSync(src).filter(x => x.endsWith('.kt'))) fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(src, f), 'utf8').replace(/^package .*$/m, 'package ' + pkg));
    const assets = path.join(c.modRequest.platformProjectRoot, 'app/src/main/assets'); fs.mkdirSync(assets, { recursive: true });
    for (const f of ['engine.html', 'engine.js']) fs.copyFileSync(path.join(src, 'assets', f), path.join(assets, f));
    return c;
  }]);
  config = withAndroidManifest(config, c => {
    const m = c.modResults.manifest; m['uses-permission'] = m['uses-permission'] || [];
    for (const p of ['android.permission.FOREGROUND_SERVICE', 'android.permission.QUERY_ALL_PACKAGES', 'android.permission.POST_NOTIFICATIONS', 'android.permission.INTERNET'])
      if (!m['uses-permission'].some(x => x.$['android:name'] === p)) m['uses-permission'].push({ $: { 'android:name': p } });
    const app = m.application[0]; app.service = app.service || [];
    const add = (name, perm, action, exported) => { if (app.service.some(s => s.$['android:name'] === name)) return; app.service.push({ $: { 'android:name': name, 'android:exported': String(exported), 'android:permission': perm }, 'intent-filter': [{ action: [{ $: { 'android:name': action } }] }] }); };
    add('.NotificationGuardService', 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE', 'android.service.notification.NotificationListenerService', true);
    add('.DnsShieldService', 'android.permission.BIND_VPN_SERVICE', 'android.net.VpnService', false);
    add('.CallGuardService', 'android.permission.BIND_SCREENING_SERVICE', 'android.telecom.CallScreeningService', true);
    return c;
  });
  config = withMainApplication(config, c => {
    let s = c.modResults.contents;
    if (!s.includes('HoldOnPackage')) s = s.replace(/(PackageList\(this\)\.packages\.apply\s*\{)/, '$1\n              add(HoldOnPackage())');
    c.modResults.contents = s; return c;
  });
  return config;
};
