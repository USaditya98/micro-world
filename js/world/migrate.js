import { createRng } from '../core/rng.js';
import { recordPopulation } from '../simulation/engine.js';
import { populate } from '../simulation/organism.js';
import { createWeather } from '../simulation/weather.js';
import { mainland } from './grid.js';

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
};

export function migrate(world) {
  while (STEPS[world?.version]) STEPS[world.version](world);
  return world;
}
