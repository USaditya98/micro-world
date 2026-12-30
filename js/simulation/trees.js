import { felt } from '../data/biomes.js';
import { createRng } from '../core/rng.js';
import { CLIMATE, SEASON_DAYS, SEASONS } from '../data/climate.js';
import { RAIN } from '../data/rain.js';
import { SOIL } from '../data/soil.js';
import { FOREST, SHADE, TREES, WIND } from '../data/trees.js';
import { cellAt, index, isDamp, isLand, isWalkable, forestChanged, groundOf } from '../world/grid.js';
import { GROUND } from '../data/ground.js';
import { daylight } from './grass.js';
import { deepOf } from './ground.js';
import { isTrail } from './trails.js';
import { seasonAt } from './calendar.js';
import { fruitSet } from './insects.js';
import { growingWarmth, lightOf, seasonOf, windOf } from './weather.js';

const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));

const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
// Every cell within two steps, with the shade that a tree there would cast.
const SHADERS = [];
for (let dy = -2; dy <= 2; dy++) {
  for (let dx = -2; dx <= 2; dx++) {
    const far = Math.max(Math.abs(dx), Math.abs(dy)), near = Math.min(Math.abs(dx), Math.abs(dy));
    const found = SHADE.find(([a, b]) => a === far && b === near);
    if (found) SHADERS.push([dx, dy, found[2]]);
  }
}

// Average light and warmth over about a day, and how long it has stormed lately.
export const createForest = () => ({ warmth: 0.8, light: 1, storm: 0 });

export const isAlive = (tree) => Boolean(tree) && !tree.dead;
export const heightOf = (tree) => TREES[tree.kind].height * tree.build * (0.06 + 0.94 * tree.growth);
export const isShelter = (tree) => Boolean(tree) && tree.growth >= FOREST.shelter && tree.wood > FOREST.falls;

export function stageOf(tree) {
  if (tree.dead) return 'dead';
  if (tree.growth === 0) return 'seed';
  if (tree.growth < FOREST.young) return 'sapling';
  if (tree.age >= tree.lifespan * FOREST.oldFrom) return 'old';
  return tree.growth < FOREST.mature ? 'young' : 'mature';
}

// How much of its leaves a kind of tree carries on this day, from 0 to 1.
export function leafage(kind, clock) {
  if (TREES[kind].evergreen) return 1;
  const { count, index, into } = seasonAt(clock, clock.day, clock.hour);
  const season = SEASONS[index].id;
  // A new world starts in full leaf.
  if (season === 'spring') return count <= 0 ? 1 : clamp(into / 5);
  if (season === 'autumn') return clamp((SEASON_DAYS - into) / 9);
  return season === 'winter' ? 0 : 1;
}

// Sunlight reaching a cell at some height above it: 1 in the open, less among
// taller trees.
export function sunlightAt(world, x, y, height = 0) {
  let shade = 0;
  for (const [dx, dy, weight] of SHADERS) {
    const near = cellAt(world, x + dx, y + dy)?.tree;
    if (!isAlive(near)) continue;
    const above = clamp((heightOf(near) - height) / 2);
    shade += weight * above * TREES[near.kind].shade * (0.4 + (0.6 * near.health) / 100);
  }
  return clamp(1 - shade, 0.08);
}

// Water in the ground at a cell, after the trees beside it have had their share. reach: how far down
// the roots go, from 0 for a seedling to 1 for a grown tree, which finds groundwater in a drought.
export function moistureAt(world, x, y, reach = 0) {
  const i = index(world, x, y);
  const { water } = world.weather;
  let taken = 0;
  for (const [dx, dy] of AROUND) {
    const near = cellAt(world, x + dx, y + dy)?.tree;
    if (isAlive(near)) taken += near.growth * FOREST.thirst;
  }
  const deep = reach ? reach * deepOf(world, i) * GROUND.roots * clamp(1 - water / GROUND.dryBelow) : 0;
  return clamp(deep + world.cells[i].moisture * (isDamp(world, i) ? Math.max(water, CLIMATE.dampWater) + 0.15 : water) + world.cells[i].soak * RAIN.holds - taken);
}

