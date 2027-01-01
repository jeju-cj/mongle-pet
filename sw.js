// 몽글펫 offline cache: app files are cached on first visit so the game opens without internet.
const V = 'monglepet-1.0.11';
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/world.js', 'js/model.js', 'js/fur.js', 'js/ailook.js', 'js/room.js', 'js/lib.js', 'js/data.js', 'js/save.js', 'js/sim.js', 'js/sprites.js', 'js/sns.js', 'js/design.js', 'js/updates.js', 'js/scene.js',
  'js/vendor/three.module.min.js', 'js/vendor/RoomEnvironment.js',
  'mini/index.html', 'mini/mini.css', 'mini/mini.js', 'mini/util.js', 'mini/pix.js', 'mini/music.js', 'mini/input.js', 'mini/games/bread.js', 'mini/games/race.js', 'mini/games/sky.js', 'mini/games/treat.js', 'mini/run.html', 'mini/run.js', 'mini/run.css', 'js/actstage.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.pathname.endsWith('/version.json')) return; // always straight from the web
  if (u.origin !== location.origin) { // fonts: cache after first load; weather: always network
    if (u.hostname.includes('fonts.')) e.respondWith(caches.open(V).then(c => c.match(e.request).then(r => r || fetch(e.request).then(n => { c.put(e.request, n.clone()); return n; }))));
    return;
  }
  // network first so updates arrive, cache when offline
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(n => { const cp = n.clone(); caches.open(V).then(c => c.put(e.request, cp)); return n; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
