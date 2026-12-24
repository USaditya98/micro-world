import { SAVE_VERSION } from '../config.js';
import { WEATHER } from '../data/climate.js';
import { BOARD, LEVELS, PIECE, START_PIECE } from '../data/levels.js';
import { SPECIES } from '../data/species.js';
import { canBeAt } from './grid.js';

const TYPES = new Set(['soil', 'sand', 'rock', 'water']);
const finite = (...values) => values.every(Number.isFinite);

const isValidAnimal = (world, o) => Object.hasOwn(SPECIES, o.speciesId)
  && typeof o.id === 'string'
  && (o.sex === 'male' || o.sex === 'female')
  && typeof o.alive === 'boolean'
  && Array.isArray(o.path) && o.trail.length > 0
  && finite(o.x, o.y, o.age, o.lifespan, o.health, o.energy, o.hunger, o.thirst, o.wait, o.pregnant, o.breedingRest, o.deadFor)
  && canBeAt(world, SPECIES[o.speciesId], o.x, o.y);

const isValidLevels = ({ size, levels }) => levels === null || (size === PIECE * BOARD
  && levels.number >= 1 && levels.number <= LEVELS.length
  && levels.owned.length === levels.number && levels.owned[0] === START_PIECE
  && new Set(levels.owned).size === levels.number
  && levels.owned.every((p) => Number.isInteger(p) && p >= 0 && p < BOARD ** 2)
  && Number.isInteger(levels.progress) && levels.progress >= 0 && typeof levels.ready === 'boolean');

// A damaged save must be rejected, not half-loaded.
export function isValidWorld(w) {
  try {
    return w.version === SAVE_VERSION
      && Number.isInteger(w.size) && w.size > 0
      && w.cells.length === w.size ** 2
      && w.heights.length === (w.size + 1) ** 2
      && w.heights.every(Number.isFinite)
      && w.cells.every((c) => TYPES.has(c.type) && finite(c.elevation, c.moisture, c.fertility, c.grass, c.grassMax))
      && finite(w.rngState, w.speed, w.nextId, w.clock.tick, w.clock.day, w.clock.hour)
      && Object.hasOwn(WEATHER, w.weather.type) && typeof w.weather.forced === 'boolean'
      && finite(w.weather.hoursLeft, w.weather.temperature, w.weather.water, w.weather.snow)
      && Array.isArray(w.events) && Array.isArray(w.history)
      && isValidLevels(w)
      && w.organisms.every((o) => isValidAnimal(w, o));
  } catch {
    return false;
  }
}
