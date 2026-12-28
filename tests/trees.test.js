import { HOME } from '../js/data/biomes.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../js/core/rng.js';
import { FOREST, TREES } from '../js/data/trees.js';
import { conditionsFor, coverOf, createTree, isAlive, leafage, leavesPath, moistureAt, stageOf, sunlightAt } from '../js/simulation/trees.js';
import { forceWeather } from '../js/simulation/weather.js';
import { generateWorld } from '../js/world/generator.js';
import { isDamp, isWalkable, mainland, terrainChanged } from '../js/world/grid.js';
import { migrate } from '../js/world/migrate.js';
import { isValidWorld } from '../js/world/validate.js';
import { run, worldWith } from './helpers.js';

const at = (world, i) => [i % world.size, Math.floor(i / world.size)];
const living = (world) => world.cells.map((c) => c.tree).filter((t) => isAlive(t) && t.growth > 0);
const mean = (list, read) => list.reduce((a, t) => a + read(t), 0) / list.length;

// An empty meadow with one tree on good ground, away from water and the edges.
function meadow(kind, { age = 0, growth = 0.02, damp = false } = {}) {
  const world = worldWith(8, {});
  world.fish = [];
  for (const cell of world.cells) { cell.tree = null; cell.fungi = 0; }
  terrainChanged(world);
  const i = world.cells.findIndex((c, k) => c.type === 'soil' && isDamp(world, k) === damp && at(world, k).every((v) => v > 6 && v < 34));
  for (const cell of world.cells) if (cell.type === 'soil') Object.assign(cell, { fertility: 0.8, nutrients: 0.8, moisture: 0.9 });
  const tree = createTree(createRng(3), kind, age, growth);
  world.cells[i].tree = tree;
  const [x, y] = at(world, i);
  return { world, tree, cell: world.cells[i], x, y };
}

test('trees pass through every stage, and fast kinds grow first', () => {
  const daysTo = (kind) => {
    const { world, tree } = meadow(kind);
    assert.equal(stageOf(tree), 'sapling');
    let days = 0;
    while (tree.growth < FOREST.mature && days < 400) { run(world, 24); days += 1; }
    assert.equal(stageOf(tree), 'mature');
    return days;
  };
  const birch = daysTo('birch'), oak = daysTo('oak');
  assert.ok(birch < oak * 0.6, `birch ${birch}, oak ${oak}`);
  const { world, tree } = meadow('birch', { age: 0.99, growth: 1 });
  assert.equal(stageOf(tree), 'old');
  run(world, 24 * 6);
  assert.equal(stageOf(tree), 'dead');
  assert.equal(tree.cause, 'age');
});

test('drought wears trees down, and rain brings them back', () => {
  const { world, tree } = meadow('oak', { age: 0.3, growth: 1 });
  world.fireRest = 1000; // No dry lightning on the only tree.
  run(world, 24 * 3);
  const before = tree.health;
  forceWeather(world, 'drought');
  run(world, 24 * 14);
  const parched = tree.health;
  assert.ok(parched < before - 15, `${before} -> ${parched}`);
  forceWeather(world, 'rain');
  run(world, 24 * 2);
  forceWeather(world, 'sunny');
  run(world, 24 * 8);
  assert.ok(tree.health > parched + 8, `${parched} -> ${tree.health}`);
});

test('poor soil, shade and storms hold trees back', () => {
  const grownIn = (change) => {
    const spot = meadow('birch', { growth: 0.1 });
    change(spot);
    run(spot.world, 24 * 10);
    return spot.tree;
  };
  const open = grownIn(() => {});
  const poor = grownIn(({ world }) => { for (const c of world.cells) Object.assign(c, { fertility: 0.1, nutrients: 0.1 }); });
  const shaded = grownIn(({ world, x, y }) => {
    for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [0, 2], [-2, 0], [0, -2], [1, 0], [-1, 0]]) world.cells[(y + dy) * world.size + x + dx].tree = createTree(createRng(5), 'oak', 0.3, 1);
    terrainChanged(world);
    assert.ok(sunlightAt(world, x, y) < 0.5);
  });
  assert.ok(poor.growth < open.growth * 0.8 && poor.health < open.health);
  assert.ok(shaded.growth < open.growth * 0.8 && shaded.health < open.health);
  const battered = meadow('birch', { age: 0.3, growth: 1 }), calm = meadow('birch', { age: 0.3, growth: 1 });
  forceWeather(battered.world, 'storm');
  forceWeather(calm.world, 'rain');
  run(battered.world, 48);
  run(calm.world, 48);
  assert.ok(battered.tree.health < calm.tree.health - 10);
});

test('disease spreads between trees of a kind, and strong trees recover', () => {
  const { world, tree } = meadow('oak', { age: 0.2, growth: 1 });
  tree.disease = 0.4;
  run(world, 24 * 4);
  assert.ok(tree.disease < 0.4);
  const weak = meadow('oak', { age: 0.2, growth: 1 });
  for (const c of weak.world.cells) Object.assign(c, { fertility: 0.1, nutrients: 0.1 });
  weak.tree.disease = 0.4;
  run(weak.world, 24 * 4);
  assert.ok(weak.tree.disease > 0.4);
});

