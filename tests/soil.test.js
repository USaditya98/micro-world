import test from 'node:test';
import assert from 'node:assert/strict';
import { SOIL } from '../js/data/soil.js';
import { growGrass } from '../js/simulation/grass.js';
import { die } from '../js/simulation/needs.js';
import { bodyOf, updateSoil } from '../js/simulation/soil.js';
import { generateWorld } from '../js/world/generator.js';
import { cellAt, isLand } from '../js/world/grid.js';
import { migrate } from '../js/world/migrate.js';
import { isValidWorld } from '../js/world/validate.js';
import { asOldSave, alive, run, smallWorld, worldWith } from './helpers.js';

const ctx = (world) => ({ world, record() {} });
const total = (world) => world.cells.reduce((sum, c) => sum + c.nutrients + c.litter, 0);

test('a dead animal decomposes into the ground and then disappears', () => {
  const world = worldWith(5, { deer: 1 });
  const [deer] = world.organisms;
  const cell = cellAt(world, deer.x, deer.y);
  die(ctx(world), deer, 'age');
  assert.equal(deer.remains, bodyOf(deer));
  run(world, 12);
  assert.ok(cell.litter > 0 && deer.remains < bodyOf(deer), 'it has started to decompose');
  run(world, 24 * 14);
  assert.equal(world.organisms.length, 0);
});

test('a predator leaves less behind than a natural death', () => {
  const world = worldWith(5, { rabbit: 2 });
  const [eaten, old] = world.organisms;
  old.age = eaten.age;
  die(ctx(world), eaten, 'fox');
  die(ctx(world), old, 'age');
  assert.ok(eaten.remains > 0 && eaten.remains < old.remains);
});

test('decomposers grow on dead matter, turn all of it into nutrients, and then fade', (t) => {
  const { weathering } = SOIL;
  SOIL.weathering = 0;
  t.after(() => { SOIL.weathering = weathering; });
  const world = worldWith(5, {});
  const i = world.cells.findIndex((c, k) => c.type === 'soil' && isLand(world, k) && c.nutrients < 0.8);
  const cell = world.cells[i];
  cell.litter = 0.3;
  const before = total(world), start = cell.nutrients;
  let peak = 0;
  for (let h = 0; h < 24 * 60; h++) { updateSoil(world); peak = Math.max(peak, cell.fungi); }
  assert.ok(peak > 0.5 && cell.fungi < 0.1);
  assert.ok(cell.nutrients > start);
  assert.ok(Math.abs(total(world) - before) < 1e-6, 'nothing is lost or made up');
});

test('grass uses up nutrients, and grows faster in rich soil', () => {
  const grownIn = (nutrients) => {
    const world = worldWith(5, {});
    world.clock.hour = 12;
    const cell = world.cells.find((c) => c.grassMax > 0.7);
    Object.assign(cell, { grass: 0.2, nutrients });
    for (let h = 0; h < 5; h++) growGrass(world);
    assert.ok(cell.nutrients < nutrients || nutrients === 0);
    return cell.grass - 0.2;
  };
  assert.ok(grownIn(1) > grownIn(0.3) * 2);
  assert.ok(grownIn(0) <= 0, 'nothing grows in empty soil');
});

test('worn out soil supports fewer rabbits', () => {
  const rabbits = (nutrients) => [31, 32, 33, 34, 35, 36, 37, 38, 39].reduce((sum, seed) => {
    const world = smallWorld(seed);
    for (const cell of world.cells) { cell.fertility = nutrients; cell.nutrients = nutrients; }
    return sum + alive(run(world, 24 * 30), 'rabbit').length;
  }, 0);
  assert.ok(rabbits(0.05) < rabbits(0.75) * 0.6);
});

test('a version 5 save gains soil and keeps everything else', () => {
  const old = structuredClone(run(generateWorld(8), 100));
  asOldSave(old, 5);
  for (const cell of old.cells) { delete cell.nutrients; delete cell.litter; delete cell.fungi; }
  for (const animal of old.organisms) delete animal.remains;
  const animals = old.organisms.length;
  const world = migrate(old);
  assert.ok(isValidWorld(world));
  assert.equal(world.organisms.length, animals);
  assert.ok(world.cells.every((c) => c.nutrients === c.fertility));
});
