const prefix = 'dusk-janitor:' + self.registration.scope + ':';
const release = prefix + '22';
const files = [
  'index.html', 'vendor/three.min.js', 'stage.js?v=22', 'vendor/peerjs.min.js', 'coop.js?v=21', 'fonts/galmuri.css', 'fonts/OFL.md', 'style.css?v=22', 'language.js?v=22', 'music.js?v=15', 'game.js?v=22', 'dungeon.js?v=22', 'art.js?v=22',
  'scene.js?v=22', 'manifest.webmanifest', 'icons/broom-180.png', 'icons/broom-192.png', 'icons/broom-512.png'
];
const urls = files.map(path => new URL(path, self.registration.scope).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(release).then(cache => cache.addAll(urls.map(url => new Request(url, {cache:'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== release).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const address = new URL(req.url);
  const home = new URL('./', self.registration.scope);
  const entry = req.mode === 'navigate' && address.origin === home.origin &&
    [home.pathname, home.pathname + 'index.html'].includes(address.pathname);
  const url = entry ? urls[0] : req.url;
  if (urls.includes(url)) {
    event.respondWith(caches.open(release).then(async cache => {
      const stored = await cache.match(url);
      if (stored) return stored;
      const response = await fetch(url, {cache:'reload'});
      if (response.ok) await cache.put(url, response.clone());
      return response;
    }));
  }
});

self.addEventListener('message', event => {
  if (event.data?.type !== 'flight-check' || !event.ports[0]) return;
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(release);
      const entries = await Promise.all(urls.map(url => cache.match(url)));
      const missing = urls.filter((url, i) => !entries[i]);
      if (missing.length) await cache.addAll(missing.map(url => new Request(url, {cache:'reload'})));
      event.ports[0].postMessage({ready:true});
    } catch {
      event.ports[0].postMessage({ready:false});
    }
  })());
});
