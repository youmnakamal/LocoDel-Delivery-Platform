/* LocoDel app worker. It only makes the site installable as an app; it does not store or intercept
   anything, so every page and photo loads straight from the website, as fast as in the browser.
   (An earlier version copied every file into its own storage; this one clears that storage.) */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
