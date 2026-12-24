import { SAVE_VERSION } from '../config.js';
import { SPECIES } from '../data/species.js';
import { isWalkable } from './grid.js';

const TYPES = new Set(['soil', 'sand', 'rock', 'water']);
const finite = (...values) => values.every(Number.isFinite);

// A damaged save must be rejected, not half-loaded.
export function isValidWorld(w) {
  try {
    return w.version === SAVE_VERSION
      && Number.isInteger(w.size) && w.size > 0
      && w.cells.length === w.size ** 2
      && w.heights.length === (w.size + 1) ** 2
      && w.heights.every(Number.isFinite)
      && w.cells.every((c) => TYPES.has(c.type) && finite(c.elevation, c.moisture, c.fertility, c.grass, c.grassMax))
      && finite(w.rngState, w.speed, w.clock.tick, w.clock.day, w.clock.hour)
      && Array.isArray(w.events)
      && w.organisms.every((o) => o.speciesId in SPECIES && Array.isArray(o.path) && o.trail.length > 0
        && finite(o.x, o.y, o.age, o.health, o.energy, o.hunger, o.wait) && isWalkable(w, o.x, o.y));
  } catch {
    return false;
  }
}
