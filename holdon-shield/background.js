/* HoldOn Shield: background service worker. Everything is local; the only network call is the optional threat-list download. */
if (typeof importScripts === 'function') importScripts('engine.js'); /* Chrome, Edge, Brave. Firefox and Safari list engine.js in the manifest instead. */

const DEFAULTS = {
  on: true, block: true,
  feeds: [{ id: 'openphish', name: 'OpenPhish community feed (free, non-commercial)', url: 'https://openphish.com/feed.txt', on: true }],
  personal: [], allow: {}
};
/* Shared hosts: never block the whole host from a feed, only the exact bad path. */
const SHARED = new Set(['google.com','github.io','githubusercontent.com','weebly.com','blogspot.com','wixsite.com','netlify.app','pages.dev','web.app','firebaseapp.com','herokuapp.com','vercel.app','glitch.me','000webhostapp.com','wordpress.com','azurewebsites.net','amazonaws.com','cloudfront.net','workers.dev','onrender.com','notion.site','canva.com','webflow.io','carrd.co','godaddysites.com','forms.gle','typeform.com']);
const DANGER = /\.(exe|msi|scr|bat|cmd|com|vbs|vbe|js|jse|wsf|hta|ps1|jar|apk|lnk|iso|dll|reg|pif|cpl|appx|msix|dmg|pkg)$/i;
const DOUBLE = /\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|txt|zip|rar|mp3|mp4)\.(exe|scr|bat|cmd|com|vbs|js|jse|lnk|jar|msi|apk|hta|ps1)$/i;
const PRIVATE = /^(?:localhost|10\.|127\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.)/;

let cfg = null, stats = null, FEED = { paths: new Map(), hosts: new Set(), n: 0, t: 0 }, readyP = null;

function ready() {
  return readyP || (readyP = (async () => {
    const s = await chrome.storage.local.get(['cfg', 'stats', 'feed']);
    cfg = Object.assign({}, DEFAULTS, s.cfg || {});
    stats = Object.assign({ blocked: 0, checked: 0, links: 0, downloads: 0 }, s.stats || {});
    if (s.feed) loadFeed(s.feed);
    applyPersonal();
  })());
}
const saveCfg = () => chrome.storage.local.set({ cfg });
const saveStats = () => chrome.storage.local.set({ stats });
function applyPersonal() { BLOCK = (cfg.personal || []).map(d => ({ k: 'domain', v: d, d: 0 })); }

/* ---------- threat list ---------- */
function feedKey(u) { return u.hostname.toLowerCase() + (u.pathname || '/').replace(/\/+$/, ''); }
function loadFeed(f) {
  const m = new Map();
  for (const k of f.urls || []) { const i = k.indexOf('/'); const h = i < 0 ? k : k.slice(0, i), p = i < 0 ? '' : k.slice(i); if (!m.has(h)) m.set(h, []); m.get(h).push(p); }
  FEED = { paths: m, hosts: new Set(f.hosts || []), n: (f.urls || []).length + (f.hosts || []).length, t: f.t || 0 };
}
function feedHit(u) {
  const h = u.hostname.toLowerCase(), reg = regDomain(h);
  if (FEED.hosts.has(h) || (!SHARED.has(reg) && FEED.hosts.has(reg))) return true;
  const ps = FEED.paths.get(h);
  if (ps) {
    const p = (u.pathname || '/').replace(/\/+$/, '');
    for (const q of ps) { if (q === '') { if (!SHARED.has(reg)) return true; } else if (p === q || p.startsWith(q + '/')) return true; }
  }
  return false;
}
function parseFeed(txt, urls, hosts) {
  for (let line of txt.split(/\r?\n/)) {
    line = line.trim(); if (!line || line[0] === '#') continue;
    if (/^https?:\/\//i.test(line)) { try { urls.add(feedKey(new URL(line))); } catch (e) {} }
    else if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(line)) hosts.add(line.toLowerCase());
  }
}
async function syncFeeds() {
  await ready();
  const urls = new Set(), hosts = new Set(); let ok = 0;
  for (const f of cfg.feeds.filter(x => x.on)) {
    try {
      const c = new AbortController(), to = setTimeout(() => c.abort(), 30000);
      const r = await fetch(f.url, { cache: 'no-store', signal: c.signal }); clearTimeout(to);
      if (!r.ok) continue;
      parseFeed((await r.text()).slice(0, 20e6), urls, hosts); ok++;
    } catch (e) {}
  }
  if (!ok) return false;
  const feed = { urls: [...urls].slice(0, 150000), hosts: [...hosts].slice(0, 300000), t: Date.now() };
  await chrome.storage.local.set({ feed }); loadFeed(feed); return true;
}

