/* Bump this key when shipping a new version so installed PWAs replace old cached files. */
const CACHE_NAME = 'the-mane-edit-pwa-v14';
const ASSETS = [
  './index.html','./styles.css','./poster-templates.css','./poster-templates.js','./app.js','./html-to-image.js',
  './Fraunces-CafeKir.woff2','./DM-Sans-CafeKir.woff2','./Caveat-CafeKir.woff2',
  './fonts-Oswald-Latin.woff2','./fonts-Instrument-Serif.woff2','./fonts-Instrument-Serif-Italic.woff2',
  './fonts-BebasNeue-Latin.woff2',
  './manifest.webmanifest','./icon-192.png','./icon-512.png','./apple-touch-icon.png','./logo.svg',
  './backgrounds-01-hair-called.webp',
  './thumbs-01-hair-called.webp',
  './backgrounds-02-price-list.webp',
  './thumbs-02-price-list.webp',
  './backgrounds-03-barber-ritual.webp',
  './thumbs-03-barber-ritual.webp',
  './backgrounds-04-color-menu.webp',
  './thumbs-04-color-menu.webp',
  './backgrounds-05-walk-ins.webp',
  './thumbs-05-walk-ins.webp',
  './backgrounds-06-book-your-chair.webp',
  './thumbs-06-book-your-chair.webp',
  './backgrounds-07-flash-offer.webp',
  './thumbs-07-flash-offer.webp',
  './backgrounds-08-gift-card.webp',
  './thumbs-08-gift-card.webp',
  './art-gift-card-shapes.svg',
  './art-book-your-chair-qr.png',
  './artwork-manifest.json',
  './artwork-01-hair-called.webp',
  './artwork-02-price-list.webp',
  './artwork-03-barber-ritual.webp',
  './artwork-04-color-menu.webp',
  './artwork-05-walk-ins.webp',
  './artwork-06-book-your-chair.webp',
  './artwork-07-flash-offer.webp',
  './artwork-08-gift-card.webp',
  './artwork-09-bring-a-friend.webp',
  './artwork-10-chair-rental.webp',
  './artwork-11-wedding-season.webp',
  './artwork-12-openings-today.webp',
  './backgrounds-09-bring-a-friend.webp',
  './thumbs-09-bring-a-friend.webp',
  './backgrounds-10-chair-rental.webp',
  './thumbs-10-chair-rental.webp',
  './backgrounds-11-wedding-season.webp',
  './thumbs-11-wedding-season.webp',
  './backgrounds-12-openings-today.webp',
  './thumbs-12-openings-today.webp',

];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key =>
      (key.startsWith('the-mane-edit-pwa-') || key.startsWith('mane-edit-studio-') || key.startsWith('cafe-kir-pwa-')) && key !== CACHE_NAME
    ).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
      return response;
    }).catch(async () => (await caches.match(request)) || (await caches.match(new URL('./index.html', self.registration.scope).href))));
    return;
  }
  event.respondWith(caches.match(request, {ignoreSearch:true}).then(cached => {
    if (cached) return cached;
    return fetch(request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
      return response;
    });
  }));
});
