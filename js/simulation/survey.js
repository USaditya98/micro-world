import { WATER_LEVEL } from '../config.js';
import { biomeOf } from '../data/biomes.js';
import { FISH } from '../data/fish.js';
import { GRASS, SPECIES } from '../data/species.js';
import { patchAt } from './insects.js';
import { TREES } from '../data/trees.js';
import { inside, isWet, lakesOf } from '../world/grid.js';
import { lakeAt } from './fish.js';
import { deepOf, earthOf } from './ground.js';
import { wornAt } from './trails.js';
import { daylight } from './grass.js';
import { isHome } from './levels.js';
import { conditionsFor, isAlive, moistureAt, sunlightAt } from './trees.js';
import { lakeConditions } from './water.js';

// Reads the state of the whole forest for Blueprint Mode. Nothing here changes
// the world. Every map has one value per cell from 0 to 1, or NaN where it does
// not apply, such as grass on open water.

const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const PREDATORS = Object.values(SPECIES).filter((s) => s.diet.prey.length).map((s) => s.id);
// Predator tracks fade to half in a day.
const FADE = 0.5 ** (1 / 24);
const KILL = 4;
const WATER_REACH = 14;
const NEARBY = 5;
// How far from the forest's average the temperature colours reach.
export const WARMTH_RANGE = 3;
export const HEALTHY = 0.6;
export const CRITICAL = 0.38;

// Sums what lies around each cell, counting nearer cells more.
function spread(size, source, radius) {
  const weights = Array.from({ length: radius * 2 + 1 }, (_, i) => Math.exp(-(((i - radius) / (radius * 0.6)) ** 2)));
  const pass = (from, dx, dy) => {
    const out = new Float32Array(from.length);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const value = from[y * size + x];
        if (!value) continue;
        for (let k = -radius; k <= radius; k++) {
          const i = x + dx * k, j = y + dy * k;
          if (i >= 0 && j >= 0 && i < size && j < size) out[j * size + i] += value * weights[k + radius];
        }
      }
    }
    return out;
  };
  return pass(pass(source, 1, 0), 0, 1);
}

// Marks every cell within a square around each marked one.
function widen(size, source, radius) {
  const pass = (from, dx, dy) => {
    const out = new Uint8Array(from.length);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!from[y * size + x]) continue;
        for (let k = -radius; k <= radius; k++) {
          const i = x + dx * k, j = y + dy * k;
          if (i >= 0 && j >= 0 && i < size && j < size) out[j * size + i] = 1;
        }
      }
    }
    return out;
  };
  return pass(pass(source, 1, 0), 0, 1);
}

// Remembers where predators have been. It starts from the kills that the world
// has recorded, then follows every hour that passes.
export function createTracks() {
  let world = null, tick = -1, heat = null;

  function start(next) {
    world = next;
    tick = world.clock.tick;
    heat = new Float32Array(world.cells.length);
    const now = world.clock.day * 24 + world.clock.hour;
    for (const e of world.events) {
      if (e.type === 'death' && PREDATORS.includes(e.cause)) heat[e.y * world.size + e.x] += KILL * FADE ** (now - e.day * 24 - e.hour);
    }
    addPresent();
  }

  function addPresent() {
    for (const o of world.organisms) {
      if (!o.alive || !PREDATORS.includes(o.speciesId) || o.state === 'rest') continue;
      const weight = o.state === 'hunt' || o.state === 'stalk' || o.state === 'eat' ? 2 : 1;
      for (const { x, y } of o.trail) heat[y * world.size + x] += weight / o.trail.length;
    }
  }

  // Call after every hour of simulation.
  function follow(next) {
    if (next !== world) return start(next);
    if (next.clock.tick === tick) return undefined;
    tick = next.clock.tick;
    for (let i = 0; i < heat.length; i++) heat[i] *= FADE;
    return addPresent();
  }
  return { follow, heatOf(next) { if (next !== world) start(next); return heat; } };
}

