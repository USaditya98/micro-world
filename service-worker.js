// Network first, so updates always arrive; the cache takes over when offline.
const PREFIX = 'micro-world-';
const CACHE = `${PREFIX}v11`;
const FILES = [
  './', 'index.html', 'manifest.json', 'css/style.css',
  'assets/icon-192.png', 'assets/icon-512.png',
  'vendor/three/three.module.js', 'vendor/three/three.core.js', 'vendor/three/OrbitControls.js',
  'js/app.js', 'js/config.js', 'js/core/rng.js', 'js/audio/mixer.js', 'js/audio/music.js', 'js/audio/sound.js', 'js/data/climate.js', 'js/data/levels.js', 'js/data/species.js',
  'js/rendering/herd.js', 'js/rendering/models.js', 'js/rendering/plants.js', 'js/rendering/precipitation.js', 'js/rendering/wind.js', 'js/rendering/edges.js', 'js/rendering/renderer.js', 'js/rendering/terrain.js',
  'js/simulation/animals.js', 'js/simulation/engine.js', 'js/simulation/grass.js',
  'js/simulation/hunting.js', 'js/simulation/movement.js', 'js/simulation/needs.js',
  'js/simulation/organism.js', 'js/simulation/reproduction.js', 'js/simulation/weather.js', 'js/simulation/levels.js',
  'js/storage/database.js',
  'js/ui/animal-card.js', 'js/ui/god-mode.js', 'js/ui/icons.js', 'js/ui/level-panel.js', 'js/ui/population-panel.js',
  'js/world/editor.js', 'js/world/generator.js', 'js/world/grid.js', 'js/world/ground.js', 'js/world/migrate.js', 'js/world/validate.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response.ok) event.waitUntil(cache.put(request, response.clone()));
      return response;
    } catch (error) {
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
      throw error;
    }
  })());
});