// How well a place suits a kind of tree, and what holds it back most.
export function conditionsFor(world, x, y, kind, height = 0) {
  const needs = TREES[kind];
  const light = clamp((sunlightAt(world, x, y, height) * (0.55 + 0.45 * world.forest.light)) / needs.light);
  const water = clamp(moistureAt(world, x, y, clamp(height / needs.height)) / needs.water);
  const soil = clamp(cellAt(world, x, y).nutrients / needs.soil);
  const least = Math.min(light, water, soil);
  return { light, water, soil, score: least * 0.65 + ((light + water + soil) / 3) * 0.35, lacks: least === light ? 'light' : least === water ? 'water' : 'soil' };
}

// share is how far through its life the tree starts, from 0 to 1.
export function createTree(rng, kind, share = 0, growth = 0) {
  const lifespan = Math.round(TREES[kind].lifespan * (0.75 + rng.next() * 0.5));
  return {
    kind,
    turn: rng.next() * Math.PI * 2,
    // Some trees are naturally a little larger than others.
    build: 0.88 + rng.next() * 0.24,
    age: Math.round(lifespan * share),
    lifespan,
    growth,
    grew: 0,
    health: 85,
    disease: 0,
    // Share of its limbs that storms have torn off.
    broken: 0,
    dead: 0,
    cause: null,
    wood: 1,
  };
}

// A forest that has stood for years, with trees of every age.
export function grownTree(rng, kind) {
  const share = rng.next() * 0.85;
  const days = (share * TREES[kind].lifespan) / 24;
  return createTree(rng, kind, share, clamp(days / (TREES[kind].matureDays * 2), 0.12));
}

// Whether animals could still walk around this cell if it were blocked. Trees
// never close a path, so no animal is ever walled in.
export function leavesPath(world, x, y) {
  const ring = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]].map(([dx, dy]) => isWalkable(world, x + dx, y + dy));
  let runs = 0;
  // Counts separate stretches of open ground that touch a side of the cell.
  for (let k = 0; k < 8; k += 2) {
    if (!ring[k]) continue;
    const joined = ring[(k + 1) % 8] && ring[(k + 2) % 8];
    if (!joined) runs += 1;
  }
  return runs <= 1;
}

export function fellTree(world, tree, cause, report) {
  tree.dead = 1;
  tree.cause = cause;
  tree.grew = 0;
  report(`treeDeath:${cause}`);
  // The crash scares animals nearby.
  if (cause === 'lightning' || cause === 'storm') {
    const at = world.cells.findIndex((cell) => cell.tree === tree);
    if (at >= 0) world.noise = { x: at % world.size, y: Math.floor(at / world.size), tick: world.clock.tick };
  }
}

// Takes nutrients from the soil around a tree, or gives them back.
function exchange(world, x, y, amount) {
  const soil = [[0, 0], ...AROUND].map(([dx, dy]) => cellAt(world, x + dx, y + dy)).filter((cell) => cell?.type === 'soil');
  for (const cell of soil) cell.nutrients = clamp(cell.nutrients - amount / soil.length, 0, SOIL.maxNutrients);
}

function sprout(world, cell, x, y, tree, rng, report) {
  // Few seed eaters come to burnt ground.
  if (rng.next() < FOREST.seedLoss * (cell.ash ? 0.3 : 1)) { cell.tree = null; return; }
  if (world.forest.warmth < 0.6 || tree.age < FOREST.sproutDays * 24) return;
  if (conditionsFor(world, x, y, tree.kind).score < FOREST.seedNeeds * 0.8) return;
  tree.growth = 0.02;
  report(`sprout:${tree.kind}`);
}

