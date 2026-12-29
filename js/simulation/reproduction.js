import { biomeOf, felt } from '../data/biomes.js';
import { BODY, SPECIES } from '../data/species.js';
import { HEREDITY } from '../data/traits.js';
import { cellAt, distance, inside, isIce, isWalkable, mainland } from '../world/grid.js';
import { isUnlocked } from './levels.js';
import { approach } from './movement.js';
import { createAnimal, isAdult } from './organism.js';
import { diversityOf, fatherOf, inherit, isReady, kinship } from './traits.js';
import { isShelter } from './trees.js';

const ARRIVAL_HOUR = 6;
const ARRIVAL_CHANCE = 0.15;
// Groups this small may also be joined by a newcomer now and then.
const FEW = 3;
const JOINING_CHANCE = 0.06;
const NEST_REACH = 8;

function isCrowded(ctx, animal) {
  const { crowdRadius, crowdLimit } = SPECIES[animal.speciesId];
  let near = 0;
  for (const other of ctx.kin[animal.speciesId]) {
    if (other !== animal && other.alive && distance(animal, other) <= crowdRadius) near += 1;
  }
  // Herds are used to company.
  return near >= crowdLimit + (SPECIES[animal.speciesId].herds ? 2 : 0);
}

function hasEnoughPrey(ctx, species) {
  if (!species.preyPerPredator) return true;
  const prey = species.diet.prey.reduce((sum, id) => sum + ctx.population[id], 0);
  return prey >= ctx.population[species.id] * species.preyPerPredator;
}

function hasPasture(ctx, animal, { pasture, pastureRadius }) {
  if (!pasture) return true;
  let land = 0, grass = 0;
  for (let y = animal.y - pastureRadius; y <= animal.y + pastureRadius; y++) {
    for (let x = animal.x - pastureRadius; x <= animal.x + pastureRadius; x++) {
      if (!isWalkable(ctx.world, x, y) || isIce(ctx.world, x, y)) continue;
      land += 1;
      grass += cellAt(ctx.world, x, y).grass;
    }
  }
  return grass >= land * pasture;
}

// Birds need a tree to nest in.
function hasNest(ctx, animal, { flies, swims }) {
  if (!flies || swims) return true;
  for (let y = animal.y - NEST_REACH; y <= animal.y + NEST_REACH; y++) {
    for (let x = animal.x - NEST_REACH; x <= animal.x + NEST_REACH; x++) if (isShelter(cellAt(ctx.world, x, y)?.tree)) return true;
  }
  return false;
}

export function canBreed(ctx, animal) {
  const species = SPECIES[animal.speciesId];
  return animal.alive && isAdult(animal) && !animal.pregnant && animal.breedingRest === 0
    && animal.health >= BODY.breedingHealth && animal.energy >= BODY.breedingEnergy
    && animal.hunger < BODY.breedingHunger
    && felt(ctx.world) >= BODY.breedingWarmth
    && ctx.population[species.id] < species.maxPopulation
    && hasEnoughPrey(ctx, species)
    && hasPasture(ctx, animal, species)
    && (ctx.population[species.id] < species.maxPopulation * HEREDITY.full || isReady(ctx.world, animal))
    && !isCrowded(ctx, animal)
    && hasNest(ctx, animal, species);
}

// Males look for females that are ready. Returns true when it used the turn.
export function seekMate(ctx, animal) {
  if (animal.sex !== 'male' || !canBreed(ctx, animal)) return false;
  const species = SPECIES[animal.speciesId];
  let mate = null, least = Infinity;
  for (const other of ctx.kin[animal.speciesId]) {
    if (other.sex !== 'female') continue;
    const d = distance(animal, other);
    if (d > species.mateRadius || !canBreed(ctx, other)) continue;
    // Close relatives only when there is nobody else.
    const cost = d + kinship(animal, other) * 60;
    if (cost < least) { mate = other; least = cost; }
  }
  if (!mate) return false;
  animal.state = 'seek_mate';
  if (approach(ctx.world, animal, mate, species.speed, species.mateRadius * 2)) {
    mate.pregnant = species.gestation;
    mate.father = fatherOf(animal);
    animal.breedingRest = Math.round(species.breedingRest / 4);
    return true;
  }
  return animal.trail.length > 1;
}

export function updatePregnancy(ctx, animal) {
  if (!animal.pregnant) return;
  animal.pregnant -= 1;
  if (animal.pregnant > 0) return;
  const { world, rng } = ctx;
  const species = SPECIES[animal.speciesId];
  animal.breedingRest = species.breedingRest;
  const room = species.maxPopulation - ctx.population[species.id];
  const count = Math.min(room, rng.int(...species.litter));
  // Litters alternate, starting with the scarcer sex, so that small populations
  // are less likely to end up all male or all female.
  const offset = scarcerSex(ctx.living, species.id, rng) === 'male' ? 1 : 0;
  for (let i = 0; i < count; i++) {
    const baby = createAnimal(world, rng, species.id, animal, { sex: (i + offset) % 2 ? 'male' : 'female', mother: species.independent ? null : animal.id, nest: species.independent ? null : animal.nest });
    inherit(world, baby, animal, animal.father);
    ctx.born.push(baby);
    ctx.population[species.id] += 1;
    ctx.record('birth', baby);
  }
  delete animal.father;
}

function countSexes(animals, speciesId) {
  const counts = { male: 0, female: 0 };
  for (const o of animals) if (o.alive && o.speciesId === speciesId) counts[o.sex] += 1;
  return counts;
}

export function scarcerSex(animals, speciesId, rng) {
  const { male, female } = countSexes(animals, speciesId);
  if (male === female) return rng.int(0, 1) ? 'male' : 'female';
  return male < female ? 'male' : 'female';
}

// When every survivor is the same sex, a mate may wander in from the map's edge, and
// the last few of a species may be joined by another.
// A species that has died out completely stays gone until the player brings it back.
export function welcomeStrays(ctx) {
  const { world, rng } = ctx;
  if (world.clock.hour !== ARRIVAL_HOUR) return;
  for (const species of biomeOf(world).animals.map((id) => SPECIES[id])) {
    const { male, female } = countSexes([...ctx.living, ...ctx.born], species.id);
    // In levels without care points nobody can add animals, so a kind that died out finds its way back.
    if (male + female === 0 && !(world.levels && !world.levels.care && isUnlocked(world, species.id))) continue;
    const group = male + female;
    let chance = male && female ? JOINING_CHANCE : ARRIVAL_CHANCE;
    if (male && female && group > FEW) {
      // Small families that have become too alike are found by a stranger now and then.
      if (group > HEREDITY.smallGroup || group >= species.maxPopulation || diversityOf(ctx.living.filter((o) => o.alive && o.speciesId === species.id)) >= HEREDITY.narrow) continue;
      chance = HEREDITY.joining;
    }
    if (rng.next() >= chance) continue;
    const edge = mainland(world).filter(({ x, y }) => [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].some(([i, j]) => !inside(world, i, j)));
    if (!edge.length) continue;
    const stray = createAnimal(world, rng, species.id, edge[rng.int(0, edge.length - 1)], { sex: male > female ? 'female' : 'male', age: species.maturity });
    ctx.born.push(stray);
    ctx.population[species.id] += 1;
    ctx.record('arrival', stray);
  }
}
