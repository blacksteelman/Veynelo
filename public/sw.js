const CACHE = 'voxora-v16.0.0-1';
const DESKTOP_ASSETS=['/base.css','/chat-extras.js','/chat-rich.js','/click-guard.js','/frame-drag.js','/home15.js','/room15.js','/owner15.js','/push15.js','/olive-wall.js','/olive-sounds.js','/own-sounds.js','/v15.css','/touch-gestures.js','/link-bar.js','/quiet-hours.js','/enter-send.js','/room-views.js','/nav-width.js','/lobby-keys.js','/frame-pace.js','/open-in-app.js','/mobile-call.js','/avatar-still.js','/room-drafts.js','/plain-error.js','/settings-extra.js','/first-steps.js','/voice-tune.js','/entry-motion.js','/avatar-crop.js','/olive-world.js','/chat-files.js','/schedule.js','/keymap.js','/notify-center.js','/ui.css','/ui-hints.js','/lobby-preview.js','/brand.js','/glass.css','/motion.css','/themes.css','/features.css','/system.css','/chat-media.js','/chat-links.js','/app-update.js','/channels.js','/friends.js','/watch-together.js','/whats-new.js','/chat-roulette.js','/theme-sounds.js','/chat-polls.js','/ui-motion.js','/emoji-picker.js','/vendor/emoji/ru.json','/vendor/icons/lucide.js','/vendor/emoji/TwemojiCountryFlags.woff2','/room-social.js','/server-presence.js','/avatar-visuals.js','/ice-config.js','/presence-model.js','/voice-meter.js','/appearance-studio.js','/voice-visual.js','/room-events-line.js','/ui-sounds.js','/sounds/hen-cluck.ogg','/sounds/horse-neigh.ogg','/sounds/gull-call.ogg','/sounds/rooster-crow.ogg','/sounds/sheep-bleat.ogg'];
const FOUNDATION=['/voice-playback.js','/noise-gate.js','/base.css','/screen-presentation.js','/noise-processing.js','/avatar-storage.js','/vendor/noise/dist/index.js','/vendor/noise/dist/rnnoise.wasm','/vendor/noise/dist/rnnoise/workletProcessor.js'];
const SHELL = ['/','/app.js','/collaboration.js','/voice-activity.js','/base.css','/workspace-layout.js','/motion.js','/join-attempt.js','/conversation.js','/audio-devices.js','/process-audio.js','/process-audio-worklet.js','/design.js','/voxora.svg','/manifest.webmanifest','/icon-192.png','/icon-512.png','/sounds/cat-meow.oga','/sounds/duck-quack.ogg','/sounds/dog-bark.ogg'];
const NETWORK_FIRST = new Set(['/app.js','/collaboration.js','/voice-activity.js','/base.css','/workspace-layout.js','/motion.js','/join-attempt.js','/conversation.js','/audio-devices.js','/process-audio.js','/process-audio-worklet.js','/design.js','/sw.js','/manifest.webmanifest']);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([...new Set([...SHELL,...FOUNDATION,...DESKTOP_ASSETS])])   /* 16.0: the lists overlap — addAll refuses duplicates, so the worker never installed */).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      const copy = response.clone(); caches.open(CACHE).then(cache => cache.put('/', copy)); return response;
    }).catch(() => caches.match('/')));
    return;
  }
  if (NETWORK_FIRST.has(url.pathname)||FOUNDATION.includes(url.pathname)||DESKTOP_ASSETS.includes(url.pathname)) {
    // 16.0: the saved copy answers at once, a fresh one is fetched behind it for the next launch (a new release changes CACHE and reloads when free)
    const fresh = fetch(request).then(response => { if (response.ok) { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(request, copy)); } return response; });
    event.respondWith(caches.match(request).then(cached => { if (cached) { event.waitUntil(fresh.catch(() => {})); return cached; } return fresh; }).catch(() => fresh));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) caches.open(CACHE).then(cache => cache.put(request, response.clone()));
    return response;
  })));
});

// 15.0: a notification sent by the server while the page is closed
self.addEventListener('push', event => {
  let note = {}; try { note = event.data ? event.data.json() : {}; } catch { note = {body: event.data ? event.data.text() : ''}; }
  event.waitUntil(self.registration.showNotification(note.title || 'VEYNELO', {body: note.body || '', tag: note.tag || 'veynelo', icon: '/icon-192.png', badge: '/icon-192.png', data: {url: note.url || '/'}, renotify: true}));
});
self.addEventListener('notificationclick', event => {
  event.notification.close(); const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(list => { const open = list.find(c => new URL(c.url).origin === self.location.origin); // a window is open: bring it forward and tell it where the notification leads (a call → its room); the page decides (it will not leave a room it is in)
    if (open) { try { open.postMessage({type: 'voxora-open', url}); } catch {} return open.focus(); }
    return self.clients.openWindow(url); }));
});