// One look at the forest. Each map is worked out when first asked for.
export function surveyWorld(world, tracks) {
  const { size, cells } = world;
  const n = cells.length;
  const known = new Map();
  const once = (key, make) => {
    if (!known.has(key)) known.set(key, make());
    return known.get(key);
  };
  const land = Uint8Array.from(cells, (_, i) => (inside(world, i % size, Math.floor(i / size)) ? 1 : 0));
  const wet = Uint8Array.from(cells, (cell, i) => (land[i] && isWet(world, cell) ? 1 : 0));
  const map = (read) => Float32Array.from(cells, (cell, i) => (land[i] ? read(cell, i) : NaN));
  const spots = (list) => {
    const out = new Float32Array(n);
    for (const { x, y } of list) out[y * size + x] += 1;
    return out;
  };
  // Averages a value over the dry land around each cell.
  const around = (read, radius) => {
    const total = spread(size, Float32Array.from(cells, (cell, i) => (land[i] && !wet[i] ? read(cell) : 0)), radius);
    const count = spread(size, Float32Array.from(cells, (_, i) => (land[i] && !wet[i] ? 1 : 0)), radius);
    return total.map((v, i) => (count[i] ? v / count[i] : 0));
  };

  const distanceToWater = () => once('distance', () => {
    const steps = new Float32Array(n).fill(Infinity);
    const queue = [];
    wet.forEach((is, i) => { if (is) { steps[i] = 0; queue.push(i); } });
    for (let k = 0; k < queue.length; k++) {
      const i = queue[k], x = i % size, y = Math.floor(i / size);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = i + dx + dy * size;
        if (x + dx < 0 || x + dx >= size || y + dy < 0 || y + dy >= size || !land[j] || steps[j] !== Infinity) continue;
        steps[j] = steps[i] + 1;
        queue.push(j);
      }
    }
    return steps;
  });

  // Trees per cell nearby.
  const canopy = () => once('canopy', () => around((cell) => (isAlive(cell.tree) ? 0.2 + 0.8 * cell.tree.growth : 0), 3));
  const lakeState = () => once('lakes', () => {
    const { lakes } = lakesOf(world);
    const fish = lakes.map(() => 0);
    for (const f of world.fish) if (f.alive) { const lake = lakeAt(world, f.x, f.y); if (lake) fish[lake.id] += 1; }
    return lakes.map((lake) => lakeConditions(world, lake, fish[lake.id]));
  });
  // Running water belongs to no lake. It is as warm as the lakes, clean and full of air.
  const RIVER = { temperature: world.water.temperature, oxygen: 100, clean: 100 };
  const lakeHere = (i) => lakeState()[lakesOf(world).lakeOf[i]] ?? RIVER;

  // The simulation has one air temperature. Places differ from it by their
  // height, shade, bare ground and distance to water.
  const degrees = () => once('degrees', () => {
    const { weather, water, clock } = world;
    const sun = daylight(clock.hour);
    const steps = distanceToWater(), shade = canopy();
    return map((cell, i) => {
      if (wet[i]) return lakeHere(i).temperature;
      const bare = cell.type === 'soil' ? 1 - cell.grass : 1;
      const dry = weather.temperature - (cell.elevation - WATER_LEVEL) * 1.3 + sun * (bare * 1.8 - Math.min(1, shade[i] * 3) * 2.4);
      const cooling = Math.exp(-steps[i] / 2.2) * 0.45;
      return dry + (water.temperature - dry) * cooling;
    });
  });

  // Every kind of plant, animal, fish and fungus that lives close by.
  // One kind after the other, so that whoever is in no hurry can stop in between.
  function* countKinds() {
    const kinds = [
      ...biomeOf(world).animals.map((id) => () => spots(world.organisms.filter((o) => o.alive && o.speciesId === id))),
      ...biomeOf(world).fish.map((id) => () => spots(world.fish.filter((o) => o.alive && o.speciesId === id))),
      ...biomeOf(world).trees.map((kind) => () => cells.map((cell) => isAlive(cell.tree) && cell.tree.kind === kind)),
      () => cells.map((cell) => cell.grass >= GRASS.edibleAt),
      () => cells.map((cell, i) => wet[i] && cell.algae >= 0.2),
      () => cells.map((cell) => cell.fungi > 0.3),
    ];
    const count = new Uint8Array(n);
    for (const kind of kinds) {
      widen(size, kind(), NEARBY).forEach((is, i) => { count[i] += is; });
      yield;
    }
    known.set('kinds', count);
  }
  const kindsNearby = () => {
    if (!known.has('kinds')) for (const steps = countKinds(); !steps.next().done;);
    return known.get('kinds');
  };
  // The average health, in small steps. It yields nothing until the last, which is the answer.
  function* lookAtHealth() {
    yield* countKinds();
    for (const id of ['food', 'water', 'diversity', 'health']) {
      layer(id);
      yield;
    }
    yield mean(layer('health'));
  }
  const possibleKinds = biomeOf(world).animals.filter((id) => isHome(world, id)).length + biomeOf(world).fish.length + biomeOf(world).trees.length + 3;

  // Scaled to the busiest spot, so that a few owls show as clearly as many rabbits.
  // The square root keeps one dense school of fish from hiding all the rest.
  const crowd = (key, source, radius, least) => once(key, () => {
    const total = spread(size, source, radius);
    const peak = total.reduce((most, v, i) => (land[i] ? Math.max(most, v) : most), least);
    return map((_, i) => Math.sqrt(total[i] / peak));
  });

  const layers = {
    grass: () => map((cell, i) => (wet[i] ? NaN : clamp(cell.grass))),
    flowers: () => map((cell, i) => (wet[i] ? NaN : clamp((cell.flowers ?? 0) * 1.3))),
    pollination: () => {
      const visits = Float32Array.from(cells, (_, i) => world.insects?.visits[patchAt(world, i % size, Math.floor(i / size))] ?? 0), eased = spread(size, visits, 2);
      const whole = spread(size, new Float32Array(cells.length).fill(1), 2);
      return map((_, i) => (wet[i] ? NaN : clamp((eased[i] / whole[i]) * 1.2)));
    },
    trees: () => map((_, i) => (wet[i] ? NaN : clamp(canopy()[i] / 0.35))),
    // The health of the living trees nearby. Open land has none to show.
    forest: () => {
      const total = spread(size, Float32Array.from(cells, (cell, i) => (land[i] && isAlive(cell.tree) ? cell.tree.health / 100 : 0)), 2);
      const count = spread(size, Float32Array.from(cells, (cell, i) => (land[i] && cell.tree?.growth > 0 ? 1 : 0)), 2);
      return map((_, i) => (wet[i] || count[i] < 0.08 ? NaN : clamp(total[i] / count[i])));
    },
    // How well a young tree of the kind that suits the place best would do.
    growth: () => map((cell, i) => (cell.type !== 'soil' ? NaN
      : Math.max(...biomeOf(world).trees.map((kind) => conditionsFor(world, i % size, Math.floor(i / size), kind, cell.tree ? 1 : 0).score)))),
    moisture: () => map((cell, i) => (wet[i] ? NaN : moistureAt(world, i % size, Math.floor(i / size)))),
    sunlight: () => map((_, i) => (wet[i] ? NaN : sunlightAt(world, i % size, Math.floor(i / size)))),
    water: () => {
      const steps = distanceToWater();
      return map((cell, i) => (wet[i] ? 1 : clamp(1 - steps[i] / WATER_REACH) * 0.6 + clamp(cell.moisture * world.weather.water) * 0.25));
    },
    animals: (species) => crowd(`animals-${species}`, spots([...world.organisms, ...world.fish].filter((o) => o.alive
      && (species === 'all' || o.speciesId === species || (species === 'fish' && o.speciesId in FISH)))), 3, 1),
    food: () => {
      const edible = around((cell) => clamp(cell.grass / (GRASS.edibleAt * 2)), 3);
      const grazers = spread(size, spots(world.organisms.filter((o) => o.alive && SPECIES[o.speciesId].diet.grass)), 3);
      return map((cell, i) => (wet[i] ? clamp(cell.algae) : clamp(edible[i] * 1.15 - grazers[i] * 0.03)));
    },
    predators: () => crowd('predators', tracks.heatOf(world), 2, 2),
    soil: () => map((cell, i) => (wet[i] || cell.type === 'water' ? NaN : clamp(cell.nutrients))),
    trails: () => map((_, i) => (wet[i] ? NaN : wornAt(world, i))),
    groundwater: () => map((_, i) => (wet[i] ? NaN : deepOf(world, i))),
    // Half is the depth that nature gave each square.
    erosion: () => map((cell, i) => (wet[i] || cell.type === 'water' ? NaN : clamp(earthOf(world, i) / 2))),
    temperature: () => {
      const middle = averageDegrees();
      return map((_, i) => clamp(0.5 + (degrees()[i] - middle) / (WARMTH_RANGE * 2)));
    },
    diversity: () => map((_, i) => clamp(kindsNearby()[i] / (possibleKinds * 0.7))),
    health: () => {
      const soil = around((cell) => clamp(cell.nutrients), 2);
      const food = layer('food'), water = layer('water'), diversity = layer('diversity');
      return map((_, i) => {
        if (wet[i]) {
          const { oxygen, clean } = lakeHere(i);
          return clamp((oxygen / 100) * 0.55 + (clean / 100) * 0.25 + diversity[i] * 0.2);
        }
        const parts = [food[i], soil[i], clamp(water[i] * 1.5), diversity[i]];
        // One bad shortage drags an area down more than an average would show.
        return clamp((parts.reduce((a, b) => a + b) / 4) * 0.7 + Math.min(...parts) * 0.3 + 0.08);
      });
    },
  };

  function layer(id, species = 'all') {
    return once(`layer-${id}-${species}`, () => layers[id](species));
  }
  const mean = (values) => {
    let sum = 0, count = 0;
    for (const v of values) if (!Number.isNaN(v)) { sum += v; count += 1; }
    return count ? sum / count : 0;
  };
  const averageDegrees = () => once('average', () => mean(degrees()));

  // Everything about the area around one cell.
  function inspect(x, y, reach = 2) {
    const here = [];
    for (let j = y - reach; j <= y + reach; j++) {
      for (let i = x - reach; i <= x + reach; i++) if (i >= 0 && j >= 0 && i < size && j < size && land[j * size + i]) here.push(j * size + i);
    }
    const average = (values) => mean(here.map((i) => values[i]));
    const within = (o) => o.alive && Math.abs(o.x - x) <= NEARBY && Math.abs(o.y - y) <= NEARBY;
    const counts = {};
    for (const o of [...world.organisms, ...world.fish].filter(within)) counts[o.speciesId] = (counts[o.speciesId] ?? 0) + 1;
    const dry = here.filter((i) => !wet[i]);
    return {
      cells: here.map((i) => ({ x: i % size, y: Math.floor(i / size) })),
      wetShare: here.length ? 1 - dry.length / here.length : 0,
      trees: here.filter((i) => isAlive(cells[i].tree) && cells[i].tree.growth > 0).length,
      toWater: Math.min(...here.map((i) => distanceToWater()[i])),
      degrees: average(degrees()),
      kinds: kindsNearby()[y * size + x],
      possibleKinds,
      counts,
      values: Object.fromEntries(['grass', 'water', 'food', 'predators', 'soil', 'diversity', 'health', 'forest', 'growth', 'moisture', 'sunlight', 'flowers', 'pollination', 'groundwater', 'erosion', 'trails'].map((id) => [id, dry.length || !['grass', 'soil', 'forest', 'growth', 'moisture', 'sunlight', 'flowers', 'pollination'].includes(id) ? average(layer(id)) : NaN])),
    };
  }

  return { layer, inspect, mean, averageDegrees, land, lookAtHealth };
}

export const healthName = (value) => (value >= HEALTHY ? 'Healthy' : value >= CRITICAL ? 'Stressed' : 'Critical');
