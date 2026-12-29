/* eslint-disable no-restricted-globals */
// Custom Web Push event handlers imported by the Workbox service worker

self.addEventListener('push', (event) => {
  let payload = {
    title: 'JW Newsroom Tracker',
    body: 'A new article has been published on jw.org.',
    url: '/',
    articleId: 'newsroom-update',
    category: 'Newsroom',
    imageUrl: null,
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const options = {
    body: payload.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.articleId || 'jw-newsroom',
    renotify: true,
    data: {
      url: typeof payload.url === 'string' && payload.url.startsWith('/') ? payload.url : '/',
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
