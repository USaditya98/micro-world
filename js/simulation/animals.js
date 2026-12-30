import { felt } from '../data/biomes.js';
import { LIFE } from '../data/nests.js';
import { CARRION } from '../data/scavengers.js';
import { TENDING } from '../data/zones.js';
import { INSECT_LIFE } from '../data/insects.js';
import { BODY, GRASS, INSECTS, SPECIES } from '../data/species.js';
import { insectsAt, pickInsects } from './insects.js';
import { FOREST } from '../data/trees.js';
import { WATER } from '../data/water.js';
import { cellAt, distance, findPath, isLand, isShore, isWalkable, isIce, isRunningNear, isWet } from '../world/grid.js';
import { escapeFire } from './fire.js';
import { INSTINCTS } from '../data/instincts.js';
import { callOut, flee, heardAlarm, hunt, nearestThreat, protect } from './hunting.js';
import { natureOf } from './traits.js';
import { heedWalker } from './walker.js';
import { heedVillagers } from './shy.js';
import { fly, runFrom, travel, walk } from './movement.js';
import { clamp } from './needs.js';
import { exposure, growUp, guard, isBuilt, isDefended, isInside, isSleepTime, makeHome, nestOf, rangeOf, sleepAtHome, takeCover, tendYoung } from './nests.js';
import { seekMate } from './reproduction.js';
import { scavenge } from './scavenge.js';
import { isShelter, isSheltered } from './trees.js';
import { isSevere } from './weather.js';

// Priorities: escape fire and hunters, feed as young, drink or eat (whichever is more urgent), tend
// young, breed, sleep, shelter, build a home, guard it, wander.
export function updateBehaviour(ctx, animal) {
  const { world } = ctx;
  const species = SPECIES[animal.speciesId];

  if (escapeFire(ctx, animal)) return undefined;
  if (protect(ctx, animal)) return undefined;
  const threat = nearestThreat(ctx, animal);
  if (threat) {
    callOut(ctx, animal, threat);
    return takeCover(ctx, animal, threat) || flee(ctx, animal, threat);
  }
  if (heedWalker(ctx, animal)) return undefined;
  if (world.village && heedVillagers(ctx, animal)) return undefined;
  // Those safe at home stay put, and need drives the others on.
  const listens = ctx.alarms.length && Math.max(animal.hunger, animal.thirst) < INSTINCTS.needy && !isInside(world, animal);
  const alarm = listens ? heardAlarm(ctx, animal) : null;
  if (alarm?.near) return takeCover(ctx, animal, alarm.threat) || flee(ctx, animal, alarm.threat);
  const { noise } = world;
  if (noise && noise.tick >= world.clock.tick - 1 && !species.flies && distance(noise, animal) <= INSTINCTS.startled && !isInside(world, animal)) {
    animal.state = 'startled';
    return runFrom(world, animal, noise, species.fleeSpeed ?? species.speed);
  }
  if (animal.beatenBy) {
    animal.state = 'flee';
    runFrom(world, animal, animal.beatenBy, species.huntSpeed ?? species.speed);
    delete animal.beatenBy;
    return undefined;
  }
  if (animal.state === 'hide' && animal.wait > 0) {
    animal.wait -= 1;
    animal.energy = clamp(animal.energy + BODY.pauseEnergy);
    return undefined;
  }
  // Too far off to run from, but worth a look.
  if (alarm && !['drink', 'eat_snow', 'search_water'].includes(animal.state)) {
    animal.state = 'alert';
    animal.path = [];
    return undefined;
  }
  if (growUp(ctx, animal)) return undefined;

  const thirsty = animal.thirst >= species.thirstyAt || (['drink', 'eat_snow'].includes(animal.state) && animal.thirst > 5);
  const hungry = animal.hunger >= species.hungryAt || (animal.state === 'eat' && animal.hunger > species.fullAt);
  // Worn out animals catch their breath rather than crawl, unless desperate.
  const recovering = animal.state === 'rest' && animal.energy < species.tiredAt;
  if ((animal.energy <= 0 || recovering) && Math.max(animal.hunger, animal.thirst) < 95) return rest(animal, species);

  const severe = isSevere(world.weather);
  const nest = nestOf(world, animal);
  if (species.nocturnal && isDay(world.clock.hour) && animal.hunger < 85) return roost(world, animal, species, nest);
  // Birds keep to their trees in rough weather, unless they are hungry.
  if (species.flies && !species.swims && severe && animal.hunger < 65) return roost(world, animal, species, nest);

  // The need already being served gets a head start, so an animal that is both
  // hungry and thirsty finishes one trip instead of dithering between two.
  const committed = (...states) => (states.includes(animal.state) ? 25 : 0);
  const needs = [];
  if (thirsty) needs.push([animal.thirst + committed('search_water', 'drink', 'eat_snow'), drink]);
  if (hungry) needs.push([animal.hunger + committed('search_food', 'eat', 'hunt', 'stalk'), feed]);
  needs.sort((a, b) => b[0] - a[0]);
  for (const [, act] of needs) if (act(ctx, animal, species)) return undefined;

  if (tendYoung(ctx, animal)) return undefined;
  if (seekMate(ctx, animal)) return undefined;

  if (animal.energy <= species.tiredAt || (animal.state === 'rest' && animal.energy < species.restedAt)) {
    return sleepAtHome(ctx, animal, nest) ? undefined : rest(animal, species);
  }
  // Bad weather, bitter cold and great heat are waited out at home or by a tree.
  const temperature = felt(world);
  const hard = severe || exposure(world, animal) !== 0 || temperature > LIFE.shadeAbove || temperature < LIFE.cold[species.id];
  if (species.swims && (hard || isSleepTime(species.id, world.clock.hour))) {
    return isWet(world, cellAt(world, animal.x, animal.y)) ? sleep(animal, species) : drift(world, animal, species, ctx.rng);
  }
  if (hard || isSleepTime(species.id, world.clock.hour)) {
    if (sleepAtHome(ctx, animal, nest)) return undefined;
    if (isBuilt(nest) && nest.x === animal.x && nest.y === animal.y) return sleep(animal, species);
    if (!hard && !species.flies) return sleep(animal, species);
  }
  if (hard && !species.flies) {
    if (isSheltered(world, animal.x, animal.y)) return rest(animal, species);
    if (travel(world, animal, 'shelter', (x, y) => isSheltered(world, x, y), 10)) return undefined;
  }
  if (makeHome(ctx, animal) || guard(ctx, animal, nest)) return undefined;
  return wander(ctx, animal, species, nest);
}

