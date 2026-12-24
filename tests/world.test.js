import { HOME } from '../js/data/biomes.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES } from '../js/data/species.js';
import { generateWorld } from '../js/world/generator.js';
import { isShore, mainland } from '../js/world/grid.js';
import { migrate } from '../js/world/migrate.js';
import { isValidWorld } from '../js/world/validate.js';
import { asOldSave, alive, run, withoutWater } from './helpers.js';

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
    for (const s of HOME.animals.map((id) => SPECIES[id])) assert.equal(alive(world, s.id).length, s.startCount);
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
  asOldSave(old, 1);
  delete old.history;
  // Trees used to block the way whatever their size.
  const { x, y } = old.organisms.find((o) => !old.cells[o.y * old.size + o.x].tree);
  old.organisms = [{ id: 'organism_1', speciesId: 'rabbit', x, y, age: 60, health: 77, energy: 55, hunger: 33, state: 'idle', wait: 1, path: [], trail: [{ x, y }], alive: true }];
  old.clock = { tick: 60, day: 3, hour: 20 };
  const world = migrate(old);
  assert.ok(isValidWorld(world));
  assert.deepEqual(world.heights, current.heights);
  assert.deepEqual(world.clock, { tick: 60, day: 3, hour: 20 });
  assert.equal(world.organisms[0].health, 77);
  assert.equal(alive(world, 'rabbit').length, SPECIES.rabbit.startCount);
  for (const id of ['fox', 'deer', 'owl']) assert.equal(alive(world, id).length, SPECIES[id].startCount);
  assert.ok(isValidWorld(run(world, 100)));
});

test('a version 2 save gains weather and keeps everything else', () => {
  const old = generateWorld(13);
  old.organisms = old.organisms.filter((o) => ['rabbit', 'fox'].includes(o.speciesId));
  const expected = structuredClone(old);
  asOldSave(old, 2);
  delete old.weather;
  const world = migrate(old);
  assert.deepEqual(world.weather, expected.weather);
  assert.deepEqual(withoutWater(world).cells, withoutWater(expected).cells);
  assert.deepEqual(world.organisms.slice(0, expected.organisms.length), expected.organisms);
});

test('a version 3 save gains deer and owls, and its graphs still have every number', () => {
  const old = run(generateWorld(14), 60);
  asOldSave(old, 3);
  old.organisms = old.organisms.filter((o) => ['rabbit', 'fox'].includes(o.speciesId));
  for (const sample of old.history) { delete sample.deer; delete sample.owl; }
  const before = structuredClone(old);
  const world = migrate(old);
  assert.ok(isValidWorld(world));
  for (const id of ['deer', 'owl']) assert.equal(alive(world, id).length, SPECIES[id].startCount);
  for (const id of ['rabbit', 'fox']) assert.equal(alive(world, id).length, alive(before, id).length);
  assert.ok(world.history.every((s) => HOME.animals.every((id) => Number.isInteger(s[id]))));
  assert.equal(new Set(world.organisms.map((o) => o.id)).size, world.organisms.length);
  assert.ok(isValidWorld(run(world, 100)));
});
