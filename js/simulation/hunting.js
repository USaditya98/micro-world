import { BODY, GRASS, SPECIES } from '../data/species.js';
import { INSTINCTS } from '../data/instincts.js';
import { HEREDITY } from '../data/traits.js';
import { cellAt, distance, isWet } from '../world/grid.js';
import { approach, fly, runFrom } from './movement.js';
import { isInside } from './nests.js';
import { clamp, die } from './needs.js';
import { isAdult } from './organism.js';
import { natureOf, stepsFor, visibility } from './traits.js';
import { isSheltered } from './trees.js';

export const seeks = (hunter, id) => SPECIES[hunter].diet.prey.includes(id) || Boolean(SPECIES[hunter].diet.young?.includes(id));

function hunts(predator, animal) {
  const { prey, young = [] } = SPECIES[predator.speciesId].diet;
  return prey.includes(animal.speciesId) || (young.includes(animal.speciesId) && !isAdult(animal));
}

// How far off prey notices a hunter: less when it creeps up, least of all through tall grass.
function noticedFrom(world, predator, usual) {
  if (predator.state === 'hunt') return usual;
  if (predator.state !== 'stalk') return 1;
  const covered = (cellAt(world, predator.x, predator.y)?.grass ?? 0) >= GRASS.coverAt;
  return Math.max(1, usual - (covered ? INSTINCTS.hidden : INSTINCTS.creeping));
}

// Tells the others of its kind.
export const callOut = (ctx, animal, threat) => ctx.alarms.push({ x: animal.x, y: animal.y, speciesId: animal.speciesId, threat });

// A warning called by another this hour. near: whether the hunter is close enough to run from.
export function heardAlarm(ctx, animal) {
  const { threatRadius } = SPECIES[animal.speciesId];
  const call = ctx.alarms.find((a) => a.speciesId === animal.speciesId && a.threat.alive && distance(a, animal) <= INSTINCTS.earshot);
  return call ? { threat: call.threat, near: distance(call.threat, animal) <= threatRadius + INSTINCTS.beyond } : null;
}

// A mother puts herself between a hunter and her young. Returns true when it used the turn.
export function protect(ctx, mother) {
  const young = ctx.young.get(mother.id);
  if (!young || mother.sex !== 'female' || mother.health < 40 || mother.energy < 15) return false;
  const near = young.filter((o) => o.alive && distance(o, mother) <= INSTINCTS.youngWithin && !isInside(ctx.world, o));
  if (!near.length) return false;
  const { body } = SPECIES[mother.speciesId];
  const threat = ctx.predators.find((o) => o.alive && (o.state === 'hunt' || o.state === 'stalk') && !SPECIES[o.speciesId].flies
    && SPECIES[o.speciesId].body <= body * INSTINCTS.heavier && near.some((baby) => hunts(o, baby) && distance(o, baby) <= INSTINCTS.defends));
  if (!threat) return false;
  mother.state = 'protect';
  if (approach(ctx.world, mother, threat, SPECIES[mother.speciesId].fleeSpeed ?? SPECIES[mother.speciesId].speed, 10)) {
    const nature = natureOf(mother);
    if (ctx.rng.next() < INSTINCTS.drives * nature.catching * (1 + (nature.size - natureOf(threat).size) * HEREDITY.strength * 2)) {
      threat.beatenBy = { x: mother.x, y: mother.y };
      threat.daunted = ctx.world.clock.tick + INSTINCTS.daunted;
      ctx.report('protected');
    } else mother.health = clamp(mother.health - INSTINCTS.hurt);
    return true;
  }
  return mother.trail.length > 1;
}

