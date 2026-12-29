import { createRng } from '../core/rng.js';
import { FIRE } from '../data/fire.js';
import { SOIL } from '../data/soil.js';
import { SPECIES } from '../data/species.js';
import { FOREST, TREES, WIND } from '../data/trees.js';
import { cellAt, distance, groundOf, index, inside } from '../world/grid.js';
import { flee } from './hunting.js';
import { fly } from './movement.js';
import { die } from './needs.js';
import { isInside, takeCover } from './nests.js';
import { conditionsFor, createTree, fellTree, isAlive, leavesPath, tallestTree } from './trees.js';
import { windOf } from './weather.js';

// world.fire is there only while something burns: cells lists [place, hours left].
// Burnt cells carry ash, which fades from 1 to nothing. All chance comes from the
// hour itself, so that a land without fire lives exactly as it would have.

const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

function chanceNow({ seed, clock }) {
  const rng = createRng(((seed ?? 0) * 131 + clock.tick * 7 + 5) >>> 0);
  rng.next();
  return rng;
}

// How ready the land is to burn, from 0 to 1.
export function fireRisk({ weather }) {
  if (weather.rain > 0.05 || weather.snow > 0.02) return 0;
  return clamp((FIRE.dryBelow - weather.water) / FIRE.drySpan) * clamp((weather.temperature - FIRE.warmFrom) / FIRE.warmSpan) * (1 - weather.wet);
}

// How well a cell burns. Water, rock, sand and burnt ground stop a fire.
export function fuelOf(world, i) {
  const cell = world.cells[i];
  const { land, damp } = groundOf(world);
  if (cell?.type !== 'soil' || !land[i] || cell.ash > 0 || cell.puddle > 0.05) return 0;
  const { tree } = cell;
  let fuel = cell.grass * 0.6 + Math.min(0.2, cell.litter);
  if (tree?.growth > 0) fuel += tree.dead ? 0.6 * tree.wood : tree.growth * (TREES[tree.kind].evergreen ? 0.75 : 0.45);
  return Math.min(1.2, fuel) * clamp(1.3 - cell.moisture * 0.7, 0.3) * (damp[i] ? FIRE.damp : 1);
}

function ignite(world, i) {
  const { tree } = world.cells[i];
  world.fire.cells.push([i, tree?.growth >= FOREST.young ? FIRE.treeHours : FIRE.grassHours]);
  world.fire.burnt += 1;
}

export function startFire(world, i, report = () => {}) {
  if (world.fire || !fuelOf(world, i)) return false;
  const land = groundOf(world).land.reduce((sum, own) => sum + own, 0);
  const size = chanceNow(world).int(FIRE.smallest, FIRE.largest);
  world.fire = { cells: [], burnt: 0, limit: Math.min(size, Math.ceil(land * FIRE.share)) };
  ignite(world, i);
  report('fireStart');
  if (world.levels?.care) world.levels.care.news = { type: 'fire', id: null, day: world.clock.day };
  return true;
}

// Lightning from a sky without rain strikes a tall tree, or else the driest grass.
function strikeDry(world, report) {
  const risk = fireRisk(world);
  if (risk <= 0 || world.clock.day < (world.fireRest ?? 0)) return;
  const rng = chanceNow(world);
  if (rng.next() >= FIRE.strike * risk * (world.weather.type === 'storm' ? FIRE.stormy : 1)) return;
  let at = tallestTree(world, rng, (i) => fuelOf(world, i) > 0.25);
  if (at !== null) fellTree(world, world.cells[at].tree, 'lightning', report);
  else {
    let most = 0.2;
    for (let tries = 0; tries < 60; tries++) {
      const i = rng.int(0, world.cells.length - 1), fuel = fuelOf(world, i);
      if (fuel > most) { most = fuel; at = i; }
    }
  }
  if (at !== null) startFire(world, at, report);
}

// Cones and pods open in the heat and drop their seeds on the ash.
function dropSeed(world, x, y, kind, rng) {
  if (rng.next() >= (TREES[kind].evergreen ? FIRE.cones : FIRE.seeds)) return;
  const to = { x: x + rng.int(-FIRE.seedReach, FIRE.seedReach), y: y + rng.int(-FIRE.seedReach, FIRE.seedReach) };
  const cell = cellAt(world, to.x, to.y);
  if (cell?.type !== 'soil' || cell.tree || !leavesPath(world, to.x, to.y)) return;
  if (conditionsFor(world, to.x, to.y, kind).score >= FOREST.seedNeeds) cell.tree = createTree(rng, kind);
}

