import { SPECIES } from '../data/species.js';
import { distance, findPath, isWalkable, walkableNeighbours } from '../world/grid.js';
import { clamp } from './needs.js';
import { traitOf } from './traits.js';

function step(animal, to) {
  animal.x = to.x;
  animal.y = to.y;
  animal.trail.push({ x: to.x, y: to.y });
  animal.energy = clamp(animal.energy - SPECIES[animal.speciesId].energyPerStep * (traitOf(animal).effort ?? 1));
}

// An exhausted animal can still move, but only slowly.
const pace = (animal, speed) => (animal.energy > 0 ? speed : 1);

export function walk(world, animal, speed) {
  for (let i = pace(animal, speed); i > 0 && animal.path.length; i--) {
    const next = animal.path[0];
    if (!isWalkable(world, next.x, next.y, SPECIES[animal.speciesId].climbs)) {
      animal.path = [];
      return;
    }
    animal.path.shift();
    step(animal, next);
  }
}

// Heads for the nearest cell that suits, keeping the current route while its
// destination is still good. Returns false when nothing suitable is reachable.
export function travel(world, animal, state, isGoal, maxDistance) {
  const goal = animal.path.at(-1);
  if (animal.state !== state || !goal || !isGoal(goal.x, goal.y)) {
    animal.path = findPath(world, animal, isGoal, maxDistance) ?? [];
  }
  if (!animal.path.length) return false;
  animal.state = state;
  walk(world, animal, SPECIES[animal.speciesId].speed);
  return true;
}

// Flies in a straight line, over water and trees alike.
export function fly(animal, target, speed) {
  for (let i = pace(animal, speed); i > 0 && (animal.x !== target.x || animal.y !== target.y); i--) {
    step(animal, { x: animal.x + Math.sign(target.x - animal.x), y: animal.y + Math.sign(target.y - animal.y) });
  }
}

// Moves next to another animal. Its position changes, so the route is always new.
export function approach(world, animal, target, speed, maxDistance) {
  if (distance(animal, target) <= 1) return true;
  if (SPECIES[animal.speciesId].flies) {
    fly(animal, target, speed);
    return distance(animal, target) <= 1;
  }
  animal.path = findPath(world, animal, (x, y) => distance({ x, y }, target) <= 1, maxDistance) ?? [];
  walk(world, animal, speed);
  return distance(animal, target) <= 1;
}

export function runFrom(world, animal, threat, speed) {
  animal.path = [];
  for (let i = pace(animal, speed); i > 0; i--) {
    let best = null;
    let bestScore = Math.hypot(animal.x - threat.x, animal.y - threat.y);
    for (const option of walkableNeighbours(world, animal.x, animal.y, SPECIES[animal.speciesId].climbs)) {
      const score = Math.hypot(option.x - threat.x, option.y - threat.y);
      if (score > bestScore) { best = option; bestScore = score; }
    }
    if (!best) return;
    step(animal, best);
  }
}
