import { GRASS, SPECIES } from '../data/species.js';
import { cellAt, findPath, isWalkable } from '../world/grid.js';

const clamp = (v) => Math.min(100, Math.max(0, v));

export function updateNeeds(animal) {
  const species = SPECIES[animal.speciesId];
  animal.age += 1;
  animal.hunger = clamp(animal.hunger + species.hungerRate * (animal.state === 'rest' ? 0.5 : 1));
  if (animal.hunger >= 100) animal.health = clamp(animal.health - species.starveDamage);
  else if (animal.hunger < 70) animal.health = clamp(animal.health + species.healRate);
  if (animal.health <= 0) {
    animal.alive = false;
    animal.state = 'dead';
    animal.path = [];
    animal.trail = [{ x: animal.x, y: animal.y }];
  }
}

// Priorities: finish a meal, find food when hungry, rest when tired, else wander.
export function updateBehaviour(world, animal, rng) {
  // Cells crossed during this tick, which the renderer animates between.
  animal.trail = [{ x: animal.x, y: animal.y }];
  const species = SPECIES[animal.speciesId];
  const here = cellAt(world, animal.x, animal.y);
  const edible = (x, y) => cellAt(world, x, y).grass >= GRASS.edibleAt;

  if (animal.state === 'eat' && animal.hunger > species.fullAt && here.grass > GRASS.roots) {
    return eat(animal, here, species);
  }

  if (animal.hunger >= species.hungryAt) {
    if (edible(animal.x, animal.y)) return eat(animal, here, species);
    const goal = animal.path.at(-1);
    // Keep the current route unless its meal has gone.
    if (animal.state !== 'search_food' || !goal || !edible(goal.x, goal.y)) {
      animal.path = findPath(world, animal, edible, species.perception) ?? [];
    }
    if (animal.path.length) {
      animal.state = 'search_food';
      return walk(world, animal, species);
    }
  }

  const keepResting = animal.state === 'rest' && animal.energy < species.restedAt;
  if (animal.energy <= species.tiredAt || keepResting) {
    animal.state = 'rest';
    animal.path = [];
    animal.energy = clamp(animal.energy + species.energyRest);
    return undefined;
  }

  if (animal.state === 'wander' && animal.path.length) return walk(world, animal, species);

  if (animal.state === 'idle' && animal.wait > 0) {
    animal.wait -= 1;
    animal.energy = clamp(animal.energy + 1);
    return undefined;
  }

  if (animal.state === 'idle') {
    const target = { x: animal.x + rng.int(-4, 4), y: animal.y + rng.int(-4, 4) };
    const path = isWalkable(world, target.x, target.y)
      ? findPath(world, animal, (x, y) => x === target.x && y === target.y, 8)
      : null;
    if (path?.length) {
      animal.state = 'wander';
      animal.path = path;
      return walk(world, animal, species);
    }
  }

  animal.state = 'idle';
  animal.path = [];
  animal.wait = rng.int(0, 2);
  return undefined;
}

function eat(animal, cell, species) {
  animal.state = 'eat';
  animal.path = [];
  const bite = Math.min(species.biteSize, cell.grass);
  cell.grass -= bite;
  animal.hunger = clamp(animal.hunger - bite * species.hungerPerGrass);
}

function walk(world, animal, species) {
  for (let i = 0; i < species.speed && animal.path.length; i++) {
    const step = animal.path[0];
    if (!isWalkable(world, step.x, step.y)) {
      animal.path = [];
      return;
    }
    animal.path.shift();
    animal.x = step.x;
    animal.y = step.y;
    animal.trail.push({ x: step.x, y: step.y });
    animal.energy = clamp(animal.energy - species.energyPerStep);
  }
}