test('dead wood rots away and feeds the soil', () => {
  const { world, tree, cell, x, y } = meadow('oak', { age: 0.5, growth: 1 });
  Object.assign(tree, { dead: 1, cause: 'age' });
  let fed = 0;
  let days = 0;
  while (cell.tree && days < 200) { const { litter } = cell; run(world, 24); fed += Math.max(0, cell.litter - litter); days += 1; }
  assert.ok(days > 10 && days < 120, `${days} days`);
  assert.ok(fed > 0.02 && cell.fungi > 0);
  assert.ok(leavesPath(world, x, y));
  assert.ok(mainland(world).some((p) => p.x === x && p.y === y), 'the way is open again');
});

test('leaves follow the seasons', () => {
  const on = (day) => leafage('oak', { day, hour: 12 });
  assert.equal(on(1), 1);
  assert.equal(on(20), 1);
  assert.ok(on(40) > 0 && on(40) < 1);
  assert.equal(on(50), 0);
  assert.ok(on(62) > 0 && on(62) < 1);
  assert.equal(leafage('pine', { day: 50, hour: 0 }), 1);
});

test('trees drink from the ground, and each kind has its own favourite place', () => {
  const { world, x, y } = meadow('oak', { growth: 1 });
  const beside = moistureAt(world, x + 1, y);
  world.cells[y * world.size + x].tree = null;
  assert.ok(moistureAt(world, x + 1, y) > beside);
  for (const c of world.cells) c.moisture = 0.4;
  const score = (kind) => conditionsFor(world, x, y, kind).score;
  assert.ok(score('pine') > score('oak') && score('oak') > score('willow'));
});

test('a forest renews itself for four years without walling animals in', () => {
  const world = worldWith(12, {});
  const first = new Set(living(world));
  let fewest = 1, most = 0;
  for (let season = 0; season < 16; season++) {
    run(world, 24 * 15);
    fewest = Math.min(fewest, coverOf(world));
    most = Math.max(most, coverOf(world));
  }
  assert.ok(fewest > 0.06 && most < 0.3, `cover ${fewest} to ${most}`);
  assert.ok(living(world).filter((t) => !first.has(t)).length > 40, 'new trees');
  for (const kind of HOME.trees) assert.ok(living(world).some((t) => t.kind === kind), kind);
  assert.ok(mean(living(world), (t) => t.health) > 50);
  // Compared with what is dry now, since the shore moves with the water.
  const open = world.cells.filter((_, i) => isWalkable(world, i % world.size, Math.floor(i / world.size))).length;
  assert.ok(mainland(world).length > open * 0.93, `${mainland(world).length} of ${open}`);
  assert.ok(isValidWorld(structuredClone(world)));
});

test('old saves keep their trees, which start to live', () => {
  const world = generateWorld(8);
  const old = structuredClone(world);
  old.version = 7;
  delete old.forest;
  for (const cell of old.cells) if (cell.tree?.growth < FOREST.blocks) cell.tree = null;
  for (const cell of old.cells) if (cell.tree) cell.tree = { kind: cell.tree.kind === 'pine' ? 'pine' : 'oak', scale: 1, turn: 1 };
  const places = old.cells.map((c) => Boolean(c.tree));
  migrate(old);
  assert.ok(isValidWorld(old));
  assert.deepEqual(old.cells.map((c) => Boolean(c.tree)), places);
  run(old, 48);
  assert.ok(isValidWorld(old));
  old.cells.find((c) => c.tree).tree.health = NaN;
  assert.ok(!isValidWorld(old));
});

test('storms break limbs, which grow back, and blow over weak trees', () => {
  const { world, tree } = meadow('birch', { age: 0.3, growth: 1 });
  forceWeather(world, 'storm');
  run(world, 48);
  const { broken } = tree;
  assert.ok(broken > 0.1 && broken <= 1, `broken ${broken}`);
  forceWeather(world, 'sunny');
  run(world, 24 * 6);
  assert.ok(tree.broken < broken);

  const blown = [], stood = [];
  for (const [age, list] of [[0.88, blown], [0.2, stood]]) {
    const forest = meadow('birch', { age, growth: 1 }).world;
    const all = [];
    for (let y = 6; y < forest.size - 6; y += 4) {
      for (let x = 6; x < forest.size - 6; x += 4) {
        const cell = forest.cells[y * forest.size + x];
        if (cell.type === 'soil') { cell.tree = createTree(createRng(x * 99 + y), 'birch', age, 1); all.push(cell.tree); }
      }
    }
    terrainChanged(forest);
    // One ordinary storm, and the day after it.
    forceWeather(forest, 'storm');
    run(forest, 8);
    forceWeather(forest, 'cloudy');
    run(forest, 20);
    list.push(...all.filter((t) => t.cause === 'storm'));
  }
  assert.ok(blown.length > 0, 'some old trees fell');
  assert.ok(blown.every((t) => t.dead && t.wood <= FOREST.falls));
  assert.equal(stood.length, 0, 'strong trees stand');
});
