import { createRng } from '../core/rng.js';
import { BOARD, LEVELS, START_PIECE } from '../data/levels.js';
import { SPECIES } from '../data/species.js';
import { mainland, pieceAt, terrainChanged } from '../world/grid.js';
import { stockFish } from './fish.js';
import { countPopulation, createAnimal, placesFor } from './organism.js';
import { seasonOf } from './weather.js';

// world.levels is null in free play. progress counts hours, or births.
export const createLevels = () => ({ number: 1, owned: [START_PIECE], progress: 0, ready: false });

export const goalOf = (world) => LEVELS[world.levels.number - 1].goal;
export const isLastLevel = (world) => world.levels.number === LEVELS.length;
export const levelOf = (speciesId) => LEVELS.findIndex((level) => level.unlocks === speciesId) + 1;
export const isUnlocked = (world, speciesId) => !world.levels || levelOf(speciesId) <= world.levels.number;
export const goalTarget = (goal) => (goal.births ? goal.count : goal.days * 24);

export function updateLevels(world, born) {
  const { levels } = world;
  if (!levels || levels.ready) return;
  const goal = goalOf(world);
  if (goal.births) {
    // Strays arrive as adults, so they do not count as births.
    levels.progress += born.filter((o) => o.speciesId === goal.births && o.age === 0).length;
  } else {
    const counts = countPopulation(world);
    const kept = Object.entries(goal.keep).every(([id, least]) => counts[id] >= least);
    if (!kept) levels.progress = 0;
    else if (!goal.season || seasonOf(world.clock.day, world).id === goal.season) levels.progress += 1;
  }
  levels.progress = Math.min(levels.progress, goalTarget(goal));
  levels.ready = levels.progress === goalTarget(goal);
}

// Adding animals by hand is allowed, but the ecosystem must then hold by itself.
export function restartGoal(world, speciesId) {
  const { levels } = world;
  if (levels && !levels.ready && goalOf(world).keep?.[speciesId]) levels.progress = 0;
}

// Pieces next to the player's land that could be added now.
export function availablePieces(world) {
  const { levels } = world;
  if (!levels?.ready || isLastLevel(world)) return [];
  const found = new Set();
  for (const piece of levels.owned) {
    const col = piece % BOARD, row = Math.floor(piece / BOARD);
    for (const [c, r] of [[col - 1, row], [col + 1, row], [col, row - 1], [col, row + 1]]) {
      const next = r * BOARD + c;
      if (c >= 0 && r >= 0 && c < BOARD && r < BOARD && !levels.owned.includes(next)) found.add(next);
    }
  }
  return [...found].sort((a, b) => a - b);
}

// Joins a piece to the land, and moves the next species in there.
export function addLand(world, piece) {
  if (!availablePieces(world).includes(piece)) return false;
  const { levels } = world;
  levels.owned.push(piece);
  levels.number += 1;
  levels.progress = 0;
  levels.ready = false;
  terrainChanged(world);
  settle(world, piece);
  return true;
}

// Brings in the species that this level unlocks, and fish for any new water.
export function settle(world, piece) {
  const { unlocks, arrivals } = LEVELS[world.levels.number - 1];
  const rng = createRng(world.rngState);
  if (unlocks) moveIn(world, rng, piece, unlocks, arrivals);
  stockFish(world, rng, (p) => pieceAt(p.x, p.y) === piece);
  world.rngState = rng.state;
}

function moveIn(world, rng, piece, unlocks, arrivals) {
  const land = mainland(world);
  const fresh = land.filter((p) => pieceAt(p.x, p.y) === piece);
  const places = placesFor(world, SPECIES[unlocks], fresh.length ? fresh : land);
  const { maturity, lifespan } = SPECIES[unlocks];
  for (let i = 0; i < arrivals; i++) {
    const age = maturity + rng.int(0, Math.floor(lifespan * 0.2));
    world.organisms.push(createAnimal(world, rng, unlocks, places[rng.int(0, places.length - 1)], { sex: i % 2 ? 'male' : 'female', age }));
  }
}
