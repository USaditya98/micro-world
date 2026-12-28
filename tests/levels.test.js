import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES } from '../js/data/species.js';
import { EXPANSIONS, LEVELS } from '../js/data/levels.js';
import { TREE_COST } from '../js/data/care.js';
import { moveAway, startResearch } from '../js/simulation/management.js';
import { careFor, choices, dailyPoints, openLevel } from '../js/simulation/care.js';
import { addLand, availableSpots, beginCare, goalOf, goalTarget, habitatOf, holding, isHome, isUnlocked } from '../js/simulation/levels.js';
import { createEditor } from '../js/world/editor.js';
import { generateEmpty, generateLevels, generateWorld } from '../js/world/generator.js';
import { canBeAt, cellAt, findPath, inside, landBounds, landSize, mainland, terrainChanged } from '../js/world/grid.js';
import { migrate } from '../js/world/migrate.js';
import { isValidWorld } from '../js/world/validate.js';
import { asOldSave, alive, run, withoutWater } from './helpers.js';

const finish = (world) => {
  Object.assign(world.levels, { progress: goalTarget(LEVELS[world.levels.number - 1].goal), ready: true });
  if (world.levels.care) world.levels.care.points = 99;
};
const land = (world) => world.cells.filter((_, i) => cellAt(world, i % world.size, Math.floor(i / world.size))).length;

const ids = (world) => availableSpots(world).map((spot) => spot.id);
const covers = ({ rects }, { x, y }) => rects.some(([left, top, w, h]) => x >= left && y >= top && x < left + w && y < top + h);

test('level 1 is a 20 by 20 map with only rabbits, and the same seed repeats', () => {
  const world = generateLevels(1);
  assert.ok(isValidWorld(world));
  assert.equal(land(world), 400);
  assert.ok(world.organisms.every((o) => o.speciesId === 'rabbit' && inside(world, o.x, o.y)));
  assert.deepEqual(world, generateLevels(1));
});

test('land can only be added after the goal, next to land already there, and keeps the old land as it was', () => {
  const world = generateLevels(2);
  assert.deepEqual(ids(world), []);
  assert.equal(addLand(world, 'nw'), false);
  finish(world);
  assert.deepEqual(ids(world), ['nw', 'ne', 'se', 'sw']);
  assert.equal(addLand(world, 'up'), false);
  const ground = world.cells.map(({ type, elevation }) => [type, elevation]);
  assert.ok(addLand(world, 'nw'));
  assert.deepEqual(world.cells.map(({ type, elevation }) => [type, elevation]), ground);
  assert.equal(land(world), 28 ** 2);
  assert.ok(inside(world, 32, 32) && inside(world, 59, 59) && !inside(world, 60, 59) && !inside(world, 31, 32));
  assert.deepEqual([world.levels.number, world.levels.progress, world.levels.ready], [2, 0, false]);
});

test('ten expansions, 8 squares at a time, end at 100 by 100, and every step joins up on foot', () => {
  for (let seed = 0; seed < 8; seed++) {
    const world = generateLevels(seed);
    const sizes = [landSize(world.levels)];
    for (let step = 1; step <= EXPANSIONS; step++) {
      const next = LEVELS[step];
      if (next.unlocks) assert.equal(isUnlocked(world, next.unlocks), false);
      finish(world);
      const spots = availableSpots(world);
      const spot = spots[(seed * 5 + step) % spots.length];
      assert.ok(habitatOf(world, spot).length > 3);
      const before = { land: land(world), place: mainland(world)[0] };
      // The glowing areas touch the land, without lying on it.
      for (const [x, y] of spot.outline) assert.ok(x >= 0 && y >= 0 && x <= 100 && y <= 100);
      addLand(world, spot.id);
      sizes.push(landSize(world.levels));
      assert.equal(land(world), landSize(world.levels) ** 2);
      assert.equal(spot.rects.reduce((sum, [, , w, h]) => sum + w * h, 0), land(world) - before.land);
      // New animals wait until the player brings them in.
      if (next.unlocks) assert.equal(alive(world, next.unlocks).length, 0);
      assert.ok(findPath(world, before.place, (x, y) => covers(spot, { x, y })), `seed ${seed}, step ${step}`);
      assert.ok(isValidWorld(JSON.parse(JSON.stringify(run(world, 3)))));
    }
    assert.deepEqual(sizes, [20, 28, 36, 44, 52, 60, 68, 76, 84, 92, 100]);
    finish(world);
    assert.deepEqual(ids(world), []);
  }
});

