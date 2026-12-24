# MICRO WORLD

A low-poly 3D ecosystem sandbox that runs in the browser.

**Status:** first playable slice. One forest, one rabbit and living grass.

## Play

Requires Node.js 20 or later.

```
npm start
```

Then open http://localhost:5173. There is no build step, and `npm install` is not needed to play.

- **Drag** to rotate, **right-drag** or two fingers to move, **scroll** or pinch to zoom
- **Space** plays and pauses
- The world saves on pause, every 30 seconds while running, and when the page is hidden. It always reopens paused, and no time passes while it is closed.

## Test

```
npm test
```

## How it fits together

| Folder | Purpose |
|---|---|
| `js/world` | Seeded world generation, grid, pathfinding, save validation |
| `js/simulation` | One tick = one simulated hour. No graphics code. |
| `js/data` | Species values for balancing |
| `js/rendering` | Three.js scene, built entirely from code-made models |
| `js/storage` | IndexedDB saves, alternating between two slots |
| `vendor/three` | Bundled Three.js, so the game works offline |

When you add a file the game loads, also add it to `FILES` in `service-worker.js`.

## Not built yet

Thirst, ageing, reproduction, other species, weather, God Mode editing, and export/import of worlds.
