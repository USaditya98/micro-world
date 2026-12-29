import assert from 'node:assert/strict';
import test from 'node:test';
import { BIOMES } from '../js/data/biomes.js';
import { VISITED } from '../js/data/insects.js';
import { TREES } from '../js/data/trees.js';
import { tick } from '../js/simulation/engine.js';
import { bloomNow, busyNow, fruitSet, insectCensus, patchAt, pickInsects, insectsAt } from '../js/simulation/insects.js';
import { createEditor } from '../js/world/editor.js';
import { generateEmpty, generateLevels, generateWorld } from '../js/world/generator.js';
import { isValidWorld } from '../js/world/validate.js';

const days = (world, n) => { for (let i = 0; i < n * 24; i++) tick(world); return world; };

test('every tree that needs insects exists', () => {
  for (const kind of VISITED) assert.ok(TREES[kind], kind);
});

test('a new land has flowers in drifts, and insects among them', () => {
  for (const biome of [null, ...Object.keys(BIOMES)]) {
    const world = generateWorld(11, 'Test', 60, biome), { share, crawlers } = insectCensus(world);
    assert.ok(share > 0.15 && share < 0.8, `${biome} ${share}`);
    assert.ok(crawlers > 0.1, `${biome} ${crawlers}`);
    assert.ok(world.cells.every((c) => !c.flowers || c.type === 'soil'));
    assert.ok(isValidWorld(world));
  }
});

test('flowers and insects follow the year', () => {
  const world = generateWorld(5);
  days(world, 25);
  const summer = insectCensus(world);
  days(world, 30);
  const winter = insectCensus(world);
  assert.ok(summer.bees > 0.3 && summer.visits > 0.3, JSON.stringify(summer));
  assert.equal(winter.open, 0);
  assert.ok(winter.visits < 0.05 && winter.bees < summer.bees * 0.8, JSON.stringify(winter));
  // They sleep through the winter, rather than all die.
  assert.ok(winter.bees > 0.08 && winter.share > 0.15);
  assert.ok(isValidWorld(JSON.parse(JSON.stringify(world))));
});

test('insects rest at night, in rain and in the cold', () => {
  const world = generateWorld(5);
  Object.assign(world.weather, { temperature: 20, rain: 0 });
  world.clock.hour = 12;
  assert.ok(busyNow(world, 'bees') > 0.9);
  world.weather.rain = 0.5;
  assert.equal(busyNow(world, 'bees'), 0);
  Object.assign(world.weather, { temperature: 2, rain: 0 });
  assert.equal(busyNow(world, 'bees'), 0);
  world.weather.temperature = 20;
  world.clock.hour = 1;
  assert.equal(busyNow(world, 'bees'), 0);
});

test('without visits, trees that need them set less fruit, and the others do not mind', () => {
  const world = generateWorld(5);
  world.insects.visits.fill(0);
  assert.ok(fruitSet(world, 0, 'maple') < 0.7);
  assert.equal(fruitSet(world, 0, 'oak'), 1);
  world.insects.visits.fill(0.8);
  assert.ok(fruitSet(world, 0, 'maple') > 1);
  // Old saves have none until their first hour.
  delete world.insects;
  assert.equal(fruitSet(world, 0, 'maple'), 1);
});

test('meals take insects from a patch, which recovers', () => {
  const world = days(generateWorld(5), 12);
  const at = world.insects.crawlers.indexOf(Math.max(...world.insects.crawlers));
  const wide = Math.ceil(world.size / 5), x = (at % wide) * 5, y = Math.floor(at / wide) * 5;
  assert.equal(patchAt(world, x, y), at);
  const before = insectsAt(world, x, y);
  for (let i = 0; i < 20; i++) pickInsects(world, x, y);
  const eaten = insectsAt(world, x, y);
  assert.ok(eaten < before - 0.3);
  world.organisms = [];
  days(world, 6);
  assert.ok(insectsAt(world, x, y) > eaten + 0.1);
});

test('a save from before there were insects gets them', () => {
  const world = generateWorld(5);
  delete world.insects;
  for (const cell of world.cells) delete cell.flowers;
  assert.ok(isValidWorld(world));
  tick(world);
  assert.ok(insectCensus(world).share > 0.15);
  world.insects.bees.pop();
  assert.equal(isValidWorld(world), false);
});

test('free play starts without flowers, and sown ones bring insects', () => {
  const world = generateEmpty(9);
  assert.equal(insectCensus(world).flowering, 0);
  const editor = createEditor(world);
  const cells = world.cells.map((c, i) => ({ c, x: i % world.size, y: Math.floor(i / world.size) })).filter(({ c }) => c.grassMax > 0.5).slice(0, 220);
  editor.begin();
  assert.equal(editor.paint('flowers', cells), null);
  assert.ok(editor.commit());
  assert.equal(insectCensus(world).flowering, cells.length);
  editor.undo();
  assert.equal(insectCensus(world).flowering, 0);
  editor.redo();
  days(world, 14);
  const { flowering, bees } = insectCensus(world);
  assert.ok(flowering > cells.length * 0.6, String(flowering));
  assert.ok(bees > 0.02, String(bees));
  const rock = world.cells.findIndex((c) => !c.grassMax);
  editor.begin();
  assert.equal(typeof editor.paint('flowers', [{ x: rock % world.size, y: Math.floor(rock / world.size) }]), 'string');
});

test('levels only have flowers on land that has joined', () => {
  const world = generateLevels(3), { x, y } = world.levels;
  const outside = world.cells.filter((c, i) => c.flowers && (i % world.size < x || Math.floor(i / world.size) < y));
  assert.equal(outside.length, 0);
  assert.ok(world.cells.some((c) => c.flowers));
  assert.ok(bloomNow(world) > 0.5);
});
