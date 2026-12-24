import { BODY, GRASS, SPECIES } from '../data/species.js';
import { cellAt, findPath, isLand, isShore, isWalkable } from '../world/grid.js';
import { flee, hunt, nearestThreat } from './hunting.js';
import { fly, travel, walk } from './movement.js';
import { clamp } from './needs.js';
import { seekMate } from './reproduction.js';

// Priorities: escape, drink or feed (whichever is more urgent), breed, rest, wander.
export function updateBehaviour(ctx, animal) {
  const { world } = ctx;
  const species = SPECIES[animal.speciesId];

  const threat = nearestThreat(ctx, animal);
  if (threat) return flee(ctx, animal, threat);

  const thirsty = animal.thirst >= species.thirstyAt || (animal.state === 'drink' && animal.thirst > 5);
  const hungry = animal.hunger >= species.hungryAt || (animal.state === 'eat' && animal.hunger > species.fullAt);
  // Worn out animals catch their breath rather than crawl, unless desperate.
  const recovering = animal.state === 'rest' && animal.energy < species.tiredAt;
  if ((animal.energy <= 0 || recovering) && Math.max(animal.hunger, animal.thirst) < 95) return rest(animal, species);

  if (species.nocturnal && isDay(world.clock.hour) && animal.hunger < 85) return roost(world, animal, species);

  // The need already being served gets a head start, so an animal that is both
  // hungry and thirsty finishes one trip instead of dithering between two.
  const committed = (...states) => (states.includes(animal.state) ? 25 : 0);
  const needs = [];
  if (thirsty) needs.push([animal.thirst + committed('search_water', 'drink'), drink]);
  if (hungry) needs.push([animal.hunger + committed('search_food', 'eat', 'hunt'), feed]);
  needs.sort((a, b) => b[0] - a[0]);
  for (const [, act] of needs) if (act(ctx, animal, species)) return undefined;

  if (seekMate(ctx, animal)) return undefined;

  if (animal.energy <= species.tiredAt || (animal.state === 'rest' && animal.energy < species.restedAt)) {
    return rest(animal, species);
  }
  return wander(world, animal, species, ctx.rng);
}

const isDay = (hour) => hour >= 6 && hour < 19;

// Heads for the nearest tree and sleeps there, or on the ground if none is left.
function roost(world, animal, species) {
  if (cellAt(world, animal.x, animal.y)?.tree) return rest(animal, species);
  const perch = nearestCell(world, animal, (cell) => cell.tree)
    ?? nearestCell(world, animal, (cell) => cell.type !== 'water');
  if (!perch || (perch.x === animal.x && perch.y === animal.y)) return rest(animal, species);
  animal.state = 'roost';
  animal.path = [];
  return fly(animal, perch, species.speed);
}

function nearestCell(world, from, suits) {
  let best = null, bestDistance = Infinity;
  world.cells.forEach((cell, i) => {
    const x = i % world.size, y = Math.floor(i / world.size);
    const d = Math.hypot(x - from.x, y - from.y);
    if (d < bestDistance && isLand(world, i) && suits(cell)) { best = { x, y }; bestDistance = d; }
  });
  return best;
}

function rest(animal, species) {
  animal.state = 'rest';
  animal.path = [];
  animal.energy = clamp(animal.energy + species.energyRest);
}

function drink(ctx, animal) {
  const { world } = ctx;
  if (isShore(world, animal.x, animal.y)) {
    animal.state = 'drink';
    animal.path = [];
    animal.thirst = clamp(animal.thirst - BODY.drinkPerHour);
    animal.energy = clamp(animal.energy + BODY.pauseEnergy);
    return true;
  }
  return travel(world, animal, 'search_water', (x, y) => isShore(world, x, y));
}

function feed(ctx, animal, species) {
  if (species.diet.prey.length) {
    return animal.hunger >= species.hungryAt && hunt(ctx, animal);
  }
  const { world } = ctx;
  const here = cellAt(world, animal.x, animal.y);
  const edible = (x, y) => cellAt(world, x, y).grass >= GRASS.edibleAt;
  const finishing = animal.state === 'eat' && here.grass > GRASS.roots;
  if (finishing || edible(animal.x, animal.y)) {
    animal.state = 'eat';
    animal.path = [];
    const bite = Math.min(species.biteSize, here.grass);
    here.grass -= bite;
    animal.hunger = clamp(animal.hunger - bite * species.hungerPerGrass);
    animal.energy = clamp(animal.energy + BODY.pauseEnergy);
    return true;
  }
  return animal.hunger >= species.hungryAt && travel(world, animal, 'search_food', edible, species.perception);
}

function wander(world, animal, species, rng) {
  if (animal.state === 'wander' && animal.path.length) {
    if (!species.flies) return walk(world, animal, species.speed);
    const [goal] = animal.path;
    fly(animal, goal, species.speed);
    if (animal.x === goal.x && animal.y === goal.y) animal.path = [];
    return undefined;
  }

  if (animal.state === 'idle' && animal.wait > 0) {
    animal.wait -= 1;
    animal.energy = clamp(animal.energy + 1);
    return undefined;
  }

  // Predators range further, which is how they come across new prey.
  const reach = species.diet.prey.length ? 9 : 4;
  const target = { x: animal.x + rng.int(-reach, reach), y: animal.y + rng.int(-reach, reach) };
  if (animal.state === 'idle' && species.flies && cellAt(world, target.x, target.y)) {
    animal.state = 'wander';
    animal.path = [target];
    return fly(animal, target, species.speed);
  }
  if (animal.state === 'idle' && !species.flies && isWalkable(world, target.x, target.y)) {
    const path = findPath(world, animal, (x, y) => x === target.x && y === target.y, reach * 2);
    if (path?.length) {
      animal.state = 'wander';
      animal.path = path;
      return walk(world, animal, species.speed);
    }
  }

  animal.state = 'idle';
  animal.path = [];
  animal.wait = rng.int(0, 2);
  return undefined;
}