test('a save with land in the wrong place is refused', () => {
  const world = generateLevels(3);
  finish(world);
  addLand(world, 'se');
  assert.ok(isValidWorld(world));
  for (const wrong of [{ x: 32 }, { grown: ['up'] }, { grown: [] }, { number: 12 }]) assert.ok(!isValidWorld({ ...world, levels: { ...world.levels, ...wrong } }));
});

test('walkers never leave the land', () => {
  const world = generateLevels(4);
  for (let i = 0; i < 3; i++) { finish(world); addLand(world, ids(world)[i]); }
  for (let i = 0; i < 400; i++) {
    run(world, 1);
    for (const o of world.organisms) assert.ok(canBeAt(world, SPECIES[o.speciesId], o.x, o.y));
  }
  assert.ok(isValidWorld(world));
});

test('levels saved before the land grew this way carry on, by whole pieces up to 60 by 60', () => {
  const world = generateWorld(8);
  world.levels = { number: 1, owned: [4], progress: 0, ready: false };
  terrainChanged(world);
  world.organisms = world.organisms.filter((o) => inside(world, o.x, o.y) && o.speciesId === 'rabbit');
  world.fish = world.fish.filter((o) => inside(world, o.x, o.y));
  assert.ok(isValidWorld(world));
  assert.equal(land(world), 400);
  for (let level = 2; level <= 9; level++) {
    finish(world);
    if (level === 2) assert.deepEqual(ids(world), [1, 3, 5, 7]);
    assert.ok(addLand(world, ids(world)[0]));
    assert.ok(isValidWorld(run(world, 2)));
  }
  assert.equal(land(world), 3600);
  assert.equal(landBounds(world).radius, Math.hypot(30, 30));
  finish(world);
  assert.deepEqual(ids(world), []);
});

test('without care points a kind that dies out finds its way back, but only once it is unlocked', () => {
  const world = generateLevels(9);
  delete world.levels.care;
  world.organisms = [];
  run(world, 24 * 40);
  assert.ok(world.events.some((e) => e.type === 'arrival' && e.speciesId === 'rabbit'));
  assert.ok(world.organisms.every((o) => o.speciesId === 'rabbit'));
});

test('the rabbit goal counts days in a row, and starts again when rabbits run short', () => {
  const world = generateLevels(5);
  run(world, 24 * 8);
  assert.ok(world.levels.progress > 0);
  world.organisms = alive(world, 'rabbit').slice(0, 5);
  run(world, 1);
  assert.equal(world.levels.progress, 0);
});

test('adding animals by hand restarts a goal, and locked animals cannot be added', () => {
  const world = generateLevels(6);
  world.levels.progress = 50;
  const editor = createEditor(world);
  const { x, y } = world.organisms[0];
  editor.begin();
  assert.match(editor.placeAnimal('fox', x, y), /level 4/);
  assert.equal(world.levels.progress, 50);
  assert.equal(editor.placeAnimal('rabbit', x, y), null);
  assert.equal(world.levels.progress, 0);
});

// Does the same thing at the first place that takes it.
const doAnywhere = (world, id) => mainland(world).some(({ x, y }) => careFor(world, id, x, y) === null);

