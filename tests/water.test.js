import { HOME } from '../js/data/biomes.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES } from '../js/data/species.js';
import { FISH } from '../js/data/fish.js';
import { WATER } from '../js/data/water.js';
import { createFish, lakeAt } from '../js/simulation/fish.js';
import { census } from '../js/simulation/organism.js';
import { lakeConditions } from '../js/simulation/water.js';
import { forceWeather } from '../js/simulation/weather.js';
import { createEditor } from '../js/world/editor.js';
import { generateLevels, generateWorld } from '../js/world/generator.js';
import { canBeAt, cellAt, isWalkable, isWet, lakesOf } from '../js/world/grid.js';
import { migrate } from '../js/world/migrate.js';
import { isValidWorld } from '../js/world/validate.js';
import { asOldSave, run } from './helpers.js';

const swimming = (world, id) => world.fish.filter((f) => f.alive && (!id || f.speciesId === id));
const biggest = (world) => [...lakesOf(world).lakes].sort((a, b) => b.cells.length - a.cells.length)[0];
const spotIn = (world, lake, n = 0) => ({ x: lake.cells[n] % world.size, y: Math.floor(lake.cells[n] / world.size) });
const only = (world, ...fish) => { world.fish = fish; return world; };
const rngOf = () => ({ next: () => 0.5, int: (a, b) => Math.floor((a + b) / 2) });

test('new worlds have a stream, and every kind of fish in water big enough for it', () => {
  for (const world of [generateWorld(3), generateWorld(40)]) {
    assert.ok(world.stream.length > 5);
    for (const id of HOME.fish) assert.ok(swimming(world, id).length >= 2, id);
    for (const f of world.fish) assert.ok(lakeAt(world, f.x, f.y).cells.length >= FISH[f.speciesId].smallestLake);
  }
});

test('fish never leave the water, whatever the weather', () => {
  for (const type of ['storm', 'drought']) {
    const world = generateWorld(8);
    forceWeather(world, type);
    for (let i = 0; i < 24 * 8; i++) {
      run(world, 1);
      for (const f of swimming(world)) {
        assert.ok(isWet(world, cellAt(world, f.x, f.y)), `${type}: ${f.id} on land`);
        for (let k = 1; k < f.trail.length; k++) {
          assert.ok(Math.max(Math.abs(f.trail[k].x - f.trail[k - 1].x), Math.abs(f.trail[k].y - f.trail[k - 1].y)) <= 3);
        }
      }
    }
    assert.ok(isValidWorld(world));
  }
});

test('rain fills lakes, and drought shrinks them until rain returns', () => {
  const world = generateWorld(8);
  const full = biggest(world).cells.length;
  forceWeather(world, 'drought');
  run(world, 24 * 10);
  assert.ok(world.water.level < -0.12 && world.water.level >= WATER.lowest);
  assert.ok(biggest(world).cells.length < full * 0.8, 'the shore draws back');
  const bed = world.cells.findIndex((c) => c.type === 'water' && !isWet(world, c));
  assert.ok(isWalkable(world, bed % world.size, Math.floor(bed / world.size)), 'animals can cross the dry bed');
  forceWeather(world, 'rain');
  run(world, 24 * 6);
  assert.ok(biggest(world).cells.length >= full, 'and it fills again');
  for (const o of world.organisms.filter((a) => a.alive)) assert.ok(canBeAt(world, SPECIES[o.speciesId], o.x, o.y));
});

test('warm, dirty and crowded water holds less oxygen, and wind adds some', () => {
  const world = generateWorld(8);
  const lake = biggest(world);
  const oxygen = (change) => {
    const copy = structuredClone(world);
    change(copy);
    return lakeConditions(copy, { ...lake, flows: false }, copy.crowd ?? 0).oxygen;
  };
  const normal = oxygen(() => {});
  assert.ok(oxygen((w) => { w.water.temperature = 27; w.weather.temperature = 30; }) < normal);
  assert.ok(oxygen((w) => { for (const i of lake.cells) w.cells[i].litter = 0.1; }) < normal);
  assert.ok(oxygen((w) => { w.crowd = lake.cells.length; }) < normal);
  assert.ok(oxygen((w) => { w.weather.type = 'storm'; }) >= normal);
});

test('fish suffocate in bad water, and carp hold out longest', () => {
  const lasted = (id) => {
    const world = generateWorld(8);
    const lake = biggest(world);
    only(world, createFish(world, rngOf(), id, spotIn(world, lake), 200));
    for (let i = 0; i < 24 * 10; i++) {
      for (const k of lake.cells) world.cells[k].litter = 1;
      Object.assign(world.water, { temperature: 30 });
      world.fish[0].hunger = 0;
      run(world, 1);
      if (!world.fish[0].alive) { assert.equal(world.fish[0].cause, 'oxygen'); return i; }
    }
    return Infinity;
  };
  const minnow = lasted('minnow');
  assert.ok(minnow < 24 * 10);
  assert.ok(lasted('carp') > minnow);
});

