// CryptoChecker service worker: only shows price-alert push notifications (no offline caching).
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: 'CryptoChecker', body: event.data?.text() }; }
  event.waitUntil(self.registration.showNotification(data.title || 'CryptoChecker alert', {
    body: data.body || '',
    icon: '/coin.svg',
    badge: '/coin.svg',
    tag: data.tag,
    data: { url: data.url || '/alerts' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/alerts', self.location.origin).href;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = tabs.find((t) => t.url.startsWith(self.location.origin));
    if (open) { await open.focus(); return open.navigate(url); }
    return self.clients.openWindow(url);
  })());
});