test('doing nothing never gets past level 1', () => {
  const world = generateLevels(1000);
  run(world, 24 * 60);
  assert.equal(world.levels.progress, 240);
  assert.equal(world.levels.ready, false);
  for (let i = 0; i < 3; i++) assert.ok(doAnywhere(world, 'tree'));
  assert.ok(world.levels.ready);
});

test('care points are earned each day, more for kinds that do well, and up to a limit', () => {
  const world = generateLevels(12);
  const before = world.levels.care.points;
  assert.equal(dailyPoints(world), 2);
  run(world, 24);
  assert.equal(world.levels.care.points, before + 2);
  world.organisms = [];
  assert.equal(dailyPoints(world), 1);
  world.levels.care.points = 99;
  run(world, 24);
  assert.equal(world.levels.care.points, 99);
});

test('trees, grass and ponds cost points and change the land, and refusals are free', () => {
  const world = generateLevels(13);
  const { care } = world.levels;
  assert.match(careFor(world, 'pond', 50, 50), /opens at level 6/);
  assert.match(careFor(world, 'fox', 50, 50), /not unlocked/);
  world.levels.number = 6;
  care.points = 99;
  const trees = world.cells.filter((cell) => cell.tree).length, water = world.cells.filter((cell) => cell.type === 'water').length;
  assert.ok(doAnywhere(world, 'tree'));
  assert.equal(care.points, 97);
  assert.equal(world.cells.filter((cell) => cell.tree).length, trees + 1);
  assert.ok(doAnywhere(world, 'grass'));
  assert.equal(care.points, 94);
  assert.ok(doAnywhere(world, 'pond'));
  assert.equal(care.points, 79);
  assert.ok(world.cells.filter((cell) => cell.type === 'water').length >= water + 5);
  assert.deepEqual(care.done, { tree: 1, grass: 1, pond: 1 });
  assert.match(careFor(world, 'tree', 0, 0), /your land/);
  care.points = 1;
  const { x, y } = mainland(world)[0];
  assert.match(careFor(world, 'tree', x, y), /costs 2 points/);
  world.levels.number = 1; // The land that goes with level 6 was never added.
  assert.equal(care.points, 1);
  assert.ok(isValidWorld(JSON.parse(JSON.stringify(run(world, 24)))));
});

test('a new kind comes in where the player chooses, and must be researched once it has died out', () => {
  const world = generateLevels(14);
  finish(world);
  addLand(world, 'se');
  assert.equal(world.levels.care.points, 89);
  assert.equal(isHome(world, 'deer'), false);
  world.levels.care.points = 99;
  assert.ok(doAnywhere(world, 'deer'));
  assert.equal(alive(world, 'deer').length, 4);
  assert.ok(isHome(world, 'deer'));
  world.organisms = alive(world, 'rabbit');
  run(world, 24 * 30);
  assert.equal(alive(world, 'deer').length, 0);
  const { care } = world.levels;
  care.points = 99;
  assert.deepEqual(care.lost, ['deer']);
  assert.ok(!doAnywhere(world, 'deer'));
  assert.equal(startResearch(world, 'deer'), null);
  assert.equal(care.points, 91);
  assert.match(startResearch(world, 'deer'), /One kind/);
  assert.ok(isValidWorld(JSON.parse(JSON.stringify(world))));
  run(world, 24 * 5);
  assert.deepEqual([care.lost, care.research], [[], null]);
  care.points = 99;
  assert.ok(doAnywhere(world, 'deer'));
});

test('land costs points, and is refused without them', () => {
  const world = generateLevels(15);
  finish(world);
  world.levels.care.points = 9;
  assert.equal(addLand(world, 'nw'), false);
  assert.equal(landSize(world.levels), 20);
  world.levels.care.points = 10;
  assert.ok(addLand(world, 'nw'));
  assert.equal(world.levels.care.points, 0);
});

