import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../js/world/generator.js';
import { alive, run } from './helpers.js';

// A guard on the balancing values: change them freely, but keep worlds alive.
test('rabbits and foxes both last 60 days in nearly every world', () => {
  const seeds = [21, 22, 23, 24, 25, 26];
  const thriving = seeds.filter((seed) => {
    const world = run(generateWorld(seed), 24 * 60);
    return alive(world, 'rabbit').length >= 5 && alive(world, 'fox').length >= 1;
  });
  assert.ok(thriving.length >= seeds.length - 1, `only seeds ${thriving} survived`);
});
