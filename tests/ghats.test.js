import assert from 'node:assert/strict';
import test from 'node:test';
import { BIOMES } from '../js/data/biomes.js';
import { kindOf, SPECIES } from '../js/data/species.js';
import { TREES } from '../js/data/trees.js';
import { tick } from '../js/simulation/engine.js';
import { generateWorld } from '../js/world/generator.js';
import { WATER_LEVEL } from '../js/config.js';

const { animals, trees, fish, land } = BIOMES.ghats;

test('the Western Ghats has its mammals, birds, reptiles, amphibians, fish and trees', () => {
  const count = {};
  for (const id of animals) count[kindOf(id)] = (count[kindOf(id)] ?? 0) + 1;
  assert.deepEqual(count, { Mammals: 14, Birds: 10, Reptiles: 4, Amphibians: 3 });
  assert.equal(fish.length, 4);
  assert.equal(trees.length, 15);
});

test('its trees differ in growth and in when they fruit', () => {
  const looks = new Set(trees.map((t) => JSON.stringify([TREES[t].growth, TREES[t].fruit])));
  assert.ok(looks.size >= 12, String(looks.size));
  // Fruit eaters find something in every season.
  for (const season of ['spring', 'summer', 'autumn', 'winter']) assert.ok(trees.filter((t) => (TREES[t].fruit?.[season] ?? 1) >= 0.45).length >= 4, season);
});

test('rainforest, deciduous and riverside trees keep to their own ground', () => {
  const world = generateWorld(7, 'Test', 60, 'ghats');
  for (const cell of world.cells.filter((c) => c.tree)) {
    const { kind } = cell.tree;
    if (['kindal', 'ben_teak', 'teak'].includes(kind)) assert.ok(cell.fertility <= land.woodsFrom.semi && cell.elevation <= land.woodsFrom.high, kind);
    if (['dipterocarp', 'ironwood'].includes(kind)) assert.ok(cell.fertility > land.woodsFrom.semi, kind);
    if (kind === 'pongam') assert.ok(cell.elevation < WATER_LEVEL + 0.5, kind);
  }
});

test('insect eaters, fruit-eating birds, climbers and snakes all find food and stay alive', () => {
  const world = generateWorld(5, 'Test', 60, 'ghats'), eaten = new Set();
  for (let hour = 0; hour < 24 * 25; hour++) tick(world);
  for (const o of world.organisms) if (o.alive && o.hunger < 70) eaten.add(o.speciesId);
  for (const id of animals) assert.ok(eaten.has(id), `${id} is fed`);
  for (const id of ['gliding_frog', 'whistling_thrush', 'great_hornbill', 'macaque']) {
    const all = world.organisms.filter((o) => o.alive && o.speciesId === id);
    assert.ok(all.filter((o) => o.hunger < 70).length >= all.length * 0.8, id);
    assert.ok(SPECIES[id].maxPopulation >= all.length, id);
  }
});
