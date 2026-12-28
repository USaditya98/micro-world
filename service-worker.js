// Network first, so updates always arrive; the cache takes over when offline.
const PREFIX = 'micro-world-';
const CACHE = `${PREFIX}v43`;
const FILES = [
  './', 'index.html', 'manifest.json', 'css/style.css',
  'assets/icon-192.png', 'assets/icon-512.png',
  'vendor/three/three.module.js', 'vendor/three/three.core.js', 'vendor/three/OrbitControls.js',
  'js/app.js', 'js/config.js', 'js/core/rng.js', 'js/core/calm.js', 'js/audio/forest.js', 'js/audio/mixer.js', 'js/audio/music.js', 'js/audio/sound.js', 'js/data/climate.js', 'js/data/dashboard.js', 'js/data/fish.js', 'js/data/trees.js', 'js/data/water.js', 'js/data/layers.js', 'js/data/land.js', 'js/data/levels.js', 'js/data/nests.js', 'js/data/rain.js', 'js/data/biomes.js', 'js/data/natives.js', 'js/data/pictures.js', 'js/data/care.js', 'js/data/fire.js', 'js/data/scavengers.js', 'js/data/traits.js', 'js/data/instincts.js', 'js/data/facts.js', 'js/data/profile.js', 'js/data/voices.js', 'js/rendering/pedestal.js', 'js/rendering/animal-pictures.js', 'js/data/walker.js', 'js/data/tutorial.js', 'js/data/dioramas.js', 'js/ui/tutorial.js', 'js/simulation/walker.js', 'js/ui/walk.js', 'js/rendering/beyond.js', 'js/data/time.js', 'js/simulation/calendar.js', 'js/ui/time-settings.js', 'js/rendering/portrait.js', 'js/rendering/diorama.js', 'js/ui/explorer.js', 'js/simulation/fire.js', 'js/simulation/scavenge.js', 'js/simulation/traits.js', 'js/rendering/flames.js', 'js/rendering/crows.js', 'js/simulation/care.js', 'js/simulation/management.js', 'js/ui/care-panel.js', 'js/ui/hints.js', 'js/ui/hud.js', 'js/ui/photo.js', 'js/ui/quest-card.js', 'js/simulation/quests.js', 'js/rendering/native-models.js', 'js/rendering/native-bodies.js', 'js/rendering/native-colours.js', 'js/data/soil.js', 'js/data/species.js',
  'js/rendering/ambience.js', 'js/rendering/fish.js', 'js/rendering/pond.js', 'js/rendering/river.js', 'js/rendering/trees.js', 'js/rendering/tree-shapes.js', 'js/rendering/water.js', 'js/rendering/water-light.js', 'js/rendering/wet.js', 'js/rendering/lightning.js', 'js/rendering/sky.js', 'js/rendering/clouds.js', 'js/rendering/air.js', 'js/rendering/contact.js', 'js/data/atmosphere.js', 'js/simulation/atmosphere.js', 'js/rendering/particles.js', 'js/rendering/songbirds.js', 'js/rendering/tracks.js', 'js/rendering/person.js', 'js/rendering/nests.js', 'js/rendering/heatmap.js', 'js/rendering/herd.js', 'js/rendering/models.js', 'js/rendering/home-models.js', 'js/rendering/plants.js', 'js/rendering/precipitation.js', 'js/rendering/wind.js', 'js/rendering/edges.js', 'js/rendering/renderer.js', 'js/rendering/terrain.js',
  'js/simulation/animals.js', 'js/simulation/fish.js', 'js/simulation/trees.js', 'js/simulation/water.js', 'js/simulation/engine.js', 'js/simulation/grass.js',
  'js/simulation/hunting.js', 'js/simulation/log.js', 'js/simulation/report.js', 'js/simulation/nests.js', 'js/simulation/runoff.js', 'js/simulation/movement.js', 'js/simulation/needs.js',
  'js/simulation/organism.js', 'js/simulation/soil.js', 'js/simulation/survey.js', 'js/simulation/reproduction.js', 'js/simulation/weather.js', 'js/simulation/levels.js',
  'js/storage/database.js',
  'js/ui/animal-card.js', 'js/ui/blueprint.js', 'js/ui/dashboard.js', 'js/ui/god-mode.js', 'js/ui/icons.js', 'js/ui/level-panel.js', 'js/ui/save-menu.js', 'js/ui/soil-card.js', 'js/ui/start-menu.js', 'js/ui/splash.js', 'js/ui/biome-map.js', 'js/ui/touch.js', 'js/ui/population-panel.js',
  'js/world/backdrop.js', 'js/world/editor.js', 'js/world/generator.js', 'js/world/grid.js', 'js/world/ground.js', 'js/world/migrate.js', 'js/world/mountains.js', 'js/world/streams.js', 'js/world/validate.js',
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
