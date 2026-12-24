import { createRng } from '../core/rng.js';
import { SPECIES } from '../data/species.js';
import { RAIN } from '../data/rain.js';
import { recordPopulation } from '../simulation/engine.js';
import { populate } from '../simulation/organism.js';
import { stockFish } from '../simulation/fish.js';
import { createWater } from '../simulation/water.js';
import { bodyOf } from '../simulation/soil.js';
import { createWeather } from '../simulation/weather.js';
import { createForest, grownTree } from '../simulation/trees.js';
import { canBeAt, mainland, nearestWalkable, terrainChanged } from './grid.js';
import { naturalGrass } from './ground.js';

// Upgrades older saves one version at a time. Each step changes the world in place.
const STEPS = {
  // Version 1 had a single rabbit and no thirst, ageing, breeding or foxes. The
  // forest and clock are kept, and a starting population moves in.
  1: (world) => {
    const rng = createRng(world.rngState);
    const [old] = world.organisms;
    world.organisms = [];
    world.events = [];
    world.history = [];
    populate(world, rng, mainland(world), ['rabbit', 'fox']);
    if (old?.alive) {
      const { x, y, health, energy, hunger } = old;
      Object.assign(world.organisms[0], { x, y, health, energy, hunger, trail: [{ x, y }] });
    }
    recordPopulation(world);
    world.rngState = rng.state;
    world.version = 2;
  },
  // Version 2 had no weather or seasons.
  2: (world) => {
    world.weather = createWeather();
    world.version = 3;
  },
  // Version 3 had only rabbits and foxes. Deer and owls move in.
  3: (world) => {
    const rng = createRng(world.rngState);
    populate(world, rng, mainland(world), ['deer', 'owl']);
    for (const sample of world.history) {
      sample.deer ??= 0;
      sample.owl ??= 0;
    }
    world.rngState = rng.state;
    world.version = 4;
  },
  // Version 4 had no levels. Those worlds stay in free play.
  4: (world) => {
    world.levels = null;
    world.version = 5;
  },
  // Version 5 had no nutrient cycle. Soil starts at its natural fertility.
  5: (world) => {
    for (const cell of world.cells) Object.assign(cell, { nutrients: cell.fertility, litter: 0, fungi: 0 });
    for (const animal of world.organisms) animal.remains = animal.alive ? 0 : bodyOf(animal);
    world.version = 6;
  },
  // Version 6 had still, empty water. The land keeps its shape, so no stream is
  // added, but fish and waterweed move in.
  6: (world) => {
    const rng = createRng(world.rngState);
    for (const cell of world.cells) cell.algae = cell.type === 'water' ? 0.35 + rng.next() * 0.5 : 0;
    Object.assign(world, { water: createWater(), stream: [], fish: [] });
    terrainChanged(world);
    for (const animal of world.organisms) {
      if (!canBeAt(world, SPECIES[animal.speciesId], animal.x, animal.y)) Object.assign(animal, nearestWalkable(world, animal), { path: [] });
    }
    stockFish(world, rng);
    for (const sample of world.history) sample.fish ??= 0;
    world.rngState = rng.state;
    world.version = 7;
  },
  // Version 7 had trees that never changed. Each keeps its place and turns into a
  // full-grown tree of some age.
  7: (world) => {
    const rng = createRng(world.rngState);
    world.forest = createForest();
    for (const cell of world.cells) {
      if (!cell.tree) continue;
      const { kind, turn, scale } = cell.tree;
      cell.tree = { ...grownTree(rng, kind), turn, growth: Math.min(1, 0.55 + (scale - 0.75) * 0.8) };
      cell.grassMax = Math.max(cell.grassMax, naturalGrass(cell));
    }
    world.rngState = rng.state;
    world.version = 8;
  },
  // Version 8 had only one strength of rain, and it left no puddles.
  8: (world) => {
    const { weather } = world;
    const strength = { rain: RAIN.usual, storm: RAIN.storm }[weather.type] ?? 0;
    Object.assign(weather, { strength, rain: strength, wet: strength });
    for (const cell of world.cells) Object.assign(cell, { puddle: 0, soak: 0 });
    world.puddled = false;
    world.version = 9;
  },
  // Animals before version 10 had no homes, and raised their young without care.
  9: (world) => {
    world.nests = [];
    for (const animal of world.organisms) Object.assign(animal, { nest: null, mother: null });
    world.version = 10;
  },
  // Lakes never froze before version 11.
  10: (world) => {
    Object.assign(world.water, { ice: 0, frozen: false });
    world.version = 11;
  },
  // Rivers came with version 12. Older land keeps its shape.
  11: (world) => {
    world.river = [];
    // None of the animals that came with it live there yet. God Mode can add them.
    for (const sample of world.history) for (const id of ['squirrel', 'duck', 'goat', 'wolf']) sample[id] ??= 0;
    world.version = 12;
  },
};

export function migrate(world) {
  while (STEPS[world?.version]) STEPS[world.version](world);
  return world;
}
