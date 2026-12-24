import { tick } from '../js/simulation/engine.js';
import { generateWorld } from '../js/world/generator.js';

export const run = (world, ticks) => { for (let i = 0; i < ticks; i++) tick(world); return world; };
export const alive = (world, speciesId) => world.organisms.filter((o) => o.alive && o.speciesId === speciesId);

// A world holding only the first few animals of each species.
export function worldWith(seed, counts) {
  const world = generateWorld(seed);
  world.organisms = Object.entries(counts).flatMap(([id, n]) => alive(world, id).slice(0, n));
  return world;
}

// Runs until check passes, and reports whether it ever did.
export function runUntil(world, limit, check) {
  for (let i = 0; i < limit; i++) {
    tick(world);
    if (check(world)) return true;
  }
  return false;
}
