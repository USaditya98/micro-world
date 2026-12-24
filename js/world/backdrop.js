import { SMALL_WORLD } from '../config.js';
import { tick } from '../simulation/engine.js';
import { forceWeather } from '../simulation/weather.js';
import { generateWorld } from './generator.js';
import { cellAt, terrainChanged } from './grid.js';

// A forest chosen for its lake, seen behind the start screen. It is never saved
// and has nothing to do with the player's own world.
const SEED = 393;
const MORNING = 8;

// Seeds whose land shows each biome well as a miniature.
const SEEDS = { ghats: 2, savanna: 1, amazon: 4, himalaya: 1, temperate: 2, australia: 3, tundra: 2, desert: 3 };

// A small piece of a biome, for choosing one.
export function createMiniature(biome) {
  const world = generateWorld(SEEDS[biome], 'Preview', SMALL_WORLD, biome);
  forceWeather(world, 'sunny');
  return world;
}

export function createBackdrop() {
  const world = generateWorld(SEED, 'Start screen', SMALL_WORLD);
  forceWeather(world, 'sunny');
  // Opens up the view from the camera to the lake.
  for (let y = 24; y < world.size; y++) {
    const half = 3 + (y - 24) * 0.45;
    for (let x = Math.ceil(20 - half); x <= 20 + half; x++) cellAt(world, x, y).tree = null;
  }
  terrainChanged(world);
  return world;
}

// Animals live as usual, but it always stays the same spring morning.
export function advanceBackdrop(world) {
  tick(world);
  Object.assign(world.clock, { hour: MORNING, day: 1 });
}
