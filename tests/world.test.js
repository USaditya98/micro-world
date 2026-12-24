import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES } from '../js/data/species.js';
import { generateWorld } from '../js/world/generator.js';
import { isShore, mainland } from '../js/world/grid.js';
import { migrate } from '../js/world/migrate.js';
import { isValidWorld } from '../js/world/validate.js';
import { alive, run } from './helpers.js';

test('300 seeds all generate valid, varied, playable worlds', () => {
  for (let seed = 0; seed < 300; seed++) {
    const world = generateWorld(seed);
    assert.ok(isValidWorld(world), `seed ${seed} invalid`);
    const share = (f) => world.cells.filter(f).length / world.cells.length;
    const water = share((c) => c.type === 'water');
    assert.ok(water > 0.05 && water < 0.3, `seed ${seed} water ${water}`);
    assert.ok(share((c) => c.grass > 0.35) > 0.15, `seed ${seed} lacks grass`);
    const land = mainland(world);
    assert.ok(land.length > 700, `seed ${seed} mainland is ${land.length} cells`);
    assert.ok(land.some((p) => isShore(world, p.x, p.y)), `seed ${seed} has no reachable water`);
    for (const s of Object.values(SPECIES)) assert.equal(alive(world, s.id).length, s.startCount);
  }
});

test('damaged saves are rejected', () => {
  const broken = (change) => { const w = generateWorld(5); change(w); return isValidWorld(w); };
  assert.equal(isValidWorld(null), false);
  assert.equal(isValidWorld({}), false);
  assert.equal(broken((w) => w.cells.pop()), false);
  assert.equal(broken((w) => { w.version = 99; }), false);
  assert.equal(broken((w) => { w.organisms[0].x = NaN; }), false);
  assert.equal(broken((w) => { w.organisms[0].speciesId = 'dragon'; }), false);
  assert.equal(broken((w) => { delete w.history; }), false);
});

test('a version 1 save keeps its forest, clock and rabbit, and gains a population', () => {
  const current = generateWorld(12);
  const old = structuredClone(current);
  old.version = 1;
  delete old.history;
  const { x, y } = old.organisms[0];
  old.organisms = [{ id: 'organism_1', speciesId: 'rabbit', x, y, age: 60, health: 77, energy: 55, hunger: 33, state: 'idle', wait: 1, path: [], trail: [{ x, y }], alive: true }];
  old.clock = { tick: 60, day: 3, hour: 20 };
  const world = migrate(old);
  assert.ok(isValidWorld(world));
  assert.deepEqual(world.heights, current.heights);
  assert.deepEqual(world.clock, { tick: 60, day: 3, hour: 20 });
  assert.equal(world.organisms[0].health, 77);
  assert.equal(alive(world, 'rabbit').length, SPECIES.rabbit.startCount);
  assert.equal(alive(world, 'fox').length, SPECIES.fox.startCount);
  assert.ok(isValidWorld(run(world, 100)));
});

test('a version 2 save gains weather and keeps everything else', () => {
  const old = generateWorld(13);
  const expected = structuredClone(old);
  old.version = 2;
  delete old.weather;
  assert.deepEqual(migrate(old), expected);
});
