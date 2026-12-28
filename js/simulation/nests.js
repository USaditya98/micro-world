import { felt } from '../data/biomes.js';
import { LIFE, NESTS } from '../data/nests.js';
import { SPECIES } from '../data/species.js';
import { cellAt, distance, findPath, isLand, isWalkable, walkableNeighbours } from '../world/grid.js';
import { INSTINCTS } from '../data/instincts.js';
import { approach, fly, travel, walk } from './movement.js';
import { ownNumber } from './traits.js';
import { clamp } from './needs.js';
import { isAdult } from './organism.js';
import { isShelter, isSheltered } from './trees.js';

export const nestOf = (world, animal) => (animal.nest ? world.nests.find((n) => n.id === animal.nest) ?? null : null);
export const isBuilt = (nest) => nest !== null && nest.built >= 1;
const isHome = (nest, animal) => nest !== null && nest.x === animal.x && nest.y === animal.y;

// Asleep, hiding or being fed below ground, where nothing can reach it.
const STAYS = new Set(['rest', 'sleep', 'hide', 'nurse', 'feed_young']);
export function isInside(world, animal) {
  if (!animal.nest || !STAYS.has(animal.state) || !NESTS[animal.speciesId]?.inside) return false;
  const nest = nestOf(world, animal);
  return isBuilt(nest) && isHome(nest, animal);
}

export const isDependent = (animal) => animal.mother !== null && animal.age < SPECIES[animal.speciesId].maturity * LIFE.dependent;
export const isNestling = (animal) => isDependent(animal) && animal.nest !== null && animal.age < SPECIES[animal.speciesId].maturity * LIFE.nestling;

export function isSleepTime(speciesId, hour) {
  const hours = LIFE.sleeps[speciesId];
  return Boolean(hours) && (hours[0] < hours[1] ? hour >= hours[0] && hour < hours[1] : hour >= hours[0] || hour < hours[1]);
}

// Homes empty out, fall in, flood, or go with the tree that held them.
export function updateNests(world) {
  if (!world.nests.length) return;
  const members = new Map();
  for (const o of world.organisms) if (o.alive && o.nest) members.set(o.nest, (members.get(o.nest) ?? 0) + 1);
  world.nests = world.nests.filter((nest) => {
    nest.empty = members.get(nest.id) ? 0 : nest.empty + 1;
    return nest.empty < LIFE.abandoned && (nest.built > 0 || members.get(nest.id)) && suits(world, nest.speciesId, nest.x, nest.y);
  });
  const standing = new Set(world.nests.map((n) => n.id));
  for (const o of world.organisms) if (o.nest && (!o.alive || !standing.has(o.nest))) o.nest = null;
}

function suits(world, speciesId, x, y) {
  const cell = cellAt(world, x, y);
  if (!cell) return false;
  if (NESTS[speciesId].tree) return isShelter(cell.tree);
  return cell.type === 'soil' && isWalkable(world, x, y);
}

// Hunters dig beside a tree or rock. Rabbits only need open soil.
function isGoodSite(world, speciesId, x, y) {
  if (!suits(world, speciesId, x, y)) return false;
  if (NESTS[speciesId].backed) {
    const backed = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
      const cell = cellAt(world, x + dx, y + dy);
      return cell?.type === 'rock' || isShelter(cell?.tree);
    });
    if (!backed) return false;
  }
  return world.nests.every((n) => distance(n, { x, y }) >= (n.speciesId === speciesId ? NESTS[speciesId].apart : 1));
}

function nearestSite(world, animal) {
  if (!SPECIES[animal.speciesId].flies) return findPath(world, animal, (x, y) => isGoodSite(world, animal.speciesId, x, y), 14)?.at(-1) ?? (isGoodSite(world, animal.speciesId, animal.x, animal.y) ? animal : null);
  let best = null, nearest = Infinity;
  world.cells.forEach((cell, i) => {
    if (!isShelter(cell.tree) || !isLand(world, i)) return;
    const at = { x: i % world.size, y: Math.floor(i / world.size) };
    const d = distance(at, animal);
    if (d < nearest && isGoodSite(world, animal.speciesId, at.x, at.y)) { best = at; nearest = d; }
  });
  return best;
}

// Moves towards the animal's home. Returns true once there.
function headHome(world, animal, nest, state, reach = Infinity) {
  if (isHome(nest, animal)) return true;
  if (SPECIES[animal.speciesId].flies) {
    animal.state = state;
    animal.path = [];
    fly(animal, nest, SPECIES[animal.speciesId].speed);
    return false;
  }
  return travel(world, animal, state, (x, y) => x === nest.x && y === nest.y, reach) ? false : null;
}

