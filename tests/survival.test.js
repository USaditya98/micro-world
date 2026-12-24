import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_EVENTS } from '../js/config.js';
import { tick } from '../js/simulation/engine.js';
import { generateWorld } from '../js/world/generator.js';
import { isWalkable } from '../js/world/grid.js';

test('the rabbit eats, stays on land and survives 60 days on 40 seeds', () => {
  for (let seed = 0; seed < 40; seed++) {
    const world = generateWorld(seed);
    const rabbit = world.organisms[0];
    const seen = new Set();
    for (let i = 0; i < 1440; i++) {
      const from = { x: rabbit.x, y: rabbit.y };
      tick(world);
      seen.add(rabbit.state);
      assert.ok(isWalkable(world, rabbit.x, rabbit.y));
      assert.ok(Math.max(Math.abs(rabbit.x - from.x), Math.abs(rabbit.y - from.y)) <= 2);
    }
    assert.ok(rabbit.alive, `seed ${seed}: rabbit died`);
    for (const state of ['idle', 'wander', 'search_food', 'eat', 'rest']) assert.ok(seen.has(state), `seed ${seed}: never ${state}`);
    assert.ok(world.events.length <= MAX_EVENTS);
  }
});
