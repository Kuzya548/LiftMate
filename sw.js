// Increment on each release, including changes to imported modules.
const prefix = 'liftmate:' + self.registration.scope + ':';
const version = prefix + '5';
const assets = [
  'index.html', 'manifest.webmanifest', 'icons/calculator-192.png', 'icons/calculator-512.png',
  'app.js', 'calculations.js', 'calculators.css', 'style.css', 'src/plate-ui.css', 'src/plate-ui.mjs', 'src/load.mjs',
  'src/plate-solver.mjs', 'src/plates.wasm',
  'src/transfer.mjs', 'src/examples.mjs', 'assets/loaded.svg', 'assets/mark.svg',
  'assets/max.svg', 'assets/plates.svg', 'assets/set.svg', 'assets/strength.svg'
].map(path => new URL(path, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(version);
    await cache.addAll(assets.map(url => new Request(url, {cache:'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== version)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = request.url === self.registration.scope ? assets[0] : request.url;
  if (request.method !== 'GET' || !assets.includes(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(version);
    return await cache.match(url) || fetch(request);
  })());
});
