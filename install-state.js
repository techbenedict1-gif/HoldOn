/* Pure install-state logic (no storage; state is derived fresh every time). */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.HoldOnInstall = f(); })(this, function () {
  function browserKind(ua) {
    ua = ua || '';
    if (/iPad|iPhone|iPod/.test(ua)) return 'ios';
    if (/Firefox\//.test(ua) && /Android/.test(ua)) return 'firefox-android';
    if (/Firefox\//.test(ua)) return 'firefox';
    if (/Edg\//.test(ua)) return 'edge';
    if (/SamsungBrowser/.test(ua)) return 'samsung';
    if (/Chrome\//.test(ua)) return /Android/.test(ua) ? 'chrome-android' : 'chrome';
    if (/Safari\//.test(ua)) return 'safari';
    return 'other';
  }
  var HOW = {
    ios: 'In Safari tap the Share button, then "Add to Home Screen".',
    safari: 'In Safari choose File > Add to Dock (or Share > Add to Dock).',
    'firefox-android': 'In Firefox open the menu (three dots) and choose "Install".',
    firefox: 'Firefox on desktop cannot install web apps. Open HoldOn in Chrome or Edge to install it.',
    samsung: 'Open the menu and choose "Add page to" > "Home screen".',
    'chrome-android': 'Open the Chrome menu (three dots) and choose "Install app" or "Add to Home screen".',
    chrome: 'Click the install icon at the right end of the address bar, or open the menu and choose "Install HoldOn".',
    edge: 'Open the menu (three dots) > Apps > "Install this site as an app".',
    other: 'Use your browser menu and look for "Install" or "Add to Home Screen".'
  };
  /* in: {standalone:boolean, hasPrompt:boolean, relatedInstalled:boolean, ua:string}
     out: {state:'installed'|'promptable'|'manual', showButton:boolean, instructions:string|null} */
  function compute(i) {
    if (i.standalone || i.relatedInstalled) return { state: 'installed', showButton: false, instructions: null };
    if (i.hasPrompt) return { state: 'promptable', showButton: true, instructions: null };
    return { state: 'manual', showButton: true, instructions: HOW[browserKind(i.ua)] || HOW.other };
  }
  function isStandalone(w) {
    try {
      if (w.matchMedia && (w.matchMedia('(display-mode: standalone)').matches || w.matchMedia('(display-mode: window-controls-overlay)').matches || w.matchMedia('(display-mode: minimal-ui)').matches)) return true;
      if (w.navigator && w.navigator.standalone === true) return true;
      if (w.document && /^android-app:\/\//.test(w.document.referrer || '')) return true;
    } catch (e) {}
    return false;
  }
  return { compute: compute, browserKind: browserKind, isStandalone: isStandalone, HOW: HOW };
});