function grow(world, x, y, tree, rng, report, occupied) {
  const species = TREES[tree.kind];
  const { forest, clock } = world;
  const height = heightOf(tree);
  const { score } = conditionsFor(world, x, y, tree.kind, height);
  const lived = tree.age / tree.lifespan;
  const ageing = 1 - clamp((lived - FOREST.oldFrom) / (1 - FOREST.oldFrom)) * 0.45;

  // Health drifts towards what the place, its age and any disease allow.
  const natural = 100 * score * ageing * (1 - tree.disease * 0.75);
  tree.health += (natural - tree.health) * (natural < tree.health ? FOREST.decline : FOREST.recovery);
  const battered = forest.storm * FOREST.stormDamage * species.frailty * (tree.growth * 0.8 + 0.2);
  tree.health = clamp(tree.health - battered, 0, 100);
  // Storms break off twigs and branches, which grow back slowly.
  tree.broken = clamp((tree.broken ?? 0) + battered * FOREST.breaking - FOREST.regrowth * score * forest.warmth);
  cellAt(world, x, y).litter += battered * 0.0015 * tree.growth;

  if (tree.disease > 0) {
    tree.disease = clamp(tree.disease + FOREST.diseaseGrowth - FOREST.resistance * score);
  } else {
    let risk = FOREST.disease + FOREST.weakDisease * clamp(0.5 - tree.health / 100) * 2;
    for (const [dx, dy] of AROUND) {
      const near = cellAt(world, x + dx, y + dy)?.tree;
      if (isAlive(near) && near.kind === tree.kind) risk += near.disease * FOREST.contagion;
    }
    if (rng.next() < risk) { tree.disease = FOREST.diseaseStart; report('treeSick'); }
  }

  const shaky = tree.health < FOREST.weak || lived > FOREST.oldFrom;
  if (shaky && forest.storm >= 2 && tree.growth >= FOREST.mature && rng.next() < FOREST.blownDown * species.frailty) {
    // It lies on the ground at once, instead of standing dead first.
    tree.wood = FOREST.falls;
    return fellTree(world, tree, 'storm', report);
  }
  if (tree.age >= tree.lifespan) return fellTree(world, tree, 'age', report);
  if (tree.health < FOREST.dying && rng.next() < FOREST.dyingChance * (1 - tree.health / FOREST.dying) + 0.02) {
    const { lacks } = conditionsFor(world, x, y, tree.kind, height);
    return fellTree(world, tree, tree.disease > 0.3 ? 'disease' : lacks, report);
  }

  const active = species.evergreen ? 0.35 + 0.65 * leafage('oak', clock) : leafage(tree.kind, clock);
  let growth = Math.min(1 - tree.growth, (forest.warmth * active * score * (tree.health / 100) * (0.6 + tree.disease * -0.4)) / species.matureDays * 1.6);
  if (tree.growth < FOREST.blocks && tree.growth + growth >= FOREST.blocks) {
    // It waits while an animal stands there, and is trampled where a path runs.
    if (occupied(x, y)) growth = 0;
    else if (!leavesPath(world, x, y)) return fellTree(world, tree, 'trampled', report);
    else world.forestChanged = true;
  }
  tree.grew = growth;
  tree.growth += growth;
  report('treeGrown', growth);
  exchange(world, x, y, growth * FOREST.wood);
  return undefined;
}

// Dead trees stand bare, then fall, and rot into the soil.
function rot(world, cell, tree) {
  tree.dead += 24;
  const warmth = clamp(felt(world) / 18, 0.25, 1.2);
  const lost = tree.wood * FOREST.decay * warmth * (0.7 + cell.fungi) * (tree.growth < FOREST.young ? 4 : 1);
  tree.wood -= lost;
  cell.litter += lost * tree.growth * FOREST.wood;
  if (tree.wood > FOREST.gone) return;
  cell.litter += tree.wood * tree.growth * FOREST.wood;
  if (tree.growth >= FOREST.blocks) world.forestChanged = true;
  cell.tree = null;
}

function scatterSeed(world, x, y, tree, rng, cover) {
  const { reach, drift } = TREES[tree.kind];
  const angle = rng.next() * Math.PI * 2;
  const away = 1 + rng.next() * reach;
  const blown = drift * reach * windOf(world.weather);
  const to = { x: Math.round(x + Math.cos(angle) * away + WIND.x * blown), y: Math.round(y + Math.sin(angle) * away + WIND.y * blown) };
  const cell = cellAt(world, to.x, to.y);
  // The fuller the forest, the fewer seeds find a place.
  if (cell?.type !== 'soil' || cell.tree || cell.built || rng.next() < cover / FOREST.mostCover || cell.zone === 'meadow') return;
  if (isTrail(world, index(world, to.x, to.y)) || !leavesPath(world, to.x, to.y) || conditionsFor(world, to.x, to.y, tree.kind).score < FOREST.seedNeeds) return;
  cell.tree = createTree(rng, tree.kind);
}

// Leaves fall in autumn. Pines shed a few needles all year round.
function shed(world, cell, tree) {
  const { leafFall, evergreen } = TREES[tree.kind];
  if (evergreen || seasonOf(world.clock.day, world).id === 'autumn') cell.litter += leafFall * 24 * tree.growth * (tree.health / 100);
}