function sleep(animal, species) {
  rest(animal, species);
  animal.state = 'sleep';
}

const isDay = (hour) => hour >= 6 && hour < 19;

// Heads for the nearest tree and sleeps there, or on the ground if none is left.
function roost(world, animal, species, nest) {
  if (isBuilt(nest)) {
    if (nest.x === animal.x && nest.y === animal.y) return rest(animal, species);
    animal.state = 'roost';
    animal.path = [];
    return fly(animal, nest, species.speed);
  }
  if (cellAt(world, animal.x, animal.y)?.tree?.growth >= FOREST.shelter) return rest(animal, species);
  const perch = nearestCell(world, animal, (cell) => isShelter(cell.tree))
    ?? nearestCell(world, animal, (cell) => cell.type !== 'water');
  if (!perch || (perch.x === animal.x && perch.y === animal.y)) return rest(animal, species);
  animal.state = 'roost';
  animal.path = [];
  return fly(animal, perch, species.speed);
}

function nearestCell(world, from, suits, reach = Infinity) {
  let best = null, bestDistance = reach;
  const { size, cells } = world;
  const look = (x, y) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const d = Math.hypot(x - from.x, y - from.y);
    if (d < bestDistance && isLand(world, y * size + x) && suits(cells[y * size + x])) { best = { x, y }; bestDistance = d; }
  };
  // Outwards in square rings, until nothing further out could be nearer.
  for (let ring = 0; ring < size && ring < bestDistance; ring++) {
    for (let k = -ring; k <= ring; k++) {
      look(from.x + k, from.y - ring);
      if (ring) look(from.x + k, from.y + ring);
    }
    for (let k = -ring + 1; k < ring; k++) {
      look(from.x - ring, from.y + k);
      look(from.x + ring, from.y + k);
    }
  }
  return best;
}

function rest(animal, species) {
  animal.state = 'rest';
  animal.path = [];
  animal.energy = clamp(animal.energy + species.energyRest);
}