test('a crowded kind stops its goal, can be moved away, and otherwise falls ill', () => {
  const world = generateLevels(17);
  world.levels.care.points = 99;
  while (alive(world, 'rabbit').length <= 45) assert.ok(doAnywhere(world, 'rabbit'));
  const before = alive(world, 'rabbit').length;
  assert.equal(dailyPoints(world), 1);
  assert.equal(moveAway(world, 'rabbit'), null);
  assert.equal(alive(world, 'rabbit').length, before - 12);
  while (alive(world, 'rabbit').length <= 60) assert.ok(doAnywhere(world, 'rabbit'));
  run(world, 24 * 3);
  const { progress } = world.levels;
  assert.deepEqual(holding(world, goalOf(world)), ['rabbit']);
  run(world, 24 * 2);
  assert.ok(world.levels.progress <= progress);
  run(world, 24 * 2);
  assert.equal(world.levels.care.news?.type, 'sick');
});

test('trouble hurts an unprepared land, and three lost hearts restart the goal', () => {
  const begin = () => {
    const world = generateLevels(18);
    finish(world);
    addLand(world, 'nw');
    Object.assign(world.levels.care, { trouble: { type: 'dry', day: world.clock.day + 1, done: 0, need: 1 }, points: 50 });
    return world;
  };
  const ready = begin();
  assert.ok(doAnywhere(ready, 'water'));
  run(ready, 24);
  assert.deepEqual([ready.levels.care.hearts, ready.levels.care.news.type], [3, 'passed']);
  const idle = begin();
  run(idle, 24);
  assert.deepEqual([idle.levels.care.hearts, idle.levels.care.news.type, idle.weather.type], [2, 'hurt', 'drought']);
  idle.levels.progress = 3;
  Object.assign(idle.levels.care, { hearts: 1, trouble: { type: 'dry', day: idle.clock.day + 1, done: 0, need: 1 } });
  run(idle, 24);
  assert.deepEqual([idle.levels.care.hearts, idle.levels.care.news.type, idle.levels.progress], [3, 'lost', 0]);
});

test('the shop opens level by level, and has what each goal and trouble needs', () => {
  const world = generateLevels(19);
  assert.deepEqual(choices(world).sort(), ['birch', 'rabbit', 'tree']);
  LEVELS.forEach(({ goal }, i) => {
    for (const id of Object.keys(goal.works ?? {})) assert.ok(openLevel(id) <= i + 1, `${id} at level ${i + 1}`);
  });
  world.levels.number = 11;
  world.levels.care.points = 99;
  for (const id of Object.keys(TREE_COST)) {
    assert.ok(doAnywhere(world, id));
    assert.ok(world.cells.some((cell) => cell.tree?.kind === id));
  }
  assert.equal(world.levels.care.done.tree, 7);
});

test('free play starts with land and water but nothing living on it', () => {
  const world = generateEmpty(20);
  run(world, 24 * 3);
  assert.equal(world.organisms.length + world.fish.length, 0);
  assert.ok(world.cells.every((cell) => !cell.tree));
  assert.ok(world.cells.some((cell) => cell.type === 'water') && world.cells.some((cell) => cell.grass > 0.2));
  assert.ok(isValidWorld(world));
});

test('levels begun before care points take them up with the animals they have', () => {
  const world = generateLevels(16);
  finish(world);
  addLand(world, 'nw');
  world.levels.care.points = 99;
  assert.ok(doAnywhere(world, 'deer'));
  delete world.levels.care;
  assert.ok(isValidWorld(world));
  beginCare(world);
  assert.deepEqual(world.levels.care.homes, ['rabbit', 'deer']);
  assert.ok(isValidWorld(world));
  assert.ok(!isValidWorld({ ...world, levels: { ...world.levels, care: { points: -1, homes: [], done: {} } } }));
});

test('older saves continue in free play with everything unlocked', () => {
  const old = generateWorld(15);
  const expected = withoutWater(old);
  asOldSave(old, 4);
  delete old.levels;
  assert.deepEqual(withoutWater(migrate(old)), expected);
  assert.ok(isUnlocked(old, 'fox'));
});
