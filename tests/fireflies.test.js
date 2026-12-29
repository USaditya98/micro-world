import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIREFLIES } from '../js/data/insects.js';
import { BIOMES } from '../js/data/biomes.js';
import { SEASONS } from '../js/data/climate.js';

test('fireflies live in places and seasons that exist', () => {
  const seasons = SEASONS.map(({ id }) => id);
  for (const [biome, { together = 0, ...when }] of Object.entries(FIREFLIES)) {
    assert.ok(biome === 'home' || BIOMES[biome], biome);
    assert.ok(together >= 0 && together <= 1);
    for (const [season, share] of Object.entries(when)) { assert.ok(seasons.includes(season), season); assert.ok(share > 0 && share <= 1); }
  }
  // Too cold, or too dry.
  assert.equal(FIREFLIES.tundra, undefined);
  assert.equal(FIREFLIES.desert, undefined);
});
