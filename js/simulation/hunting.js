import { BODY, GRASS, SPECIES } from '../data/species.js';
import { cellAt, distance } from '../world/grid.js';
import { approach, runFrom } from './movement.js';
import { isInside } from './nests.js';
import { clamp, die } from './needs.js';
import { isAdult } from './organism.js';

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
    const alarm = other.state === 'hunt' ? threatRadius : 1;
    if (d <= alarm && (!threat || d < distance(animal, threat))) threat = other;
  }
  return threat;
}

export function flee(ctx, animal, threat) {
  animal.state = 'flee';
  runFrom(ctx.world, animal, threat, SPECIES[animal.speciesId].fleeSpeed);
}

// Returns true when the predator spent its turn hunting.
export function hunt(ctx, predator) {
  const species = SPECIES[predator.speciesId];
  let prey = null;
  for (const other of ctx.living) {
    if (!other.alive || !hunts(predator, other) || isInside(ctx.world, other)) continue;
    const hidden = cellAt(ctx.world, other.x, other.y).grass >= GRASS.coverAt;
    const d = distance(predator, other);
    if (d <= species.perception * (hidden ? 0.5 : 1) && (!prey || d < distance(predator, prey))) prey = other;
  }
  if (!prey) return false;
  predator.state = 'hunt';
  if (!approach(ctx.world, predator, prey, species.huntSpeed, species.perception * 2)) return predator.trail.length > 1;

  // A weak predator is a worse hunter.
  const condition = 0.6 + 0.4 * (predator.health / 100);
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
