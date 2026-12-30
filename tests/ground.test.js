import test from 'node:test';
import assert from 'node:assert/strict';
import { createClockwork } from '../js/core/clockwork.js';
import { EROSION, GROUND } from '../js/data/ground.js';
import { hourOf } from '../js/simulation/engine.js';
import { deepOf, earthOf, flowOf, groundAverages, holdAt, isValidGround, mudOf, reshape, springsOf } from '../js/simulation/ground.js';
import { forceWeather } from '../js/simulation/weather.js';
import { joined, piecesOf } from '../js/storage/pieces.js';
import { generateWorld } from '../js/world/generator.js';
import { isLand, isWet } from '../js/world/grid.js';
import { migrate } from '../js/world/migrate.js';
import { isValidWorld } from '../js/world/validate.js';
import { run, worldWith } from './helpers.js';

const kept = (weather, days, change = () => {}, seed = 8) => {
  const world = worldWith(seed, {});
  change(world);
  for (let day = 0; day < days; day++) { forceWeather(world, weather, 1); run(world, 24); }
  return world;
};
// Every tree and all the grass gone, as if someone had cut the forest down.
const cut = (world) => { for (const cell of world.cells) { cell.tree = null; cell.grass = 0; cell.litter = 0; } };

test('rain fills the groundwater, and a long drought empties it and the river', () => {
  const [wet, dry] = [kept('rain', 6), kept('drought', 20)];
  assert.ok(groundAverages(wet).deep > groundAverages(dry).deep + 0.15);
  assert.ok(flowOf(dry) < flowOf(wet));
  const running = (world) => springsOf(world).reduce((sum, { runs }) => sum + runs, 0);
  assert.ok(running(wet) >= running(dry));
});

test('springs rise in dry soil, well apart, and run down to lower ground', () => {
  for (const biome of [undefined, 'ghats']) {
    const world = run(generateWorld(5, 'x', undefined, biome), 2), springs = springsOf(world);
    assert.ok(springs.length <= GROUND.springs);
    springs.forEach(({ x, y, way, runs }, i) => {
      assert.ok(runs >= 0 && runs <= 1 && way.length >= GROUND.shortest);
      const at = way.map((k) => world.cells[k]);
      assert.ok(isLand(world, way[0]) && !isWet(world, at[0]));
      assert.ok(at.at(-1).elevation <= at[0].elevation);
      for (const other of springs.slice(0, i)) assert.ok(Math.hypot(other.x - x, other.y - y) >= GROUND.apart);
    });
  }
});

test('roots and grass hold the soil, and bare slopes lose it to the water', () => {
  const [forest, bare] = [kept('rain', 4), kept('rain', 4, cut)];
  assert.ok(groundAverages(bare).earth < groundAverages(forest).earth);
  assert.ok(groundAverages(forest).earth > 0.98);
  assert.ok(Math.min(...bare.ground.earth) >= EROSION.least && Math.max(...bare.ground.earth) <= EROSION.most);
  const world = worldWith(8, {}), i = world.cells.findIndex((c) => c.tree?.growth > 0.8 && !c.tree.dead && c.type === 'soil');
  const x = i % world.size, y = Math.floor(i / world.size), before = holdAt(world, x, y);
  world.cells[i].tree = null;
  assert.ok(holdAt(world, x, y) < before);
});

test('soil from bare land muddies the river, which clears again', () => {
  const muddy = (change) => { const world = worldWith(8, {}); change(world); forceWeather(world, 'rain', 1); let most = 0; for (let i = 0; i < 24; i++) { run(world, 1); most = Math.max(most, mudOf(world)); } return [world, most]; };
  const [bare, much] = muddy(cut), [, little] = muddy(() => {});
  assert.ok(much > little + 0.2, `${much} ${little}`);
  for (let day = 0; day < 8; day++) { forceWeather(bare, 'sunny', 1); run(bare, 24); }
  assert.ok(mudOf(bare) < 0.1);
});

test('worn land changes its shape a little, and stays one that can be walked and saved', () => {
  const world = worldWith(8, {});
  run(world, 1);
  const before = world.cells.map((cell) => cell.elevation);
  world.cells.forEach((cell, i) => { if (cell.type === 'soil' && cell.elevation > 0.8) world.ground.earth[i] = EROSION.least; });
  assert.equal(reshape(world), true);
  assert.equal(world.shaped, 1);
  const moved = world.cells.map((cell, i) => Math.abs(cell.elevation - before[i]));
  assert.ok(Math.max(...moved) > 0 && Math.max(...moved) <= EROSION.depth);
  assert.ok(isValidWorld(run(world, 30)));
});

test('worlds from before there was groundwater open, and get it with the first hour', () => {
  const old = structuredClone(run(generateWorld(3), 30));
  for (const key of ['ground', 'shaped']) delete old[key];
  for (const key of ['flow', 'mud', 'base']) delete old.water[key];
  const world = migrate(old);
  assert.ok(isValidWorld(world));
  assert.equal(earthOf(world, 0), 1);
  assert.ok(deepOf(world, 0) >= 0);
  run(world, 1);
  assert.equal(world.ground.deep.length, world.cells.length);
  assert.ok(isValidWorld(world));
  world.ground.deep[4] = NaN;
  assert.ok(!isValidGround(world));
});

test('an hour that is worked out in slices is the same as one in a single go', () => {
  const whole = generateWorld(9, 'x', undefined, 'ghats'), sliced = structuredClone(whole);
  let time = 0;
  // Every look at the clock takes a while, so that no slice does more than a step or two.
  const clockwork = createClockwork(hourOf, () => (time += 1));
  for (let i = 0; i < 60; i++) {
    run(whole, 1);
    clockwork.begin(sliced);
    let slices = 0;
    while (clockwork.left && slices < 9) { clockwork.work(3); slices += 1; }
    if (i % 3 === 0) clockwork.settle();
    assert.equal(sliced.clock.tick, whole.clock.tick - 1);
    clockwork.end();
    assert.equal(clockwork.on, false);
  }
  assert.deepEqual(sliced, whole);
});

test('a world that is saved piece by piece comes back whole', () => {
  for (const biome of [undefined, 'tundra']) {
    const world = run(generateWorld(4, 'With "quotes", and ünï', undefined, biome), 40);
    const pieces = [...piecesOf(world)];
    assert.ok(pieces.length > 20);
    assert.deepEqual(joined(pieces), world);
  }
  assert.deepEqual(joined([...piecesOf({})]), {});
  assert.deepEqual(joined([...piecesOf({ a: undefined, cells: [], b: [1], organisms: [{ id: 1 }] })]), { cells: [], b: [1], organisms: [{ id: 1 }] });
});
