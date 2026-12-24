# MICRO WORLD

A low-poly 3D ecosystem sandbox that runs in the browser.

**Status:** living ecosystem. Rabbits graze, drink, breed and age while foxes hunt them, through changing weather and seasons.

## Play

Requires Node.js 20 or later.

```
npm start
```

Then open http://localhost:5173. There is no build step, and `npm install` is not needed to play.

- **Drag** to rotate, **right-drag** or two fingers to move, **scroll** or pinch to zoom
- **Click** an animal to see how it is doing, or click **Rabbits** or **Foxes** to step through them
- **Edit world** opens God Mode: place animals and plants, paint the ground, raise or lower land, remove things, and hold the weather. Right-drag rotates while editing, **Ctrl+Z** and **Ctrl+Y** undo and redo, and **Esc** finishes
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
| `js/ui` | Population graphs and the animal card |
| `js/rendering` | Three.js scene, built entirely from code-made models |
| `js/storage` | IndexedDB saves, alternating between two slots |
| `vendor/three` | Bundled Three.js, so the game works offline |

## Balance

The numbers live in `js/data/species.js` and `js/data/climate.js`. A year is 60 days, 15 per season. Small changes can wipe out a species weeks later, so test over at least 180 simulated days (three years) and many seeds, including seeds you did not tune on. `tests/survival.test.js` is a quick guard, not a full check.

If every survivor of a species is the same sex, a mate may wander in from the edge of the map. A species that dies out completely stays gone.

Saves are versioned. When the saved data changes shape, raise `SAVE_VERSION` and add a step to `js/world/migrate.js`.

Anything that edits the world should go through `js/world/editor.js`, which keeps undo, pathfinding and animals consistent.

When you add a file the game loads, also add it to `FILES` in `service-worker.js`.

## Not built yet

Other species, decomposition, moving and cloning animals, editing an animal's stats, and export/import of worlds.
