import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES } from '../js/data/species.js';
import { LEVELS, START_PIECE } from '../js/data/levels.js';
import { addLand, availablePieces, goalTarget, isUnlocked } from '../js/simulation/levels.js';
import { createEditor } from '../js/world/editor.js';
import { generateLevels, generateWorld } from '../js/world/generator.js';
import { canBeAt, cellAt, findPath, mainland, pieceAt } from '../js/world/grid.js';
import { migrate } from '../js/world/migrate.js';
import { isValidWorld } from '../js/world/validate.js';
import { asOldSave, alive, run, withoutWater } from './helpers.js';

const finish = (world) => Object.assign(world.levels, { progress: goalTarget(LEVELS[world.levels.number - 1].goal), ready: true });
const land = (world) => world.cells.filter((_, i) => cellAt(world, i % world.size, Math.floor(i / world.size))).length;

test('level 1 is a 20 by 20 map with only rabbits, and the same seed repeats', () => {
  const world = generateLevels(1);
  assert.ok(isValidWorld(world));
  assert.equal(land(world), 400);
  assert.ok(world.organisms.every((o) => o.speciesId === 'rabbit' && pieceAt(o.x, o.y) === START_PIECE));
  assert.deepEqual(world, generateLevels(1));
});

test('land can only be added after the goal, next to land already there', () => {
  const world = generateLevels(2);
  assert.deepEqual(availablePieces(world), []);
  assert.equal(addLand(world, 1), false);
  finish(world);
  assert.deepEqual(availablePieces(world), [1, 3, 5, 7]);
  assert.equal(addLand(world, 0), false);
  assert.ok(addLand(world, 1));
  assert.equal(land(world), 800);
  assert.deepEqual([world.levels.number, world.levels.progress, world.levels.ready], [2, 0, false]);
});

test('each level brings its animal, and every piece joins up on foot, whichever way you grow', () => {
  for (let seed = 0; seed < 12; seed++) {
    const world = generateLevels(seed);
    for (let level = 1; level < LEVELS.length; level++) {
      const next = LEVELS[level];
      assert.equal(alive(world, next.unlocks).length, 0);
      assert.equal(isUnlocked(world, next.unlocks), false);
      finish(world);
      const options = availablePieces(world);
      const piece = options[(seed * 5 + level) % options.length];
      addLand(world, piece);
      const arrived = alive(world, next.unlocks);
      assert.equal(arrived.length, next.arrivals);
      assert.ok(arrived.every((o) => pieceAt(o.x, o.y) === piece));
      const whole = mainland(world);
      const start = whole.find((p) => pieceAt(p.x, p.y) === START_PIECE);
      assert.ok(findPath(world, start, (x, y) => pieceAt(x, y) === piece));
      assert.ok(isValidWorld(run(world, 40)));
    }
    assert.equal(land(world), 3600);
  }
});

test('walkers never leave the land, and owls can still be saved over a gap', () => {
  const world = generateLevels(4);
  for (const piece of [1, 0, 3]) {
    finish(world);
    if (!addLand(world, piece)) addLand(world, availablePieces(world)[0]);
  }
  for (let i = 0; i < 600; i++) {
    run(world, 1);
    for (const o of world.organisms) assert.ok(canBeAt(world, SPECIES[o.speciesId], o.x, o.y));
  }
  assert.ok(isValidWorld(world));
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

test('levels can be finished without any help', () => {
  const world = generateLevels(1000);
  for (let level = 1; level <= LEVELS.length; level++) {
    for (let i = 0; i < 24 * 100 && !world.levels.ready; i++) run(world, 1);
    assert.ok(world.levels.ready, `level ${level}`);
    if (level < LEVELS.length) addLand(world, availablePieces(world)[0]);
  }
  assert.deepEqual(availablePieces(world), []);
});

test('older saves continue in free play with everything unlocked', () => {
  const old = generateWorld(15);
  const expected = withoutWater(old);
  asOldSave(old, 4);
  delete old.levels;
  assert.deepEqual(withoutWater(migrate(old)), expected);
  assert.ok(isUnlocked(old, 'fox'));
});
