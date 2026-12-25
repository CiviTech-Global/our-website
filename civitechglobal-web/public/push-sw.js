/*
 * Shows this site's notifications while no page of it is open.
 *
 * Only that: it keeps no pages and answers no requests, so it can never serve
 * an old version of the site. Registered when a member turns notifications on
 * (src/lib/webPush.ts), with the language's path prefix as ?base=.
 */
const base = new URL(self.location.href).searchParams.get('base') || '';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    // A browser may wake us with nothing; it still expects a notice shown.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || self.location.hostname, {
      body: message.body || '',
      icon: '/favicon.png',
      dir: 'auto',
      data: { link: message.link },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data && event.notification.data.link;
  // A path on this site and nothing else.
  const path = typeof link === 'string' && /^\/(?!\/)/.test(link) ? link : '/dashboard/notifications';
  const url = new URL(base + path, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window' });
      for (const page of open) {
        try {
          await page.navigate(url);
          return await page.focus();
        } catch {
          // A page from before this worker cannot be steered: try the next.
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