/* ---------- assessment ---------- */
const isAllowed = h => cfg.allow[h] && cfg.allow[h] > Date.now();
function assess(url) {
  let u; try { u = new URL(url); } catch (e) { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.toLowerCase();
  if (PRIVATE.test(host)) return null;
  if (isAllowed(host)) return { score: 0, block: false, src: 'allow', host };
  const a = analyzeURL(url); let score = a ? a.score : 0, src = null;
  if (feedHit(u)) { src = 'feed'; score = 100; }
  else if (blockMatch('domain', host)) { src = 'personal'; score = 100; }
  else if (score >= 65) src = 'heuristic';
  return { score, block: !!src, src, host, reg: a && a.reg };
}
function notify(title, message) {
  if (!chrome.notifications) return;
  chrome.notifications.create({ type: 'basic', iconUrl: 'icons/icon128.png', title, message, priority: 2 });
}

/* ---------- block dangerous navigation ---------- */
chrome.webNavigation.onBeforeNavigate.addListener(async d => {
  if (d.frameId !== 0) return;
  await ready(); if (!cfg.on) return;
  const r = assess(d.url); if (!r) return;
  stats.checked++;
  if (r.block && cfg.block) {
    stats.blocked++; saveStats();
    chrome.tabs.update(d.tabId, { url: chrome.runtime.getURL('warn.html') + '?u=' + encodeURIComponent(d.url) + '&src=' + r.src });
  } else if (r.score >= 35) {
    chrome.action.setBadgeText({ tabId: d.tabId, text: '!' });
    chrome.action.setBadgeBackgroundColor({ tabId: d.tabId, color: '#E29A0B' });
  } else { chrome.action.setBadgeText({ tabId: d.tabId, text: '' }); }
}, { url: [{ schemes: ['http', 'https'] }] });

/* ---------- guard downloads ---------- */
if (chrome.downloads && chrome.downloads.onCreated) chrome.downloads.onCreated.addListener(async it => {
  await ready(); if (!cfg.on) return;
  let name = ''; try { name = decodeURIComponent(new URL(it.finalUrl || it.url).pathname.split('/').pop() || ''); } catch (e) {}
  const full = (it.filename || '').split(/[\\/]/).pop() || name;
  const src = assess(it.referrer || it.url) || { score: 0 }, dl = assess(it.finalUrl || it.url) || { score: 0 };
  const bad = Math.max(src.score || 0, dl.score || 0) >= 35;
  const insecure = /^http:/i.test(it.finalUrl || it.url);
  if (DOUBLE.test(full) || DOUBLE.test(name) || (DANGER.test(full) || DANGER.test(name)) && (bad || insecure)) {
    try { await chrome.downloads.cancel(it.id); await chrome.downloads.erase({ id: it.id }); } catch (e) {}
    stats.downloads++; saveStats();
    notify('HoldOn stopped a download', (name || 'A file') + ' was blocked: ' + (DOUBLE.test(full + name) ? 'it hides a program behind a fake file type.' : 'a program from a risky or unencrypted source.'));
  } else if (DANGER.test(full) || DANGER.test(name)) {
    notify('Program file downloading', (name || 'This file') + ' can run code on your device. Only open it if you trust the site.');
  }
});

/* ---------- right-click checks ---------- */
function menus() {
  if (!chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'sel', title: 'Check this text with HoldOn', contexts: ['selection'] });
    chrome.contextMenus.create({ id: 'lnk', title: 'Check this link with HoldOn', contexts: ['link'] });
  });
}
if (chrome.contextMenus) chrome.contextMenus.onClicked.addListener(async (info) => {
  await ready();
  if (info.menuItemId === 'sel' && info.selectionText) {
    const r = analyzeText(info.selectionText);
    const t = ['No obvious scam tricks', 'A few warning signs', 'Likely a scam', 'Scam. Do not reply, pay or click'][r.lvl];
    notify('HoldOn: ' + t + ' (' + r.score + '/100)', r.family ? 'Looks like: ' + r.family.n + '. ' + r.family.verify : (r.hits[0] ? r.hits[0].r.why : 'Clean result does not prove safety. Verify via an official channel.'));
  } else if (info.menuItemId === 'lnk' && info.linkUrl) {
    const r = assess(info.linkUrl) || { score: 0 }; const a = analyzeURL(info.linkUrl);
    notify('HoldOn: link risk ' + r.score + '/100', r.src === 'feed' ? 'On a known phishing list.' : a && a.flags.length ? a.flags[0].text.replace(/&quot;/g, '"').replace(/&amp;/g, '&') : 'No red flags in the address.');
  }
});