// One of the tallest grown trees that suit, or null.
export function tallestTree(world, chance, suits = () => true) {
  let tallest = null, most = 0;
  world.cells.forEach((cell, i) => {
    if (!isAlive(cell.tree) || cell.tree.growth < FOREST.mature || !isLand(world, i) || !suits(i)) return;
    const reach = (cell.elevation + heightOf(cell.tree)) * (0.6 + 0.4 * chance.next());
    if (reach > most) { most = reach; tallest = i; }
  });
  return tallest;
}

// Lightning strikes one of the tallest trees now and then. The choice comes from the hour
// itself, so that it changes nothing else that is left to chance.
function strike(world, report) {
  const { clock, cells, seed } = world;
  const chance = createRng(((seed ?? 0) * 31 + clock.day * 24 + clock.hour) >>> 0);
  chance.next();
  const roll = chance.next();
  if (roll >= FOREST.struck) return;
  let tallest = null, most = 0, standing = 0;
  cells.forEach((cell, i) => {
    if (!isAlive(cell.tree) || cell.tree.growth < FOREST.mature || !isLand(world, i)) return;
    standing += 1;
    const reach = (cell.elevation + heightOf(cell.tree)) * (0.6 + 0.4 * chance.next());
    if (reach > most) { most = reach; tallest = cell.tree; }
  });
  if (tallest && roll < FOREST.struck * Math.min(1, standing / FOREST.strikeForest)) fellTree(world, tallest, 'lightning', report);
}

// Every tree lives through one day at a time. The days are spread over the hours,
// so a large forest costs little in any single hour.
export function updateTrees(world, rng, report = () => {}) {
  const { forest, weather, clock, cells, size } = world;
  forest.warmth += (growingWarmth(felt(world)) - forest.warmth) / 24;
  // Compared with a whole day of clear sky.
  forest.light += (daylight(clock.hour) * lightOf(weather) * Math.PI - forest.light) / 24;
  forest.storm = clamp(forest.storm * (23 / 24) + (weather.type === 'storm' ? 1 : 0), 0, 24);

  if (weather.type === 'storm' && weather.rain > 0.5) strike(world, report);
  const season = seasonOf(clock.day, world).id;
  let cover = null;
  let standing = null;
  const occupied = (x, y) => {
    // Bodies count too, or a tree would grow over them.
    standing ??= new Set(world.organisms.map((o) => index(world, o.x, o.y)));
    return standing.has(index(world, x, y));
  };
  for (let i = clock.hour; i < cells.length; i += 24) {
    const cell = cells[i];
    const { tree } = cell;
    if (!tree || !isLand(world, i)) continue;
    const x = i % size, y = Math.floor(i / size);
    if (tree.dead) { rot(world, cell, tree); continue; }
    tree.age += 24;
    if (tree.growth === 0) { sprout(world, cell, x, y, tree, rng, report); continue; }
    grow(world, x, y, tree, rng, report, occupied);
    if (tree.dead) continue;
    shed(world, cell, tree);
    // Trees from before there were squirrels count as full.
    if (tree.growth >= FOREST.shelter) tree.nuts = clamp((tree.nuts ?? 1) + FOREST.nuts[season] * (TREES[tree.kind].fruit?.[season] ?? 1) * (tree.health / 100) * fruitSet(world, i, tree.kind));
    const { seeds, seedSeason } = TREES[tree.kind];
    if (season === seedSeason && tree.growth >= FOREST.mature && tree.health > 45 && rng.next() < seeds * fruitSet(world, i, tree.kind)) {
      cover ??= coverOf(world);
      scatterSeed(world, x, y, tree, rng, cover);
    }
  }
  if (world.forestChanged) forestChanged(world);
  delete world.forestChanged;
}

// Share of the soil that has a living tree on it.
export function coverOf(world) {
  let soil = 0, trees = 0;
  const { land } = groundOf(world);
  world.cells.forEach((cell, i) => {
    if (cell.type !== 'soil' || !land[i]) return;
    soil += 1;
    if (isAlive(cell.tree)) trees += 1;
  });
  return soil ? trees / soil : 0;
}

// Grass is thin under a tree, and comes back once the tree is gone.
export const grassRoom = ({ grassMax, tree }) => (isAlive(tree) ? grassMax * (1 - 0.6 * tree.growth) : grassMax);

// Whether a living creature here has a tree beside it for cover.
export function isSheltered(world, x, y) {
  return AROUND.some(([dx, dy]) => isShelter(cellAt(world, x + dx, y + dy)?.tree)) || isShelter(cellAt(world, x, y)?.tree);
}