// Grown animals join a home with room nearby, or start one. Returns true when it
// used the turn.
export function makeHome(ctx, animal) {
  const { world, rng } = ctx;
  const kind = NESTS[animal.speciesId];
  if (!kind || !isAdult(animal)) return false;
  let nest = nestOf(world, animal);
  if (nest) {
    if (isBuilt(nest)) return false;
    const there = headHome(world, animal, nest, 'build');
    if (there === null) { animal.nest = null; return false; }
    if (there) {
      animal.state = 'build';
      animal.path = [];
      nest.built = Math.min(1, nest.built + 1 / kind.hours);
    }
    return true;
  }
  // Looking everywhere is slow, and nobody needs a home this very hour.
  if (rng.next() > 0.12) return false;
  const counts = new Map();
  for (const o of ctx.living) if (o.alive && o.nest) counts.set(o.nest, (counts.get(o.nest) ?? 0) + 1);
  // Families that hold a territory only take in a mate.
  const joins = (n) => {
    if (n.speciesId !== animal.speciesId || distance(n, animal) > kind.range || (counts.get(n.id) ?? 0) >= kind.members) return false;
    return !kind.territory || !ctx.living.some((o) => o.alive && o.nest === n.id && o.sex === animal.sex && isAdult(o));
  };
  nest = world.nests.filter(joins).sort((a, b) => distance(a, animal) - distance(b, animal))[0];
  if (!nest) {
    const site = nearestSite(world, animal);
    if (!site) return false;
    nest = { id: `nest_${world.nextId++}`, speciesId: animal.speciesId, x: site.x, y: site.y, built: 0, empty: 0 };
    world.nests.push(nest);
    ctx.report(`nest:${animal.speciesId}`);
  }
  animal.nest = nest.id;
  return false;
}

// Goes home to sleep if home is close enough. Returns false when it is not.
export function sleepAtHome(ctx, animal, nest) {
  if (!isBuilt(nest) || distance(animal, nest) > LIFE.bedtime) return false;
  return headHome(ctx.world, animal, nest, 'go_home', LIFE.bedtime * 2) === false;
}

// Young stay in or near the nest, are fed by their mother, and later follow her
// about. Returns true when that used the turn.
export function growUp(ctx, animal) {
  if (!isDependent(animal)) return false;
  const { world } = ctx;
  const mother = ctx.byId.get(animal.mother);
  if (!mother?.alive) return false;
  const near = distance(animal, mother);
  if (near <= 1 && (animal.hunger > 15 || animal.thirst > 15)) {
    const meal = Math.min(LIFE.milk, Math.max(animal.hunger, animal.thirst));
    animal.hunger = clamp(animal.hunger - meal);
    animal.thirst = clamp(animal.thirst - meal);
    animal.energy = clamp(animal.energy + 6);
    mother.hunger = clamp(mother.hunger + meal * LIFE.cost);
    animal.state = 'nurse';
    animal.path = [];
    ctx.report('nursed');
    return true;
  }
  // Too hungry to wait any longer.
  if (Math.max(animal.hunger, animal.thirst) > 78) return false;
  const nest = nestOf(world, animal);
  if (isNestling(animal) && isBuilt(nest)) {
    const there = headHome(world, animal, nest, 'go_home', 20);
    if (there === null) return false;
    if (there) { animal.state = 'rest'; animal.path = []; animal.energy = clamp(animal.energy + 6); }
    return true;
  }
  if (near <= 3 && play(ctx, animal, mother)) return true;
  if (near <= 3 || animal.energy < 25) return false;
  animal.state = 'follow';
  approach(world, animal, mother, SPECIES[animal.speciesId].speed, 24);
  return animal.trail.length > 1;
}

// Skips about beside its mother.
function play(ctx, animal, mother) {
  const { world } = ctx;
  if (animal.energy < 50 || animal.hunger > 50 || SPECIES[animal.speciesId].flies || isSleepTime(animal.speciesId, world.clock.hour)) return false;
  if (ownNumber(`${animal.id}:${world.clock.tick}`) >= INSTINCTS.plays) return false;
  const spots = walkableNeighbours(world, animal.x, animal.y, SPECIES[animal.speciesId].climbs).filter((p) => distance(p, mother) <= 3);
  if (!spots.length) return false;
  animal.state = 'play';
  animal.path = [{ ...spots[ctx.rng.int(0, spots.length - 1)] }];
  walk(world, animal, 1);
  return true;
}

