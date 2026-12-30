import { SEASON_RANGE } from '../simulation/calendar.js';
import { SAVE_VERSION } from '../config.js';
import { isValidGround } from '../simulation/ground.js';
import { isValidTrails } from '../simulation/trails.js';
import { isValidGenes } from '../simulation/traits.js';
import { isValidVillage } from '../simulation/village.js';
import { BIOMES } from '../data/biomes.js';
import { SPECIES_COST, TROUBLES } from '../data/care.js';
import { WEATHER } from '../data/climate.js';
import { BOARD, CORNERS, EXPANSIONS, FULL_SIZE, LEVELS, OLD_LEVELS, PIECE, START_PIECE, START_SIZE, STEP } from '../data/levels.js';
import { NESTS } from '../data/nests.js';
import { FISH } from '../data/fish.js';
import { GROUPS, PATCH } from '../data/insects.js';
import { SPECIES } from '../data/species.js';
import { TREES } from '../data/trees.js';
import { VILLAGE_ZONES } from '../data/village.js';
import { ZONES } from '../data/zones.js';
import { canBeAt, cellAt } from './grid.js';

const TYPES = new Set(['soil', 'sand', 'rock', 'water']);
const finite = (...values) => values.every(Number.isFinite);

const isValidAnimal = (world, o) => Object.hasOwn(SPECIES, o.speciesId)
  && typeof o.id === 'string'
  && (o.sex === 'male' || o.sex === 'female')
  && typeof o.alive === 'boolean'
  && Array.isArray(o.path) && o.trail.length > 0
  && finite(o.x, o.y, o.age, o.lifespan, o.health, o.energy, o.hunger, o.thirst, o.wait, o.pregnant, o.breedingRest, o.deadFor, o.remains)
  && (o.mother === null || typeof o.mother === 'string') && (o.nest === null || typeof o.nest === 'string')
  && isValidGenes(o.genes) && finite(o.generation ?? 1, o.daunted ?? 0) && (o.father === undefined || (isValidGenes(o.father.genes) && finite(o.father.generation)))
  && canBeAt(world, SPECIES[o.speciesId], o.x, o.y);

const isValidTree = (tree) => tree === null || (Object.hasOwn(TREES, tree.kind)
  && finite(tree.turn, tree.build, tree.age, tree.lifespan, tree.growth, tree.grew, tree.health, tree.disease, tree.dead, tree.wood, tree.nuts ?? 1, tree.broken ?? 0));

const isValidFish = (world, o) => Object.hasOwn(FISH, o.speciesId)
  && typeof o.id === 'string' && typeof o.alive === 'boolean' && o.trail.length > 0
  && finite(o.x, o.y, o.age, o.lifespan, o.health, o.hunger, o.breedingRest, o.deadFor)
  && cellAt(world, o.x, o.y) !== null;

const isValidPieces = ({ size, levels }) => size === PIECE * BOARD && levels.number <= OLD_LEVELS
  && levels.owned.length === levels.number && levels.owned[0] === START_PIECE
  && new Set(levels.owned).size === levels.number
  && levels.owned.every((p) => Number.isInteger(p) && p >= 0 && p < BOARD ** 2);

// The land must be where its expansions put it.
function isValidLand({ size, levels: { number, x, y, grown } }) {
  if (size !== FULL_SIZE || grown.length !== number - 1 || grown.length > EXPANSIONS || !grown.every((id) => Object.hasOwn(CORNERS, id))) return false;
  const corner = [0, 1].map((axis) => (FULL_SIZE - START_SIZE) / 2 - STEP * grown.filter((id) => CORNERS[id][axis] < 0).length);
  const now = START_SIZE + STEP * grown.length;
  return x === corner[0] && y === corner[1] && Math.min(x, y) >= 0 && Math.max(x, y) + now <= size;
}

const isValidLevels = (world) => world.levels === null || ((world.levels.owned ? isValidPieces : isValidLand)(world) && isValidProgress(world.levels));
const isValidProgress = (levels) => (Number.isInteger(levels.number) && levels.number >= 1 && levels.number <= LEVELS.length
  && Number.isInteger(levels.progress) && levels.progress >= 0 && typeof levels.ready === 'boolean' && (levels.care === undefined || isValidCare(levels.care)));
