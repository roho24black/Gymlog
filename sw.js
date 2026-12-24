const CACHE = 'gymlog-v8';

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then(c => {
      const scope = self.registration.scope;
      return fetch(scope, {cache: 'reload'})
        .then(r => { if (r.ok) return c.put(scope, r); })
        .catch(() => {});
    })
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k.startsWith('gymlog-') && k !== CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.headers.has('range')) return;

  const url = new URL(e.request.url);
  if (url.origin !== location.origin || url.pathname.endsWith('.mp4')) return;

  const isPage = url.pathname.endsWith('/') || url.pathname.endsWith('.html');

  if (isPage) {
    // Network-first: всегда свежий HTML, кэш только как fallback оффлайн
    e.respondWith(
      fetch(e.request)
        .then(async r => {
          const scope = self.registration.scope;
          const root = new URL(scope).pathname;
          const key = url.pathname === root || url.pathname === root + 'index.html' ? scope : e.request;
          if (r.ok) await caches.open(CACHE).then(c => c.put(key, r.clone())).catch(() => {});
          return r;
        })
        .catch(() => caches.match(e.request).then(c => c || caches.match(self.registration.scope)))
    );
  } else {
    // Иконка, манифест — сначала кэш
    e.respondWith(
      caches.match(e.request).then(r => r ||
        fetch(e.request).then(async res => {
          if (res.ok) await caches.open(CACHE).then(c => c.put(e.request, res.clone())).catch(() => {});
          return res;
        }).catch(() => new Response('', {status: 408}))
      )
    );
  }
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({type: 'window'}).then(list => {
      for (const c of list) if ('focus' in c) return c.focus();
      if (self.clients.openWindow) return self.clients.openWindow(self.registration.scope);
    })
  );
});
