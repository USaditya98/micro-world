import test from 'node:test';
import assert from 'node:assert/strict';
import { tick } from '../js/simulation/engine.js';
import { generateWorld } from '../js/world/generator.js';

const run = (world, ticks) => { for (let i = 0; i < ticks; i++) tick(world); return world; };

test('the same seed gives the same world and the same future', () => {
  assert.deepEqual(run(generateWorld(8492), 500), run(generateWorld(8492), 500));
  assert.notDeepEqual(generateWorld(1).heights, generateWorld(2).heights);
});

test('a reloaded save continues exactly like an uninterrupted world', () => {
  const saved = structuredClone(run(generateWorld(7), 133));
  assert.deepEqual(run(saved, 300), run(generateWorld(7), 433));
});

test('eating removes grass, and grazed grass grows back', () => {
  const world = generateWorld(3);
  const rabbit = world.organisms[0];
  let cell, before;
  do {
    before = world.cells.map((c) => c.grass);
    tick(world);
    cell = world.cells[rabbit.y * world.size + rabbit.x];
  } while (rabbit.state !== 'eat');
  assert.ok(cell.grass < before[rabbit.y * world.size + rabbit.x]);
  rabbit.alive = false;
  const grazed = cell.grass;
  run(world, 24 * 20);
  assert.ok(cell.grass > grazed);
});

test('with no grass the rabbit goes hungry and eventually dies', () => {
  const world = generateWorld(4);
  for (const c of world.cells) { c.grass = 0; c.grassMax = 0; }
  run(world, 30);
  assert.ok(world.organisms[0].hunger > 80);
  run(world, 100);
  assert.equal(world.organisms[0].alive, false);
  assert.equal(world.events.at(-1).type, 'dead');
});
