import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../js/world/generator.js';
import { findPath } from '../js/world/grid.js';
import { isValidWorld } from '../js/world/validate.js';

test('300 seeds all generate valid, varied, playable worlds', () => {
  for (let seed = 0; seed < 300; seed++) {
    const world = generateWorld(seed);
    assert.ok(isValidWorld(world), `seed ${seed} invalid`);
    const share = (f) => world.cells.filter(f).length / world.cells.length;
    const water = share((c) => c.type === 'water');
    assert.ok(water > 0.05 && water < 0.3, `seed ${seed} water ${water}`);
    assert.ok(share((c) => c.grass > 0.35) > 0.15, `seed ${seed} lacks grass`);
    let reachable = 0;
    findPath(world, world.organisms[0], () => { reachable++; return false; });
    assert.ok(reachable > 700, `seed ${seed} rabbit confined to ${reachable} cells`);
  }
});

test('damaged saves are rejected', () => {
  const broken = (change) => { const w = generateWorld(5); change(w); return isValidWorld(w); };
  assert.equal(isValidWorld(null), false);
  assert.equal(isValidWorld({}), false);
  assert.equal(broken((w) => w.cells.pop()), false);
  assert.equal(broken((w) => { w.version = 99; }), false);
  assert.equal(broken((w) => { w.organisms[0].x = NaN; }), false);
});
