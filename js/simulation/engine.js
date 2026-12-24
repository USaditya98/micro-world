import { HISTORY_EVERY, MAX_EVENTS, MAX_HISTORY, REMAINS_HOURS } from '../config.js';
import { createRng } from '../core/rng.js';
import { SPECIES } from '../data/species.js';
import { updateBehaviour } from './animals.js';
import { growGrass } from './grass.js';
import { updateLevels } from './levels.js';
import { updateNeeds } from './needs.js';
import { countPopulation } from './organism.js';
import { updateWeather } from './weather.js';
import { updatePregnancy, welcomeStrays } from './reproduction.js';

// Advances the world by one simulated hour. The order is fixed, and all
// randomness comes from the world's own stream, so runs can be reproduced.
export function tick(world) {
  const rng = createRng(world.rngState);
  const living = world.organisms.filter((o) => o.alive);
  const ctx = {
    world,
    rng,
    living,
    predators: living.filter((o) => SPECIES[o.speciesId].diet.prey.length),
    population: countPopulation(world),
    born: [],
    record: (type, animal, extra) => record(world, type, animal, extra),
  };

  updateWeather(world, rng);
  growGrass(world);
  // Cells crossed during this tick, which the renderer animates between.
  for (const animal of world.organisms) animal.trail = [{ x: animal.x, y: animal.y }];

  for (const animal of living) {
    if (!animal.alive) continue;
    updateNeeds(ctx, animal);
    if (!animal.alive) {
      ctx.population[animal.speciesId] -= 1;
      continue;
    }
    updateBehaviour(ctx, animal);
    updatePregnancy(ctx, animal);
  }
  welcomeStrays(ctx);

  for (const animal of world.organisms) if (!animal.alive) animal.deadFor += 1;
  world.organisms = world.organisms.filter((o) => o.deadFor <= REMAINS_HOURS);
  world.organisms.push(...ctx.born);

  world.clock.tick += 1;
  world.clock.hour += 1;
  if (world.clock.hour === 24) {
    world.clock.hour = 0;
    world.clock.day += 1;
  }
  updateLevels(world, ctx.born);
  if (world.clock.tick % HISTORY_EVERY === 0) recordPopulation(world);
  world.rngState = rng.state;
}

export function recordPopulation(world) {
  world.history.push({ tick: world.clock.tick, ...countPopulation(world) });
  if (world.history.length > MAX_HISTORY) world.history.shift();
}

function record(world, type, animal, extra) {
  const { day, hour } = world.clock;
  world.events.push({ type, organismId: animal.id, speciesId: animal.speciesId, day, hour, x: animal.x, y: animal.y, ...extra });
  if (world.events.length > MAX_EVENTS) world.events.shift();
}
