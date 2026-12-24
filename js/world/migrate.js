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
    populate(world, rng, mainland(world));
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
};

export function migrate(world) {
  while (STEPS[world?.version]) STEPS[world.version](world);
  return world;
}