test('weed feeds minnows, minnows feed perch, and dead fish feed the water', () => {
  const world = generateWorld(8);
  const lake = biggest(world);
  const spot = spotIn(world, lake, 20);
  const minnow = Object.assign(createFish(world, rngOf(), 'minnow', spot, 200), { hunger: 60 });
  only(world, minnow);
  const weed = cellAt(world, spot.x, spot.y).algae;
  run(world, 1);
  assert.ok(minnow.hunger < 60 && cellAt(world, spot.x, spot.y).algae < weed, 'grazed');

  const perch = createFish(world, rngOf(), 'perch', spot, 500);
  only(world, perch, ...Array.from({ length: 6 }, () => createFish(world, rngOf(), 'minnow', spot, 200)));
  for (let i = 0; i < 80 && swimming(world, 'minnow').length === 6; i++) { perch.hunger = 60; run(world, 1); }
  assert.ok(swimming(world, 'minnow').length < 6 && perch.hunger < 60, 'caught one');

  const carp = Object.assign(createFish(world, rngOf(), 'carp', spot, 500), { alive: false, state: 'dead', cause: 'age' });
  only(world, carp);
  const before = lake.cells.reduce((sum, i) => sum + world.cells[i].litter, 0);
  run(world, 40);
  assert.equal(world.fish.length, 0);
  assert.ok(lake.cells.reduce((sum, i) => sum + world.cells[i].litter, 0) > before);
});

test('fish are born and die, and their number is recorded', () => {
  const world = generateWorld(8);
  const first = new Set(world.fish.map((f) => f.id));
  run(world, 24 * 25);
  assert.ok(world.fish.some((f) => !first.has(f.id)), 'born');
  assert.ok([...first].some((id) => !world.fish.some((f) => f.id === id)), 'died');
  assert.equal(census(world).fish, swimming(world).length);
  assert.ok(world.history.every((sample) => Number.isInteger(sample.fish)));
});

test('a saved world has the same fish and the same future', () => {
  const world = run(generateWorld(8), 200);
  const copy = structuredClone(world);
  assert.deepEqual(run(copy, 200), run(world, 200));
});

test('older saves gain fish but keep their land, and damaged fish are refused', () => {
  const old = generateWorld(12);
  const { heights } = structuredClone(old);
  asOldSave(old, 6);
  for (const key of ['water', 'stream', 'fish']) delete old[key];
  for (const cell of old.cells) delete cell.algae;
  const world = migrate(old);
  assert.ok(isValidWorld(world));
  assert.deepEqual(world.heights, heights);
  assert.deepEqual(world.stream, []);
  assert.ok(swimming(world).length > 5);
  assert.ok(isValidWorld(run(world, 100)));
  for (const damage of [(w) => { w.fish[0].speciesId = 'shark'; }, (w) => { w.fish[0].x = NaN; }, (w) => { w.water.level = null; }, (w) => { delete w.fish; }]) {
    const broken = structuredClone(world);
    damage(broken);
    assert.equal(isValidWorld(broken), false);
  }
});

test('God Mode adds fish to water only, and draining a lake moves or removes them, with undo', () => {
  const world = generateWorld(8);
  const editor = createEditor(world);
  const lake = biggest(world);
  world.fish = [];
  const spot = spotIn(world, lake, 10);
  const land = world.organisms.find((o) => o.speciesId === 'rabbit');
  editor.begin();
  assert.match(editor.placeFish('carp', land.x, land.y), /needs water/);
  assert.equal(editor.placeFish('carp', spot.x, spot.y), null);
  editor.commit();
  assert.equal(world.fish.length, 1);
  editor.begin();
  for (let i = 0; i < 40; i++) editor.sculpt(spot.x, spot.y, 3, 1);
  editor.commit();
  assert.ok(swimming(world).every((f) => isWet(world, cellAt(world, f.x, f.y))));
  assert.ok(isValidWorld(world));
  editor.undo();
  editor.undo();
  assert.equal(world.fish.length, 0);
  editor.redo();
  assert.equal(world.fish.length, 1);
  assert.ok(isValidWorld(world));
});

test('land added in a level brings its own fish', () => {
  const world = generateLevels(1003);
  assert.ok(isValidWorld(world));
  for (const f of world.fish) assert.ok(isWet(world, cellAt(world, f.x, f.y)));
});
