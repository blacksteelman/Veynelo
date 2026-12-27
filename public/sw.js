const CACHE = 'voxora-v17.0.41-next.1';
const documentShell = '/index.html';
const layoutEntry = '/layout.js?v=17.0.41';
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const result = await fetch('/assets-v17.json', {cache: 'no-store'});
    if (!result.ok) throw Error('Не удалось получить список файлов');
    const files = await result.json();
    for (let i = 0; i < files.length; i += 12) {
      const batch = files.slice(i, i + 12).map(file =>
        new Request(new URL(file, self.location.origin), {cache: 'reload'})
      );
      await cache.addAll(batch);
    }
    const shell = await cache.match(documentShell);
    if (!shell || !(await shell.text()).includes(layoutEntry)) {
      throw Error('Версия оболочки отличается от версии файлов интерфейса');
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('voxora-v') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (req.mode === 'navigate' && (url.pathname === '/' || url.pathname.startsWith('/room/'))) {
    const cache = caches.open(CACHE);
    const fresh = fetch(req).then(async response => {
      if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
        const copy = response.clone();
        // Keep the shell and module versions in sync when the server deploys an update.
        if ((await copy.clone().text()).includes(layoutEntry)) {
          await (await cache).put(documentShell, copy);
        } else {
          return (await (await cache).match(documentShell)) || response;
        }
      }
      return response;
    });
    event.waitUntil(fresh.catch(() => {}));
    // Explicit reloads still request the current server build when it is available.
    event.respondWith(cache.then(async c => {
      const saved = await c.match(documentShell);
      if (saved && req.cache !== 'reload' && req.cache !== 'no-cache') return saved;
      try {return await fresh;} catch (error) {if (saved) return saved;throw error;}
    }));
    return;
  }
  if (/^\/(api|updates|i)\//.test(url.pathname) || req.mode === 'navigate') return;
  event.respondWith(caches.open(CACHE).then(async c => await c.match(req) || fetch(req)));
});
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data?.json() || {}; } catch {}
  event.waitUntil(self.registration.showNotification(data.title || 'VEYNELO', {
    body: data.body || '', tag: data.tag || 'veynelo', icon: '/icon-192.png', data: {url: data.url || '/'}
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  let url;
  try { url = new URL(event.notification.data?.url || '/', location.origin); } catch { return; }
  if (url.origin !== location.origin) return;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({type:'window',includeUncontrolled:true});
    const app = windows.find(client => {
      const path = new URL(client.url).pathname;
      return path === '/' || path.startsWith('/room/');
    });
    if (!app) return clients.openWindow(url.href);
    app.postMessage({type:'voxora-open',url:url.href});
    return app.focus();
  })());
});