export function nearestThreat(ctx, animal) {
  const { threatRadius } = SPECIES[animal.speciesId];
  if (!threatRadius) return null;
  let threat = null;
  for (const other of ctx.hunters[animal.speciesId] ?? []) {
    if (!other.alive || other.state === 'rest' || other.state === 'sleep' || !hunts(other, animal)) continue;
    const d = distance(animal, other);
    // A predator that is not hunting only matters up close, or prey could never
    // drink or graze with one in the area.
    const alarm = noticedFrom(ctx.world, other, threatRadius + natureOf(animal).alarm);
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
  if (species.flies) {
    // Up and away, over whatever is in between.
    animal.path = [];
    const away = Math.atan2(animal.y - threat.y || ctx.rng.next() - 0.5, animal.x - threat.x || ctx.rng.next() - 0.5);
    const to = { x: animal.x + Math.round(Math.cos(away) * species.fleeSpeed), y: animal.y + Math.round(Math.sin(away) * species.fleeSpeed) };
    const { size } = ctx.world;
    fly(animal, { x: Math.min(size - 1, Math.max(0, to.x)), y: Math.min(size - 1, Math.max(0, to.y)) }, species.fleeSpeed);
    return;
  }
  runFrom(ctx.world, animal, threat, stepsFor(animal, SPECIES[animal.speciesId].fleeSpeed));
}

// Up a tree or out on the water, nothing on foot can get at it, but for climbers.
function isOutOfReach(world, predator, prey) {
  if (SPECIES[predator.speciesId].flies) return false;
  const { escapesUp, swims } = SPECIES[prey.speciesId];
  return Boolean((escapesUp && !SPECIES[predator.speciesId].reachesUp && isSheltered(world, prey.x, prey.y)) || (swims && isWet(world, cellAt(world, prey.x, prey.y))));
}

// Returns true when the predator spent its turn hunting.
export function hunt(ctx, predator) {
  const species = SPECIES[predator.speciesId];
  if (predator.daunted > ctx.world.clock.tick) return false;
  delete predator.daunted;
  let prey = null;
  const quarry = ctx.quarry[predator.speciesId] ??= ctx.living.filter((o) => seeks(predator.speciesId, o.speciesId));
  for (const other of quarry) {
    if (!other.alive || !hunts(predator, other)) continue;
    const d = distance(predator, other);
    if (d > species.perception + 1) continue;
    const hidden = (cellAt(ctx.world, other.x, other.y)?.grass ?? 0) >= GRASS.coverAt;
    // Rounded, so that an ordinary coat is seen from the usual distance.
    if (d > Math.floor(species.perception * (hidden ? 0.5 : 1) * visibility(ctx.world, other) + 0.49) || (prey && d >= distance(predator, prey))) continue;
    if (!isInside(ctx.world, other) && !isOutOfReach(ctx.world, predator, other)) prey = other;
  }
  // A pack goes after the same animal.
  const chosen = predator.nest && ctx.hunts.get(predator.nest);
  if (chosen?.alive && distance(predator, chosen) <= INSTINCTS.joins && !isInside(ctx.world, chosen) && !isOutOfReach(ctx.world, predator, chosen)) prey = chosen;
  if (!prey) return false;
  if (predator.nest && !species.flies) ctx.hunts.set(predator.nest, prey);
  // Creeps closer first, and rushes the last stretch or anything that runs.
  const creeps = !species.flies && distance(predator, prey) > INSTINCTS.rush && prey.state !== 'flee' && predator.hunger < INSTINCTS.desperate;
  predator.state = creeps ? 'stalk' : 'hunt';
  if (!approach(ctx.world, predator, prey, creeps ? INSTINCTS.creep : stepsFor(predator, species.huntSpeed), Math.max(species.perception, INSTINCTS.joins) * 2)) return predator.trail.length > 1;

  // A weak predator is a worse hunter.
  const condition = (0.6 + 0.4 * (predator.health / 100)) * natureOf(predator).catching
    * (1 + (natureOf(predator).size - natureOf(prey).size) * HEREDITY.strength);
  const pack = predator.nest && !species.flies ? ctx.living.filter((o) => o.alive && o !== predator && o.nest === predator.nest) : [];
  const helpers = pack.filter((o) => isAdult(o) && (o.state === 'hunt' || o.state === 'stalk') && distance(o, prey) <= INSTINCTS.beside).length;
  if (ctx.rng.next() < species.catchChance * condition * Math.min(INSTINCTS.helped, 1 + helpers * INSTINCTS.helps)) {
    die(ctx, prey, predator.speciesId);
    ctx.population[prey.speciesId] -= 1;
    predator.hunger = clamp(predator.hunger - species.hungerPerPrey);
    predator.energy = clamp(predator.energy + BODY.mealEnergy);
    predator.state = 'eat';
    predator.path = [];
    if (SPECIES[prey.speciesId].body >= INSTINCTS.feast && isAdult(prey)) {
      for (const mate of pack) if (distance(mate, prey) <= INSTINCTS.feastReach) mate.hunger = clamp(mate.hunger - INSTINCTS.share);
    }
  }
  return true;
}