const isValidCare = ({ points, homes, done, strain = {}, hearts = 1, next = 0, calm = 0, trouble = null, lost = [], research = null }) => lost.every((id) => Object.hasOwn(SPECIES_COST, id)) && (research === null || (lost.includes(research.id) && finite(research.day))) && finite(next, calm, ...Object.values(strain)) && hearts > 0 && (trouble === null || (Object.hasOwn(TROUBLES, trouble.type) && finite(trouble.day, trouble.done, trouble.need))) && Number.isInteger(points) && points >= 0 && homes.every((id) => Object.hasOwn(SPECIES, id)) && Object.values(done).every((n) => Number.isInteger(n) && n >= 0);

const isValidInsects = ({ insects, size }) => insects === undefined
  || [...Object.keys(GROUPS), 'visits'].every((id) => insects[id].length === Math.ceil(size / PATCH) ** 2 && finite(...insects[id]));

// A damaged save must be rejected, not half-loaded.
export function isValidWorld(w) {
  try {
    return w.version === SAVE_VERSION
      && (w.biome === undefined || Object.hasOwn(BIOMES, w.biome))
      && Number.isInteger(w.size) && w.size > 0
      && w.cells.length === w.size ** 2
      && w.heights.length === (w.size + 1) ** 2
      && w.heights.every(Number.isFinite)
      && w.cells.every((c) => TYPES.has(c.type) && finite(c.elevation, c.moisture, c.fertility, c.nutrients, c.litter, c.fungi, c.algae, c.puddle, c.soak, c.grass, c.grassMax) && (c.river === undefined || finite(c.river)) && isValidTree(c.tree))
      && (w.clock.year === undefined || (finite(w.clock.year.from, w.clock.year.at) && w.clock.year.days >= SEASON_RANGE.least && w.clock.year.days <= SEASON_RANGE.most))
      && finite(w.rngState, w.speed, w.nextId, w.clock.tick, w.clock.day, w.clock.hour)
      && Object.hasOwn(WEATHER, w.weather.type) && typeof w.weather.forced === 'boolean'
      && finite(w.weather.hoursLeft, w.weather.temperature, w.weather.water, w.weather.snow, w.weather.strength, w.weather.rain, w.weather.wet, w.weather.cloud ?? 0, w.weather.vapour ?? 0, w.weather.fog ?? 0, w.weather.mist ?? 0, w.weather.dew ?? 0)
      && (!w.weather.next || (Object.hasOwn(WEATHER, w.weather.next.type) && finite(w.weather.next.strength)))
      && finite(w.water.level, w.water.shore, w.water.temperature, w.water.ice, w.water.flow ?? 1, w.water.mud ?? 0, w.water.base ?? 1, w.shaped ?? 0) && typeof w.water.frozen === 'boolean'
      && finite(w.forest.warmth, w.forest.light, w.forest.storm)
      && w.stream.every((p) => finite(...p)) && w.river.every((p) => p.length === 4 && finite(...p))
      && w.nests.every((n) => typeof n.id === 'string' && Object.hasOwn(NESTS, n.speciesId) && finite(n.x, n.y, n.built, n.empty) && cellAt(w, n.x, n.y) !== null)
      && (w.fire === undefined || (finite(w.fire.burnt, w.fire.limit) && w.fire.cells.every(([i, hours]) => Number.isInteger(i) && i >= 0 && i < w.cells.length && finite(hours))))
      && w.cells.every((cell) => finite(cell.ash ?? 0, cell.flowers ?? 0) && (cell.zone === undefined || Object.hasOwn(ZONES, cell.zone) || Object.hasOwn(VILLAGE_ZONES, cell.zone))) && isValidVillage(w) && isValidGround(w) && isValidTrails(w) && isValidInsects(w) && finite(w.fireRest ?? 0) && (w.noise === undefined || finite(w.noise.x, w.noise.y, w.noise.tick))
      && (w.evolution === undefined || w.evolution.every(({ day, kinds }) => finite(day) && Object.values(kinds).every((k) => finite(k.count, k.generation, k.size, k.shade, ...Object.values(k.traits)))))
      && Array.isArray(w.events) && Array.isArray(w.history)
      && isValidLevels(w)
      && w.organisms.every((o) => isValidAnimal(w, o))
      && w.fish.every((o) => isValidFish(w, o));
  } catch {
    return false;
  }
}
