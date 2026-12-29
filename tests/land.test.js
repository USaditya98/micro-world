import { HOME } from '../js/data/biomes.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAND } from '../js/data/land.js';
import { EXPANSIONS, LEVELS } from '../js/data/levels.js';
import { SPECIES } from '../js/data/species.js';
import { TREES } from '../js/data/trees.js';
import { hunt } from '../js/simulation/hunting.js';
import { createTracks, surveyWorld } from '../js/simulation/survey.js';
import { isAlive, isSheltered } from '../js/simulation/trees.js';
import { generateWorld } from '../js/world/generator.js';
import { cellAt, findPath, index, isRiver, isWalkable, isWet, mainland } from '../js/world/grid.js';
import { migrate } from '../js/world/migrate.js';
import { isValidWorld } from '../js/world/validate.js';
import { alive, run } from './helpers.js';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

test('new worlds have snowy peaks, open grassland and a river with waterfalls', () => {
  for (const seed of SEEDS) {
    const world = generateWorld(seed);
    assert.ok(Math.max(...world.heights) > LAND.snowLine, `peaks in ${seed}`);
    assert.ok(world.river.length > 20, `river in ${seed}`);
    let falls = 0;
    for (let k = 1; k < world.river.length; k++) {
      const drop = world.river[k - 1][2] - world.river[k][2];
      assert.ok(drop >= -1e-6, 'water never runs uphill');
      if (drop > 0.7) falls += 1;
    }
    assert.ok(falls >= 1, `falls in ${seed}`);
    assert.ok(world.cells.some(isRiver));
  }
});

test('every kind of tree grows somewhere, each where it belongs', () => {
  const height = {}, moisture = {};
  for (const seed of SEEDS) {
    for (const cell of generateWorld(seed).cells) {
      if (!isAlive(cell.tree)) continue;
      (height[cell.tree.kind] ??= []).push(cell.elevation);
      (moisture[cell.tree.kind] ??= []).push(cell.moisture);
    }
  }
  const mean = (list) => list.reduce((a, b) => a + b) / list.length;
  for (const kind of HOME.trees) assert.ok(height[kind]?.length > 5, kind);
  assert.ok(mean(height.larch) > mean(height.maple) + 1);
  assert.ok(mean(moisture.alder) > mean(moisture.pine));
});

test('goats climb rock that stops other animals', () => {
  const world = generateWorld(3);
  const rock = world.cells.findIndex((c, i) => c.type === 'rock' && mainland(world).some((p) => Math.abs(p.x - (i % 60)) + Math.abs(p.y - Math.floor(i / 60)) === 1));
  const [x, y] = [rock % world.size, Math.floor(rock / world.size)];
  assert.equal(isWalkable(world, x, y), false);
  assert.equal(isWalkable(world, x, y, true), true);
  const beside = mainland(world).find((p) => Math.abs(p.x - x) + Math.abs(p.y - y) === 1);
  const goal = (i, j) => i === x && j === y;
  assert.ok(findPath(world, { ...beside, speciesId: 'goat' }, goal));
  assert.equal(findPath(world, { ...beside, speciesId: 'deer' }, goal), null);
});

test('squirrels by a tree and ducks on the water are out of reach of hunters on foot', () => {
  const world = generateWorld(4);
  const [squirrel] = alive(world, 'squirrel'), [duck] = alive(world, 'duck');
  const wolf = alive(world, 'wolf')[0];
  const { prey } = SPECIES.wolf.diet;
  prey.push('squirrel', 'duck');
  try {
    const seen = (animal) => {
      const ctx = { world, living: [animal], kin: { [animal.speciesId]: [animal] }, quarry: {}, rng: { next: () => 1, int: () => 0 }, population: {}, record() {} };
      Object.assign(wolf, { x: animal.x, y: animal.y, path: [], state: 'idle' });
      return hunt(ctx, wolf);
    };
    const spot = (wanted) => mainland(world).find((p) => isSheltered(world, p.x, p.y) === wanted && cellAt(world, p.x, p.y).grass < 0.3);
    assert.equal(seen(Object.assign(squirrel, spot(true))), false);
    assert.equal(seen(Object.assign(squirrel, spot(false))), true);
    const lake = world.cells.findIndex((c) => isWet(world, c));
    assert.equal(seen(Object.assign(duck, { x: lake % world.size, y: Math.floor(lake / world.size) })), false);
    assert.equal(seen(Object.assign(duck, spot(false))), true);
  } finally {
    prey.splice(-2);
  }
});

test('the new animals find their own food, and the soil stays sound', () => {
  const world = run(generateWorld(6), 24 * 20);
  for (const id of ['squirrel', 'duck', 'goat', 'wolf']) {
    assert.ok(alive(world, id).length > 1, id);
    if (id !== 'wolf') assert.ok(alive(world, id).filter((o) => o.hunger < 70).length >= alive(world, id).length * 0.8, `${id} are fed`);
  }
  for (const cell of world.cells) assert.ok(Number.isFinite(cell.nutrients + cell.litter + cell.grass + cell.fungi));
  assert.ok(isValidWorld(structuredClone(world)));
});

test('the dashboard and Blueprint Mode can read the river', () => {
  const world = generateWorld(5);
  const survey = surveyWorld(world, createTracks());
  const cell = world.cells.findIndex((c) => isRiver(c) && isWet(world, c));
  for (const id of ['health', 'temperature', 'water', 'food']) assert.ok(Number.isFinite(survey.layer(id)[cell]), id);
});

test('a version 11 save keeps its land and animals, and does not list newcomers', () => {
  const old = generateWorld(7);
  old.version = 11;
  delete old.river;
  for (const cell of old.cells) if (isRiver(cell)) { delete cell.river; cell.type = 'soil'; }
  const late = ['squirrel', 'duck', 'goat', 'wolf'];
  old.organisms = old.organisms.filter((o) => !late.includes(o.speciesId) && isWalkable(old, o.x, o.y, false));
  for (const sample of old.history) for (const id of late) delete sample[id];
  const { heights, organisms } = structuredClone(old);
  migrate(old);
  assert.ok(isValidWorld(old));
  assert.deepEqual([old.heights, old.organisms], [heights, organisms]);
  assert.ok(old.history.every((sample) => late.every((id) => sample[id] === 0)));
  assert.equal(index(old, 0, 1), old.size);
});

test('ten goals open ten expansions, one more ends the game, and every animal is unlocked once', () => {
  assert.equal(LEVELS.length, EXPANSIONS + 1);
  assert.deepEqual(LEVELS.map((l) => l.unlocks).filter(Boolean).sort(), [...HOME.animals].sort());
});
