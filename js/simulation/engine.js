import { MAX_EVENTS } from '../config.js';
import { createRng } from '../core/rng.js';
import { updateBehaviour, updateNeeds } from './animals.js';
import { growGrass } from './grass.js';

// Advances the world by one simulated hour. The order is fixed, and all
// randomness comes from the world's own stream, so runs can be reproduced.
export function tick(world) {
  const rng = createRng(world.rngState);

  growGrass(world);
  for (const animal of world.organisms) {
    if (!animal.alive) continue;
    const before = animal.state;
    updateNeeds(animal);
    if (animal.alive) updateBehaviour(world, animal, rng);
    if (animal.state !== before && (animal.state === 'eat' || animal.state === 'dead')) {
      record(world, animal.state, animal);
    }
  }

  world.clock.tick += 1;
  world.clock.hour += 1;
  if (world.clock.hour === 24) {
    world.clock.hour = 0;
    world.clock.day += 1;
  }
  world.rngState = rng.state;
}

function record(world, type, animal) {
  const { day, hour } = world.clock;
  world.events.push({ type, organismId: animal.id, day, hour, x: animal.x, y: animal.y });
  if (world.events.length > MAX_EVENTS) world.events.splice(0, world.events.length - MAX_EVENTS);
}
