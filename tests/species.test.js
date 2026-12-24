import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES } from '../js/data/species.js';
import { tick } from '../js/simulation/engine.js';
import { cellAt } from '../js/world/grid.js';
import { isValidWorld } from '../js/world/validate.js';
import { alive, run, runUntil, worldWith } from './helpers.js';

test('a hungry deer grazes', () => {
  const world = worldWith(3, { deer: 1 });
  const [deer] = world.organisms;
  Object.assign(deer, { hunger: 60, thirst: 0 });
  assert.ok(runUntil(world, 60, () => deer.state === 'eat'));
  run(world, 6);
  assert.ok(deer.hunger < 60);
});

test('foxes take fawns but leave grown deer alone', () => {
  const huntOne = (age) => {
    const world = worldWith(8, { deer: 1, fox: 1 });
    const [deer, fox] = world.organisms;
    for (let i = 0; i < 150 && deer.alive; i++) {
      Object.assign(deer, { age, hunger: 0, thirst: 0 });
      Object.assign(fox, { hunger: 70, thirst: 0, health: 100, x: deer.x, y: deer.y });
      tick(world);
    }
    return deer;
  };
  assert.equal(huntOne(24).cause, 'fox');
  assert.equal(huntOne(SPECIES.deer.maturity + 24).alive, true);
});

test('owls sleep in trees by day and hunt by night', () => {
  const world = worldWith(8, { rabbit: 12, owl: 2 });
  const owls = alive(world, 'owl');
  const kills = [];
  const starved = new Map();
  for (let i = 0; i < 24 * 6; i++) {
    const { hour } = world.clock;
    const before = alive(world, 'rabbit').length;
    for (const owl of owls) if (owl.hunger >= 80) starved.set(owl, i);
    const starving = owls.some((owl) => owl.hunger >= 80);
    for (const owl of owls) owl.hunger = Math.max(owl.hunger, hour >= 19 || hour < 6 ? 60 : 0);
    tick(world);
    if (alive(world, 'rabbit').length < before && world.events.at(-1).cause === 'owl' && !starving) kills.push(hour);
    if (hour >= 16 && hour < 18) {
      for (const owl of owls) {
        // Only a starving owl gives up its sleep, to look for food and to eat it.
        if (owl.hunger >= 80) starved.set(owl, i);
        if (i - (starved.get(owl) ?? -99) < 12) continue;
        assert.equal(owl.state, 'rest');
        assert.ok(cellAt(world, owl.x, owl.y).tree, 'sleeps in a tree');
      }
    }
  }
  assert.ok(kills.length > 0, 'caught something');
  assert.ok(kills.every((hour) => hour >= 19 || hour < 6), `hunted at ${kills}`);
});

test('owls cross water, never thirst, and still save', () => {
  const world = worldWith(9, { owl: 2 });
  let overWater = false;
  assert.ok(runUntil(world, 24 * 20, () => {
    assert.ok(isValidWorld(world));
    for (const owl of alive(world, 'owl')) {
      assert.equal(owl.thirst, 0);
      overWater ||= cellAt(world, owl.x, owl.y).type === 'water';
    }
    return overWater;
  }));
});

test('an owl with no trees left still sleeps', () => {
  const world = worldWith(9, { owl: 1 });
  for (const cell of world.cells) cell.tree = null;
  run(world, 6);
  assert.equal(world.organisms[0].state, 'rest');
});