function drink(ctx, animal) {
  const { world } = ctx;
  const iced = world.water.frozen && !isRunningNear(world, animal.x, animal.y, 1);
  const ready = isShore(world, animal.x, animal.y) && !isIce(world, animal.x, animal.y);
  // Snow is close at hand, though it quenches thirst slowly.
  if (world.water.frozen && !ready && world.weather.snow >= WATER.snowDeep) {
    animal.state = 'eat_snow';
    animal.path = [];
    animal.thirst = clamp(animal.thirst - WATER.snowDrink);
    return true;
  }
  if (ready) {
    animal.state = 'drink';
    animal.path = [];
    const amount = BODY.drinkPerHour * (iced ? WATER.iceDrinking : 1);
    ctx.report('drunk', Math.min(animal.thirst, amount));
    animal.thirst = clamp(animal.thirst - amount);
    animal.energy = clamp(animal.energy + BODY.pauseEnergy);
    return true;
  }
  return travel(world, animal, 'search_water', (x, y) => isShore(world, x, y) && !isIce(world, x, y));
}

const BESIDE = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const NUTS_WORTH = 0.2, WEED_WORTH = 0.3;

// Picks insects from grass, dead leaves and bark, where enough of them live.
function forageInsects(ctx, animal, species) {
  const { world } = ctx;
  if (felt(world) < INSECTS.warmth) return false;
  const crawling = (cell) => Boolean(cell) && (cell.type === 'soil' || cell.type === 'sand') && !isWet(world, cell) && (cell.grass >= GRASS.edibleAt || cell.litter >= INSECTS.litterAt);
  const worthIt = (x, y) => insectsAt(world, x, y) >= INSECT_LIFE.worthIt;
  if (crawling(cellAt(world, animal.x, animal.y)) && worthIt(animal.x, animal.y)) {
    animal.state = 'eat';
    animal.path = [];
    animal.hunger = clamp(animal.hunger - INSECTS.meal * (0.6 + 0.5 * insectsAt(world, animal.x, animal.y)));
    pickInsects(world, animal.x, animal.y);
    animal.energy = clamp(animal.energy + BODY.pauseEnergy);
    return true;
  }
  if (animal.hunger < species.hungryAt) return false;
  if (!species.flies) return travel(world, animal, 'search_food', (x, y) => crawling(cellAt(world, x, y)) && worthIt(x, y), species.perception);
  return flyToFood(world, animal, species, (cell, x, y) => crawling(cell) && worthIt(x, y));
}

function flyToFood(world, animal, species, suits) {
  const goal = nearestCell(world, animal, suits, species.perception);
  if (!goal) return false;
  animal.path = [];
  animal.state = 'search_food';
  fly(animal, goal, species.speed);
  return true;
}

// Squirrels eat what ripens on the trees beside them.
function forageNuts(ctx, animal, species) {
  const { world } = ctx;
  const bearing = (x, y) => {
    for (const [dx, dy] of BESIDE) {
      const tree = cellAt(world, x + dx, y + dy)?.tree;
      if (isShelter(tree) && !tree.dead && (tree.nuts ?? 1) >= NUTS_WORTH) return tree;
    }
    return null;
  };
  const tree = bearing(animal.x, animal.y);
  if (tree) {
    animal.state = 'eat';
    animal.path = [];
    const bite = Math.min(species.biteSize, tree.nuts ?? 1);
    tree.nuts = (tree.nuts ?? 1) - bite;
    animal.hunger = clamp(animal.hunger - bite * species.hungerPerNut);
    animal.energy = clamp(animal.energy + BODY.pauseEnergy);
    return true;
  }
  if (animal.hunger < species.hungryAt) return false;
  if (species.flies) return flyToFood(world, animal, species, ({ tree: one }) => isShelter(one) && !one.dead && (one.nuts ?? 1) >= NUTS_WORTH);
  return travel(world, animal, 'search_food', (x, y) => bearing(x, y) !== null, species.perception);
}

// Ducks eat waterweed, or graze on land when there is none to reach.
function dabble(ctx, animal, species) {
  const { world } = ctx;
  const weedy = (cell) => isWet(world, cell) && !world.water.frozen && cell.algae >= WEED_WORTH;
  const grassy = (cell) => cell.grass >= GRASS.edibleAt && !(cell.tree?.growth >= FOREST.blocks);
  const here = cellAt(world, animal.x, animal.y);
  if (here && (weedy(here) || (grassy(here) && animal.state === 'eat'))) {
    animal.state = 'eat';
    animal.path = [];
    const food = weedy(here) ? 'algae' : 'grass';
    const bite = Math.min(species.biteSize, here[food]);
    here[food] -= bite;
    animal.hunger = clamp(animal.hunger - bite * (food === 'algae' ? species.hungerPerWeed : species.hungerPerGrass));
    animal.energy = clamp(animal.energy + BODY.pauseEnergy);
    return true;
  }
  if (animal.hunger < species.hungryAt) return false;
  const goal = nearestCell(world, animal, weedy, species.perception) ?? nearestCell(world, animal, grassy, species.perception);
  if (!goal) return false;
  animal.path = [];
  animal.state = goal.x === animal.x && goal.y === animal.y ? 'eat' : 'search_food';
  fly(animal, goal, species.speed);
  return true;
}

