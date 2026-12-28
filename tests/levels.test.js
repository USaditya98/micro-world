import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES } from '../js/data/species.js';
import { EXPANSIONS, LEVELS } from '../js/data/levels.js';
import { addLand, availableSpots, goalTarget, habitatOf, isUnlocked } from '../js/simulation/levels.js';
import { createEditor } from '../js/world/editor.js';
import { generateLevels, generateWorld } from '../js/world/generator.js';
import { canBeAt, cellAt, findPath, inside, landBounds, landSize, mainland, terrainChanged } from '../js/world/grid.js';
import { migrate } from '../js/world/migrate.js';
import { isValidWorld } from '../js/world/validate.js';
import { asOldSave, alive, run, withoutWater } from './helpers.js';

const finish = (world) => Object.assign(world.levels, { progress: goalTarget(LEVELS[world.levels.number - 1].goal), ready: true });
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
      if (next.unlocks) {
        const arrived = alive(world, next.unlocks);
        assert.equal(arrived.length, next.arrivals);
        assert.ok(arrived.every((o) => covers(spot, o)));
      }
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

test('a kind that dies out finds its way back, but only once it is unlocked', () => {
  const world = generateLevels(9);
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

test('the first levels can be finished without any help', () => {
  const world = generateLevels(1000);
  for (let level = 1; level <= 5; level++) {
    for (let i = 0; i < 24 * 120 && !world.levels.ready; i++) run(world, 1);
    assert.ok(world.levels.ready, `level ${level}`);
    addLand(world, ids(world)[0]);
  }
});

test('older saves continue in free play with everything unlocked', () => {
  const old = generateWorld(15);
  const expected = withoutWater(old);
  asOldSave(old, 4);
  delete old.levels;
  assert.deepEqual(withoutWater(migrate(old)), expected);
  assert.ok(isUnlocked(old, 'fox'));
});
