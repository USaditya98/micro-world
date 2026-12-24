# MICRO WORLD

A low-poly 3D ecosystem sandbox that runs in the browser.

**Status:** living ecosystem. Rabbits and deer graze, foxes hunt by day and night, and owls hunt after dark, through changing weather and seasons.

## Play

Requires Node.js 20 or later.

```
npm start
```

Then open http://localhost:5173. There is no build step, and `npm install` is not needed to play.

- **Levels** start on a 20 by 20 map with only rabbits. Reach the goal, then click a glowing square to add land on that side and unlock the next animal. **Free play** opens the whole forest at once; choose either with the plus button
- **Drag** to rotate, **right-drag** or two fingers to move, **scroll** or pinch to zoom
- **Click** an animal to see how it is doing, or click a count in the top bar for its graph
- **Edit world** opens God Mode: place animals and plants, paint the ground, raise or lower land, remove things, and hold the weather. Right-drag rotates while editing, **Ctrl+Z** and **Ctrl+Y** undo and redo, and **Esc** finishes
- **Space** plays and pauses. The note button mutes the music, and the speaker button mutes the weather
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
| `js/audio` | Weather sounds and music, all made in code |
| `js/rendering` | Three.js scene, built entirely from code-made models |
| `js/storage` | IndexedDB saves, alternating between two slots |
| `vendor/three` | Bundled Three.js, so the game works offline |

## Balance

The numbers live in `js/data/species.js`, `js/data/climate.js` and `js/data/levels.js`. A year is 60 days, 15 per season. Small changes can wipe out a species weeks later, so test over at least 180 simulated days (three years) and many seeds, including seeds you did not tune on. `tests/survival.test.js` is a quick guard, not a full check.

If every survivor of a species is the same sex, a mate may wander in from the edge of the map. A species that dies out completely stays gone.

Saves are versioned. When the saved data changes shape, raise `SAVE_VERSION` and add a step to `js/world/migrate.js`.

Anything that edits the world should go through `js/world/editor.js`, which keeps undo, pathfinding and animals consistent.

When you add a file the game loads, also add it to `FILES` in `service-worker.js`.

## Not built yet

Decomposition, moving and cloning animals, editing an animal's stats, and export/import of worlds.