/* ---------- audit other extensions ---------- */
async function audit() {
  if (!chrome.management) return [];
  const BROAD = ['<all_urls>', '*://*/*', 'http://*/*', 'https://*/*'];
  const SENS = ['webRequest', 'webRequestBlocking', 'cookies', 'history', 'tabs', 'nativeMessaging', 'debugger', 'clipboardRead', 'management', 'proxy', 'downloads', 'privacy', 'browsingData'];
  const all = await chrome.management.getAll();
  return all.filter(e => e.type === 'extension' && e.id !== chrome.runtime.id).map(e => {
    const perms = e.permissions || [], hosts = e.hostPermissions || [], why = []; let score = 0;
    if (hosts.some(h => BROAD.includes(h)) || perms.includes('<all_urls>')) { score += 30; why.push('Can read and change every site you visit'); }
    const sens = SENS.filter(p => perms.includes(p)); if (sens.length) { score += Math.min(30, sens.length * 8); why.push('Sensitive access: ' + sens.join(', ')); }
    if (['sideload', 'development', 'other'].includes(e.installType)) { score += 30; why.push('Not installed from the official store'); }
    return { id: e.id, name: e.name, enabled: e.enabled, score: Math.min(100, score), why };
  }).sort((a, b) => b.score - a.score);
}

/* ---------- messages from popup, warning page and content scripts ---------- */
async function handle(m) {
  switch (m.type) {
    case 'status': return { cfg, stats, feed: { n: FEED.n, t: FEED.t } };
    case 'assess': return assess(m.url);
    case 'feedCheck': return { hits: (m.urls || []).filter(x => { try { return feedHit(new URL(x)); } catch (e) { return false; } }) };
    case 'allow': cfg.allow[m.host] = Date.now() + 3600e3; await saveCfg(); return true;
    case 'syncNow': return { ok: await syncFeeds(), n: FEED.n, t: FEED.t };
    case 'setCfg': Object.assign(cfg, m.patch); applyPersonal(); await saveCfg(); return cfg;
    case 'stat': stats[m.k] = (stats[m.k] || 0) + (m.n || 1); saveStats(); return true;
    case 'audit': return audit();
    case 'disableExt': if (!chrome.management) return false; try { await chrome.management.setEnabled(m.id, false); return true; } catch (e) { return false; }
  }
}
chrome.runtime.onMessage.addListener((m, s, send) => { ready().then(() => handle(m)).then(send).catch(() => send(null)); return true; });

chrome.runtime.onInstalled.addListener(() => { menus(); chrome.alarms.create('feed', { periodInMinutes: 720, delayInMinutes: 1 }); syncFeeds(); });
chrome.runtime.onStartup.addListener(() => { chrome.alarms.get('feed', a => { if (!a) chrome.alarms.create('feed', { periodInMinutes: 720 }); }); });
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'feed') syncFeeds(); });
