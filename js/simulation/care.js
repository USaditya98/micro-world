import { WATER_LEVEL } from '../config.js';
import { createRng } from '../core/rng.js';
import { CARE, landCost, SPECIES_COST, WORKS } from '../data/care.js';
import { LEVELS } from '../data/levels.js';
import { SPECIES } from '../data/species.js';
import { brushCells, createEditor } from '../world/editor.js';
import { canBeAt, cellAt, inside, mainland } from '../world/grid.js';
import { stockFish } from './fish.js';
import { addWork, isUnlocked, levelOf } from './levels.js';
import { countPopulation, createAnimal, placesFor } from './organism.js';

const RELEASE_REACH = 5; // How far from the chosen place a group may spread out.
const POND_RADIUS = 2;
const POND_HIGHEST = 2.4; // Ponds are dug on low ground only.
const POND_STEPS = 24;

export const costOf = (id) => WORKS[id]?.cost ?? SPECIES_COST[id];
export const canPay = (world, cost) => world.levels.care.points >= cost;
export const nextLandCost = (world) => landCost(world.levels.grown.length);
// Everything the player can choose now: works, and the animals unlocked so far.
export const choices = (world) => [...Object.keys(WORKS), ...Object.keys(SPECIES_COST).filter((id) => isUnlocked(world, id))];
export const groupSize = (id) => LEVELS[levelOf(id) - 1].arrivals;

// A tree that will do well on this ground.
function kindFor({ moisture, elevation, fertility }, rng) {
  if (moisture > 0.72) return rng.int(0, 1) ? 'willow' : 'alder';
  if (elevation > 2.6 || fertility < 0.4) return rng.int(0, 1) ? 'pine' : 'larch';
  return ['oak', 'birch', 'maple'][rng.int(0, 2)];
}

function release(world, rng, id, x, y) {
  const species = SPECIES[id];
  const room = species.maxPopulation - countPopulation(world)[id];
  if (room <= 0) return `This land is full: ${species.maxPopulation} ${species.plural.toLowerCase()} is the most it can hold.`;
  if (!inside(world, x, y)) return 'Choose a place on your land.';
  const near = mainland(world).filter((p) => Math.hypot(p.x - x, p.y - y) <= RELEASE_REACH && canBeAt(world, species, p.x, p.y));
  if (!near.length) return 'There is no open land here for them to stand on.';
  const places = placesFor(world, species, near);
  const count = Math.min(room, groupSize(id));
  for (let i = 0; i < count; i++) {
    const age = species.maturity + rng.int(0, Math.floor(species.lifespan * 0.2));
    world.organisms.push(createAnimal(world, rng, id, places[rng.int(0, places.length - 1)], { sex: i % 2 ? 'male' : 'female', age }));
  }
  const { homes } = world.levels.care;
  if (!homes.includes(id)) homes.push(id);
  return null;
}

function dig(world, editor, x, y) {
  const around = brushCells(world, x, y, POND_RADIUS + 1);
  const r = POND_RADIUS + 1;
  if (![[-r, 0], [r, 0], [0, -r], [0, r]].every(([dx, dy]) => inside(world, x + dx, y + dy))) return 'Dig a little further from the edge of your land.';
  const cells = around.map((p) => cellAt(world, p.x, p.y));
  if (cells.some((cell) => cell.type === 'water')) return 'There is water here already.';
  if (cells.some((cell) => cell.type === 'rock' || cell.elevation > POND_HIGHEST)) return 'This ground is too high or rocky. Choose lower land.';
  for (let i = 0; i < POND_STEPS && cellAt(world, x, y).elevation > WATER_LEVEL - 0.35; i++) editor.sculpt(x, y, POND_RADIUS, -1);
  return null;
}

// Spends points on one thing at one place. Returns null, or why nothing happened.
export function careFor(world, id, x, y) {
  const cost = costOf(id);
  if (!choices(world).includes(id)) return 'This is not unlocked yet.';
  if (!canPay(world, cost)) return `This costs ${cost} points. You have ${world.levels.care.points}.`;
  const cell = cellAt(world, x, y);
  if (!cell) return 'Choose a place on your land.';
  const rng = createRng(world.rngState);
  let problem = null;
  if (id in WORKS) {
    const editor = createEditor(world);
    editor.begin();
    if (id === 'tree') problem = editor.plantTree(kindFor(cell, rng), x, y);
    else if (id === 'grass') problem = cell.type === 'soil' ? editor.paint('grass', brushCells(world, x, y, 1).filter((p) => cellAt(world, p.x, p.y).type === 'soil')) : 'Grass needs soil to grow on.';
    else {
      problem = dig(world, editor, x, y);
      if (!problem) {
        const fish = createRng(world.rngState);
        stockFish(world, fish, (p) => Math.hypot(p.x - x, p.y - y) <= POND_RADIUS + 1);
        world.rngState = fish.state;
      }
    }
    editor.commit();
  } else {
    problem = release(world, rng, id, x, y);
    if (!problem) world.rngState = rng.state;
  }
  if (problem) return problem;
  world.levels.care.points -= cost;
  if (id in WORKS) addWork(world, id);
  return null;
}

// Points earned each day: some for caring at all, and more for each kind that does well.
export function dailyPoints(world) {
  const counts = countPopulation(world);
  return CARE.DAILY + CARE.THRIVING * world.levels.care.homes.filter((id) => counts[id] >= Math.min(CARE.ENOUGH, groupSize(id))).length;
}
