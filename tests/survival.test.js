import { HOME } from '../js/data/biomes.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES } from '../js/data/species.js';
import { generateWorld } from '../js/world/generator.js';
import { alive, run } from './helpers.js';

// A guard on the balancing values: change them freely, but keep worlds alive.
test('every species lasts 60 days in nearly every world', () => {
  const seeds = [21, 22, 23, 24, 25, 26];
  const thriving = seeds.filter((seed) => {
    const world = run(generateWorld(seed), 24 * 60);
    return HOME.animals.every((id) => alive(world, id).length >= 1);
  });
  assert.ok(thriving.length >= seeds.length - 1, `only seeds ${thriving} survived`);
});
