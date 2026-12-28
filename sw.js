/* HoldOn service worker. Shell caching only; never caches API or authenticated responses. */
const V = 'holdon-v4';
const SHELL = ['./', './index.html', './offline.html', './install-state.js', './manifest.json', './icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-192.png', './icons/maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL))); /* no auto skipWaiting: page asks via SKIP_WAITING so updates are user-visible */ });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('holdon-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
function cacheable(r, u) {
  if (r.method !== 'GET') return false;
  if (r.headers.has('authorization')) return false;
  if (u.origin !== location.origin) return /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)$/.test(u.hostname);
  if (/^\/(v1|admin|api)(\/|$)/.test(u.pathname)) return false;
  return true;
}
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (!cacheable(r, u)) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })
      .catch(() => caches.match(r).then(h => h || caches.match('./index.html')).then(h => h || caches.match('./offline.html'))));
    return;
  }
  e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })
    .catch(() => r.destination === 'document' ? caches.match('./offline.html') : Response.error())));
});
/* Push: payload is deliberately generic (no message content). Details need an authenticated fetch. */
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil(self.registration.showNotification(String(d.title || 'HoldOn security alert').slice(0, 80), {
    body: String(d.body || 'Open HoldOn to review.').slice(0, 160), tag: d.id ? 'alert-' + d.id : 'holdon', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png',
    data: { url: typeof d.url === 'string' && d.url.startsWith('/') ? d.url : './index.html' }, requireInteraction: d.severity === 'critical'
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = new URL((e.notification.data || {}).url || './index.html', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { for (const c of cs) { if (c.url.startsWith(self.registration.scope) && 'focus' in c) return c.focus(); } return self.clients.openWindow(url); }));
});
self.addEventListener('pushsubscriptionchange', e => { e.waitUntil(self.clients.matchAll({ includeUncontrolled: true }).then(cs => cs.forEach(c => c.postMessage({ type: 'PUSH_RESUBSCRIBE' })))); });