// What burned becomes ash, and most of its nutrients are free at once.
function burnOut(world, i, rng, report) {
  const cell = world.cells[i], { tree } = cell;
  const x = i % world.size, y = Math.floor(i / world.size);
  let food = cell.litter + cell.grass * 0.95 * SOIL.uptake;
  cell.grass *= 0.05;
  if (cell.flowers) cell.flowers *= 0.25;
  if (tree?.growth > 0) {
    const grown = tree.growth >= FOREST.mature;
    if (isAlive(tree) && grown && rng.next() >= FIRE.kills) {
      tree.health = Math.max(FOREST.dying, tree.health - FIRE.hurt);
      tree.broken = clamp((tree.broken ?? 0) + 0.35);
    } else if (tree.growth < FOREST.young) {
      food += tree.wood * tree.growth * FOREST.wood;
      if (!tree.dead) report('treeDeath:fire');
      cell.tree = null;
    } else {
      const { kind } = tree;
      if (isAlive(tree)) fellTree(world, tree, 'fire', report);
      food += tree.wood * FIRE.woodAsh * tree.growth * FOREST.wood;
      tree.wood *= 1 - FIRE.woodAsh;
      if (grown) dropSeed(world, x, y, kind, rng);
    }
  }
  const freed = Math.min(food * FIRE.ash, Math.max(0, SOIL.maxNutrients - cell.nutrients));
  cell.nutrients += freed;
  cell.litter = food - freed;
  cell.fungi *= 0.3;
  cell.ash = 1;
  report('burnt');
}

function spread(world, rng) {
  const { fire, size } = world;
  const burning = new Set(fire.cells.map(([i]) => i));
  const ready = world.weather.rain > 0.05 ? 0 : FIRE.night + (1 - FIRE.night) * fireRisk(world);
  const wind = windOf(world.weather);
  for (const [i] of [...fire.cells]) {
    const x = i % size, y = Math.floor(i / size);
    for (const [dx, dy] of AROUND) {
      if (!inside(world, x + dx, y + dy)) continue;
      const to = index(world, x + dx, y + dy);
      if (burning.has(to)) continue;
      const far = Math.hypot(dx, dy);
      const blown = 1 + wind * ((dx * WIND.x + dy * WIND.y) / far);
      if (rng.next() >= (FIRE.spread * ready * fuelOf(world, to) * blown * (1 - fire.burnt / fire.limit)) / far) continue;
      ignite(world, to);
      burning.add(to);
    }
  }
}

function scorch(ctx) {
  const { world } = ctx;
  const near = new Map();
  for (const [i] of world.fire.cells) {
    const x = i % world.size, y = Math.floor(i / world.size);
    for (const [dx, dy] of AROUND) near.set(`${x + dx},${y + dy}`, near.get(`${x + dx},${y + dy}`) ?? FIRE.scorches);
    near.set(`${x},${y}`, FIRE.burns);
  }
  for (const animal of ctx.living) {
    const pain = near.get(`${animal.x},${animal.y}`);
    if (!animal.alive || !pain || isInside(world, animal)) continue;
    animal.health = clamp(animal.health - pain, 0, 100);
    if (animal.health > 0) continue;
    die(ctx, animal, 'fire');
    ctx.population[animal.speciesId] -= 1;
  }
}

// Puts out what burns at some places. Returns how many flames went out.
export function putOut(world, places) {
  if (!world.fire) return 0;
  const wet = new Set(places.map(({ x, y }) => index(world, x, y)));
  const before = world.fire.cells.length;
  world.fire.cells = world.fire.cells.filter(([i]) => !wet.has(i));
  const out = before - world.fire.cells.length;
  if (!world.fire.cells.length) endFire(world);
  return out;
}

function endFire(world) {
  delete world.fire;
  world.fireRest = world.clock.day + FIRE.rest;
}

export function updateFire(ctx) {
  const { world, report } = ctx;
  if (world.ashy) {
    let left = false;
    for (const cell of world.cells) {
      if (!cell.ash) continue;
      cell.ash -= 1 / (FIRE.ashDays * 24);
      if (cell.ash <= 0) delete cell.ash; else left = true;
    }
    if (!left && !world.fire) delete world.ashy;
  }
  if (!world.fire) strikeDry(world, report);
  if (!world.fire) return;
  world.ashy = true;
  const rng = chanceNow(world);
  spread(world, rng);
  scorch(ctx);
  const raining = world.weather.rain > FIRE.rain;
  world.fire.cells = world.fire.cells.filter((flame) => {
    const [i] = flame;
    if (world.cells[i].type !== 'soil') return false;
    if (raining && rng.next() < FIRE.putOut) return false;
    flame[1] -= 1;
    if (flame[1] > 0) return true;
    burnOut(world, i, rng, report);
    return false;
  });
  if (!world.fire.cells.length) endFire(world);
}

// Runs, flies or goes to ground when flames are near. Returns true when it did.
export function escapeFire(ctx, animal) {
  const { world } = ctx;
  if (!world.fire) return false;
  let nearest = null;
  for (const [i] of world.fire.cells) {
    const place = { x: i % world.size, y: Math.floor(i / world.size) };
    const d = distance(animal, place);
    if (d <= FIRE.seen && (!nearest || d < distance(animal, nearest))) nearest = place;
  }
  if (!nearest) return false;
  const species = SPECIES[animal.speciesId];
  if (species.flies && !species.swims) {
    animal.state = 'flee';
    animal.path = [];
    let best = null, most = distance(animal, nearest);
    for (const [dx, dy] of AROUND) {
      const to = { x: animal.x + dx * 4, y: animal.y + dy * 4 };
      const d = Math.hypot(to.x - nearest.x, to.y - nearest.y);
      if (inside(world, to.x, to.y) && d > most) { most = d; best = to; }
    }
    if (best) fly(animal, best, species.fleeSpeed ?? species.speed);
    return true;
  }
  if (takeCover(ctx, animal, nearest)) return true;
  flee(ctx, animal, nearest);
  return true;
}
