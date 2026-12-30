import { WATER_LEVEL } from '../config.js';
import { biomeOf, felt } from '../data/biomes.js';
import { EROSION } from '../data/ground.js';
import { RAIN } from '../data/rain.js';
import { WATER } from '../data/water.js';
import { SPECIES } from '../data/species.js';
import { canBeAt, lakesOf, nearestWalkable, terrainChanged } from '../world/grid.js';
import { daylight } from './grass.js';
import { growingWarmth, isSnowing, lightOf, windOf } from './weather.js';

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

// level is the true height above or below normal. shore is the rounded height
// that decides which cells are under water.
export const createWater = () => ({ level: 0, shore: 0, temperature: 12, ice: 0, frozen: false });

export function updateWater(world, report = () => {}) {
  const { water, weather } = world;
  const wet = isSnowing(weather) ? 0 : weather.rain * RAIN.filling;
  const gained = weather.type === 'drought' ? -WATER.drought : wet;
  const drying = WATER.evaporation * clamp(weather.temperature / 15, 0, 2) * biomeOf(world).climate.drying;
  report('rain', wet);
  // Springs fill low lakes again, for as long as there is water in the ground.
  const springs = WATER.springs * (water.level < 0 ? clamp(water.base ?? 1, 0.4, 1.2) : 1);
  water.level = clamp(water.level + gained - drying - water.level * springs, WATER.lowest, WATER.highest);
  water.temperature += (Math.max(WATER.coldest, weather.temperature) - water.temperature) * WATER.warming;

  // Ice thickens on cold water in frosty air, and thaws in mild air.
  const frost = 1 - weather.temperature;
  if (frost > 0 && water.temperature < WATER.freezesBelow) water.ice = Math.min(1, water.ice + frost * WATER.freezing);
  else if (frost < 0) water.ice = Math.max(0, water.ice + frost * WATER.melting);
  const frozen = water.frozen ? water.ice > WATER.breaks : water.ice >= WATER.bears;

  const shore = Math.round(water.level / WATER.step) * WATER.step;
  if (Math.abs(shore - water.shore) > WATER.step * 0.75 || frozen !== water.frozen) {
    water.shore = shore;
    water.frozen = frozen;
    terrainChanged(world);
    // Rising water moves animals off the lake bed, and thawing off the ice.
    for (const animal of world.organisms) {
      if (canBeAt(world, SPECIES[animal.speciesId], animal.x, animal.y)) continue;
      const place = nearestWalkable(world, animal);
      if (place) Object.assign(animal, place, { path: [] });
    }
  }
  growWaterweed(world);
}

function growWaterweed(world) {
  const { cells, clock, weather, water } = world;
  const energy = WATER.algaeGrowth * 3 * daylight(clock.hour) * lightOf(weather) * growingWarmth(felt(world, water.temperature)) * (1 - water.ice * WATER.dimmed);
  if (!energy) return;
  for (const lake of lakesOf(world).lakes) {
    for (const i of lake.cells) {
      const cell = cells[i];
      cell.algae = Math.min(1, cell.algae + energy * (cell.algae + 0.05) * (1.05 - cell.algae));
    }
  }
}

// What one lake is like to live in. oxygen and clean run from 0 to 100.
export function lakeConditions(world, lake, fishCount) {
  const { water, weather, cells } = world;
  const depth = lake.cells.reduce((sum, i) => sum + WATER_LEVEL + water.level - cells[i].elevation, 0) / lake.cells.length;
  const shallow = clamp(1 - depth / 0.25, 0, 1);
  // Shallow water follows the air more closely.
  const temperature = water.temperature + (Math.max(WATER.coldest, weather.temperature) - water.temperature) * shallow * 0.35;
  const dead = lake.cells.reduce((sum, i) => sum + cells[i].litter, 0) / lake.cells.length;
  // Low, still water also turns stale.
  const murk = clamp(dead / WATER.murkyAt + Math.max(0, -water.level - 0.06) * 2 + (water.mud ?? 0) * EROSION.murky, 0, 1);
  const crowding = Math.max(0, fishCount / lake.cells.length - WATER.roomy);
  // Warm water holds less oxygen. Wind, rain and running water stir more in.
  const stirred = windOf(weather) * 10 * (1 - water.ice) + (lake.flows ? 10 : -water.ice * WATER.sealed);
  const oxygen = 96 - Math.max(0, felt(world, temperature) - 12) * 1.5 - murk * 50 - crowding * 70 - shallow * 6 + stirred;
  return { temperature, clean: Math.round((1 - murk) * 100), oxygen: clamp(oxygen, 0, 100) };
}
