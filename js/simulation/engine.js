import { HISTORY_EVERY, MAX_EVENTS, MAX_HISTORY } from '../config.js';
import { createRng } from '../core/rng.js';
import { SPECIES } from '../data/species.js';
import { isLand } from '../world/grid.js';
import { updateAtmosphere } from './atmosphere.js';
import { updateBehaviour } from './animals.js';
import { dailyPoints } from './care.js';
import { updateFire } from './fire.js';
import { growGrass } from './grass.js';
import { updateLevels } from './levels.js';
import { manage } from './management.js';
import { seeks } from './hunting.js';
import { updateNeeds } from './needs.js';
import { isDependent, updateNests } from './nests.js';
import { updateFish } from './fish.js';
import { updateInsects } from './insects.js';
import { census, countPopulation } from './organism.js';
import { updateRunoff } from './runoff.js';
import { updateGround } from './ground.js';
import { updateCrows } from './scavenge.js';
import { decomposeBodies, updateSoil } from './soil.js';
import { updateTrails } from './trails.js';
import { recordEvolution } from './traits.js';
import { isAlive, updateTrees } from './trees.js';
import { updateWater } from './water.js';
import { tendZones } from './zones.js';
import { updateVillage } from './village.js';
import { updateWeather } from './weather.js';
import { updatePregnancy, welcomeStrays } from './reproduction.js';

// Advances the world by one simulated hour. The order is fixed, and all
// randomness comes from the world's own stream, so runs can be reproduced.
// report is told about births, deaths, meals and growth, and changes nothing.
export function tick(world, report) {
  const steps = hourOf(world, report);
  while (!steps.next().done);
}

// The same hour, which can stop at every yield and go on later. Nothing else may change the world
// in between. It yields true once only the clock is left.
export function* hourOf(world, report = () => {}) {
  const rng = createRng(world.rngState);
  const living = world.organisms.filter((o) => o.alive);
  // The living by species, in the same order.
  const kin = {};
  for (const o of living) (kin[o.speciesId] ??= []).push(o);
  const predators = living.filter((o) => SPECIES[o.speciesId].diet.prey.length);
  const ctx = {
    world,
    rng,
    living,
    kin,
    byId: new Map(living.map((o) => [o.id, o])),
    young: new Map(),
    predators,
    // All that a species hunts, filled in when the first of them is hungry.
    quarry: {},
    // Those that hunt each species, or its young.
    hunters: Object.fromEntries(Object.keys(kin).map((id) => [id, predators.filter((o) => seeks(o.speciesId, id))])),
    population: countPopulation(world),
    born: [],
    // Warnings called out this hour, and the prey each pack is after.
    alarms: [],
    hunts: new Map(),
    report,
    record(type, animal, extra) {
      record(world, type, animal, extra);
      report(`${type}:${animal.speciesId}`);
      if (extra?.cause) report(`cause:${extra.cause}`);
    },
  };

  for (const o of living) {
    if (!o.mother) continue;
    if (!isDependent(o)) { o.mother = null; continue; }
    if (!ctx.young.has(o.mother)) ctx.young.set(o.mother, []);
    ctx.young.get(o.mother).push(o);
  }

  updateWeather(world, rng);
  yield;
  updateWater(world, report);
  yield;
  updateAtmosphere(world);
  yield;
  updateRunoff(world);
  yield;
  yield* updateGround(world);
  yield;
  growGrass(world, report);
  yield;
  updateInsects(world);
  yield;
  updateFire(ctx);
  // Cells crossed during this tick, which the renderer animates between.
  for (const animal of world.organisms) animal.trail = [{ x: animal.x, y: animal.y }];

  yield;
  let count = 0;
  for (const animal of living) {
    if (!animal.alive) continue;
    if (++count % 4 === 0) yield;
    updateNeeds(ctx, animal);
    if (!animal.alive) {
      ctx.population[animal.speciesId] -= 1;
      continue;
    }
    updateBehaviour(ctx, animal);
    updatePregnancy(ctx, animal);
  }
  welcomeStrays(ctx);
  updateNests(world);
  if (world.village) yield* updateVillage(ctx);
  updateTrails(world);
  yield;
  updateFish(world, rng, report);
  yield;

  updateCrows(world, report);
  decomposeBodies(world);
  yield;
  updateSoil(world);
  yield;
  tendZones(world, rng, report);
  updateTrees(world, rng, report);
  world.organisms.push(...ctx.born);
  yield true;

  world.clock.tick += 1;
  world.clock.hour += 1;
  if (world.clock.hour === 24) {
    world.clock.hour = 0;
    world.clock.day += 1;
  }
  manage(ctx);
  updateLevels(world, ctx.born, dailyPoints);
  recordEvolution(world);
  if (world.clock.tick % HISTORY_EVERY === 0) recordPopulation(world);
  world.rngState = rng.state;
}

export function recordPopulation(world) {
  world.history.push({ tick: world.clock.tick, ...census(world), trees: world.cells.filter((cell, i) => isAlive(cell.tree) && isLand(world, i)).length });
  if (world.history.length > MAX_HISTORY) world.history.shift();
}

function record(world, type, animal, extra) {
  const { day, hour } = world.clock;
  world.events.push({ type, organismId: animal.id, speciesId: animal.speciesId, day, hour, x: animal.x, y: animal.y, ...extra });
  if (world.events.length > MAX_EVENTS) world.events.shift();
}