// A mother goes back to young that are calling. Returns true when it used the turn.
export function tendYoung(ctx, mother) {
  if (mother.sex !== 'female' || Math.max(mother.hunger, mother.thirst) > 80) return false;
  const young = ctx.young.get(mother.id)?.filter((o) => o.alive && isDependent(o) && Math.max(o.hunger, o.thirst) > LIFE.calls);
  if (!young?.length) return false;
  const nearest = young.sort((a, b) => distance(a, mother) - distance(b, mother))[0];
  mother.state = 'feed_young';
  if (distance(nearest, mother) <= 1) { mother.path = []; return true; }
  approach(ctx.world, mother, nearest, SPECIES[mother.speciesId].speed, 30);
  return mother.trail.length > 1;
}

// Dives into a home close by, rather than being chased across the open.
// Returns true when that was possible.
export function takeCover(ctx, animal, threat) {
  const { world } = ctx;
  const nest = nestOf(world, animal);
  if (!isBuilt(nest) || !NESTS[animal.speciesId].inside) return false;
  if (!isHome(nest, animal)) {
    // Never past the predator to get there.
    if (distance(animal, nest) > LIFE.coverReach || distance(threat, nest) <= distance(animal, nest)) return false;
    const path = findPath(world, animal, (x, y) => x === nest.x && y === nest.y, LIFE.coverReach + 2);
    if (!path) return false;
    animal.state = 'flee';
    animal.path = path;
    walk(world, animal, SPECIES[animal.speciesId].fleeSpeed);
    if (!isHome(nest, animal)) return true;
  }
  animal.state = 'hide';
  animal.path = [];
  animal.wait = LIFE.hides;
  return true;
}

// Drives off a stranger of its own kind and sex. Returns true when it used the turn.
export function guard(ctx, animal, nest) {
  const { territory } = NESTS[animal.speciesId] ?? {};
  if (!territory || !isBuilt(nest) || !isAdult(animal) || animal.energy < 60 || animal.hunger > 60) return false;
  const rival = ctx.predators.find((o) => o.alive && o !== animal && o.speciesId === animal.speciesId && o.sex === animal.sex
    && o.nest !== animal.nest && isAdult(o) && !isInside(ctx.world, o) && distance(o, nest) <= territory && distance(o, animal) <= 5);
  if (!rival) return false;
  animal.state = 'guard';
  if (approach(ctx.world, animal, rival, SPECIES[animal.speciesId].speed, 10)) {
    // Beaten rivals leave tired, on their own next move.
    rival.energy = clamp(rival.energy - 12);
    rival.beatenBy = { x: animal.x, y: animal.y };
    ctx.report('driven');
    return true;
  }
  return animal.trail.length > 1;
}

// Where an animal wanders around: its home, its mother's herd, or nowhere special.
export function rangeOf(ctx, animal, nest) {
  if (nest) return { x: nest.x, y: nest.y, reach: NESTS[animal.speciesId].range };
  if (!SPECIES[animal.speciesId].herds) return null;
  const herd = ctx.living.filter((o) => o.alive && o.speciesId === animal.speciesId && distance(o, animal) <= LIFE.herdReach);
  if (herd.length < 2) return null;
  // The oldest grown female leads, and the rest keep near her.
  const [leader] = herd.filter((o) => o.sex === 'female' && isAdult(o)).sort((a, b) => b.age - a.age);
  if (leader && leader !== animal) return { x: leader.x, y: leader.y, reach: INSTINCTS.herd };
  const mean = (key) => Math.round(herd.reduce((sum, o) => sum + o[key], 0) / herd.length);
  return { x: mean('x'), y: mean('y'), reach: LIFE.herd };
}

// Land that another family of the same kind defends.
export const isDefended = (world, animal, x, y) => {
  const { territory } = NESTS[animal.speciesId] ?? {};
  return Boolean(territory) && world.nests.some((n) => n.speciesId === animal.speciesId && n.id !== animal.nest && isBuilt(n) && distance(n, { x, y }) <= territory / 2);
};

// How many degrees too cold or too hot an animal is, below or above 0.
export function exposure(world, animal) {
  const temperature = felt(world);
  const cold = LIFE.cold[animal.speciesId];
  if (temperature >= cold && temperature <= LIFE.hot) return 0;
  if (isInside(world, animal)) return 0;
  const cover = isSheltered(world, animal.x, animal.y) || isShelter(cellAt(world, animal.x, animal.y)?.tree) ? LIFE.shelter : 0;
  return temperature < cold ? Math.min(0, temperature + cover - cold) : Math.max(0, temperature - cover - LIFE.hot);
}
