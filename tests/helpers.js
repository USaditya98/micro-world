import { SMALL_WORLD } from '../js/config.js';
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

// Turns a world into a save from before version 8, when trees never changed.
export function asOldSave(world, version) {
  world.version = version;
  delete world.forest;
  delete world.puddled;
  delete world.nests;
  for (const animal of world.organisms ?? []) { delete animal.nest; delete animal.mother; }
  for (const key of ['strength', 'rain', 'wet']) if (world.weather) delete world.weather[key];
  for (const cell of world.cells) { delete cell.puddle; delete cell.soak; }
  // Every tree in those saves was large enough to block the way.
  for (const cell of world.cells) if (cell.tree) cell.tree = cell.tree.growth < 0.25 ? null : { kind: cell.tree.kind, scale: 1, turn: 1 };
  for (const sample of world.history ?? []) delete sample.trees;
  return world;
}

// Fish, waterweed, streams and the lives of trees are made afresh when an old
// save is opened.
export function withoutWater(world) {
  const { fish, stream, river, forest, nextId, rngState, ...rest } = structuredClone(world);
  for (const cell of rest.cells) {
    delete cell.algae;
    // Old saves had no saplings, so those are not compared.
    cell.tree = cell.tree && !(cell.tree.growth < 0.25) ? cell.tree.kind : null;
  }
  // Animals that came with later versions.
  const LATER = ['squirrel', 'duck', 'goat', 'wolf'];
  rest.organisms = rest.organisms.filter((o) => !LATER.includes(o.speciesId));
  for (const sample of rest.history) { for (const id of LATER) delete sample[id]; delete sample.fish; delete sample.trees; }
  return rest;
}

// Smaller land, for tests that need many years or a full country rather than room.
export const smallWorld = (seed) => generateWorld(seed, undefined, SMALL_WORLD);
