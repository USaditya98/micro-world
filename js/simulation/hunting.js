import { BODY, GRASS, SPECIES } from '../data/species.js';
import { HEREDITY } from '../data/traits.js';
import { cellAt, distance, isWet } from '../world/grid.js';
import { approach, fly, runFrom } from './movement.js';
import { isInside } from './nests.js';
import { clamp, die } from './needs.js';
import { isAdult } from './organism.js';
import { natureOf, stepsFor, visibility } from './traits.js';
import { isSheltered } from './trees.js';

function hunts(predator, animal) {
  const { prey, young = [] } = SPECIES[predator.speciesId].diet;
  return prey.includes(animal.speciesId) || (young.includes(animal.speciesId) && !isAdult(animal));
}

export function nearestThreat(ctx, animal) {
  const { threatRadius } = SPECIES[animal.speciesId];
  if (!threatRadius) return null;
  let threat = null;
  for (const other of ctx.predators) {
    if (!other.alive || other.state === 'rest' || other.state === 'sleep' || !hunts(other, animal)) continue;
    const d = distance(animal, other);
    // A predator that is not hunting only matters up close, or prey could never
    // drink or graze with one in the area.
    const alarm = other.state === 'hunt' ? threatRadius + natureOf(animal).alarm : 1;
    if (d <= alarm && (!threat || d < distance(animal, threat))) threat = other;
  }
  return threat;
}

function nearestWaterAway(world, animal, threat) {
  let best = null, nearest = Infinity;
  for (let y = animal.y - 12; y <= animal.y + 12; y++) {
    for (let x = animal.x - 12; x <= animal.x + 12; x++) {
      const d = distance(animal, { x, y });
      if (d < nearest && distance(threat, { x, y }) > 2 && isWet(world, cellAt(world, x, y))) { best = { x, y }; nearest = d; }
    }
  }
  return best;
}

export function flee(ctx, animal, threat) {
  animal.state = 'flee';
  const species = SPECIES[animal.speciesId];
  if (species.swims) {
    // Out to the nearest open water, away from the hunter.
    animal.path = [];
    const water = nearestWaterAway(ctx.world, animal, threat);
    if (water) fly(animal, water, species.fleeSpeed);
    return;
  }
  runFrom(ctx.world, animal, threat, stepsFor(animal, SPECIES[animal.speciesId].fleeSpeed));
}

// Up a tree or out on the water, nothing on foot can get at it.
function isOutOfReach(world, predator, prey) {
  if (SPECIES[predator.speciesId].flies) return false;
  const { escapesUp, swims } = SPECIES[prey.speciesId];
  return Boolean((escapesUp && isSheltered(world, prey.x, prey.y)) || (swims && isWet(world, cellAt(world, prey.x, prey.y))));
}

// Returns true when the predator spent its turn hunting.
export function hunt(ctx, predator) {
  const species = SPECIES[predator.speciesId];
  let prey = null;
  for (const other of ctx.living) {
    if (!other.alive || !hunts(predator, other)) continue;
    const d = distance(predator, other);
    if (d > species.perception + 1) continue;
    const hidden = (cellAt(ctx.world, other.x, other.y)?.grass ?? 0) >= GRASS.coverAt;
    // Rounded, so that an ordinary coat is seen from the usual distance.
    if (d > Math.floor(species.perception * (hidden ? 0.5 : 1) * visibility(ctx.world, other) + 0.49) || (prey && d >= distance(predator, prey))) continue;
    if (!isInside(ctx.world, other) && !isOutOfReach(ctx.world, predator, other)) prey = other;
  }
  if (!prey) return false;
  predator.state = 'hunt';
  if (!approach(ctx.world, predator, prey, stepsFor(predator, species.huntSpeed), species.perception * 2)) return predator.trail.length > 1;

  // A weak predator is a worse hunter.
  const condition = (0.6 + 0.4 * (predator.health / 100)) * natureOf(predator).catching
    * (1 + (natureOf(predator).size - natureOf(prey).size) * HEREDITY.strength);
  if (ctx.rng.next() < species.catchChance * condition) {
    die(ctx, prey, predator.speciesId);
    ctx.population[prey.speciesId] -= 1;
    predator.hunger = clamp(predator.hunger - species.hungerPerPrey);
    predator.energy = clamp(predator.energy + BODY.mealEnergy);
    predator.state = 'eat';
    predator.path = [];
  }
  return true;
}