// Ducks spend their free time on the nearest water.
function drift(world, animal, species, rng) {
  animal.path = [];
  animal.state = 'idle';
  const afloat = isWet(world, cellAt(world, animal.x, animal.y));
  if (!afloat || rng.next() < 0.25) {
    const goal = afloat
      ? { x: animal.x + rng.int(-2, 2), y: animal.y + rng.int(-2, 2) }
      : nearestCell(world, animal, (cell) => isWet(world, cell) && cell.river === undefined);
    if (goal && isWet(world, cellAt(world, goal.x, goal.y))) {
      animal.state = afloat ? 'swim' : 'wander';
      return fly(animal, goal, afloat ? 1 : species.speed);
    }
  }
  animal.energy = clamp(animal.energy + 1);
  return undefined;
}

function feed(ctx, animal, species) {
  if (species.diet.prey.length) {
    if (animal.hunger < species.hungryAt) return false;
    return (animal.hunger >= CARRION.starving && scavenge(ctx, animal)) || hunt(ctx, animal) || scavenge(ctx, animal) || (species.diet.insects === true && forageInsects(ctx, animal, species));
  }
  if (species.diet.insects) return (species.diet.nuts && !species.flies && forageNuts(ctx, animal, species)) || forageInsects(ctx, animal, species) || (species.diet.nuts === true && forageNuts(ctx, animal, species));
  if (species.diet.nuts) return forageNuts(ctx, animal, species);
  if (species.diet.weed) return dabble(ctx, animal, species);
  const { world } = ctx;
  const here = cellAt(world, animal.x, animal.y);
  const kept = animal.hunger < TENDING.starving;
  const edible = (x, y) => { const cell = cellAt(world, x, y); return cell.grass >= GRASS.edibleAt && !(kept && cell.zone === 'rest'); };
  const finishing = animal.state === 'eat' && here.grass > GRASS.roots;
  if (finishing || edible(animal.x, animal.y)) {
    animal.state = 'eat';
    animal.path = [];
    const bite = Math.min(species.biteSize, here.grass);
    here.grass -= bite;
    ctx.report('grazed', bite);
    animal.hunger = clamp(animal.hunger - bite * species.hungerPerGrass);
    animal.energy = clamp(animal.energy + BODY.pauseEnergy);
    return true;
  }
  return animal.hunger >= species.hungryAt && travel(world, animal, 'search_food', edible, species.perception);
}

function wander(ctx, animal, species, nest) {
  const { world, rng } = ctx;
  if (species.swims) return drift(world, animal, species, rng);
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
  const reach = Math.max(2, Math.round((species.diet.prey.length ? 9 : 4) * natureOf(animal).roams));
  const target = { x: animal.x + rng.int(-reach, reach), y: animal.y + rng.int(-reach, reach) };
  // Animals that have strayed too far turn back, and nobody strolls into a
  // rival's territory.
  const range = animal.state === 'idle' ? rangeOf(ctx, animal, nest) : null;
  if (range && distance(animal, range) > range.reach) {
    target.x = animal.x + Math.sign(range.x - animal.x) * rng.int(1, reach);
    target.y = animal.y + Math.sign(range.y - animal.y) * rng.int(1, reach);
  }
  if (isDefended(world, animal, target.x, target.y) && !isDefended(world, animal, animal.x, animal.y)) return undefined;
  // Herds keep out of resting ground.
  if (species.diet.grass && cellAt(world, target.x, target.y)?.zone === 'rest') return undefined;
  if (animal.state === 'idle' && species.flies && cellAt(world, target.x, target.y)) {
    animal.state = 'wander';
    animal.path = [target];
    return fly(animal, target, species.speed);
  }
  if (animal.state === 'idle' && !species.flies && isWalkable(world, target.x, target.y, species.climbs)) {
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
