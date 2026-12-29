import test from 'node:test';
import assert from 'node:assert/strict';
import { RAIN } from '../js/data/rain.js';
import { hasPuddle } from '../js/simulation/runoff.js';
import { isSheltered } from '../js/simulation/trees.js';
import { forceWeather, isSevere, lightOf, weatherName, windOf } from '../js/simulation/weather.js';
import { generateWorld } from '../js/world/generator.js';
import { isDamp, isWet } from '../js/world/grid.js';
import { migrate } from '../js/world/migrate.js';
import { isValidWorld } from '../js/world/validate.js';
import { alive, asOldSave, run, worldWith } from './helpers.js';

const rainFor = (hours, strength, type = 'rain', seed = 8) => {
  const world = worldWith(seed, {});
  world.weather.water = 0.3;
  world.water.level = -0.2;
  forceWeather(world, type, strength);
  return run(world, hours);
};
const puddles = (world) => world.cells.filter(hasPuddle).length;
const soaked = (world) => world.cells.reduce((sum, c) => sum + c.soak, 0);

test('harder rain fills lakes and ground faster, with less light and more wind', () => {
  const [drizzle, rain, downpour, storm] = [rainFor(3, 0.2), rainFor(3, 0.62), rainFor(3, 0.88), rainFor(3, 1, 'storm')];
  assert.deepEqual([drizzle, rain, downpour, storm].map((w) => weatherName(w.weather)), ['Drizzle', 'Rain', 'Heavy rain', 'Storm']);
  for (const [less, more] of [[drizzle, rain], [rain, downpour], [downpour, storm]]) {
    assert.ok(more.weather.water > less.weather.water);
    assert.ok(more.water.level > less.water.level);
    assert.ok(soaked(more) > soaked(less));
    assert.ok(lightOf(more.weather) < lightOf(less.weather) && windOf(more.weather) > windOf(less.weather));
  }
});

test('natural rain comes in every strength', () => {
  const seen = new Set();
  for (let seed = 0; seed < 5; seed++) {
    const world = worldWith(seed, {});
    for (let i = 0; i < 24 * 60; i++) seen.add(weatherName(run(world, 1).weather));
  }
  for (const { name } of RAIN.spells) assert.ok(seen.has(name), name);
});

test('puddles gather in dips, not on slopes, and dry up after the rain', () => {
  const world = rainFor(14, 0.88);
  const most = puddles(world);
  assert.ok(most > 15 && most < 1000, `${most} puddles`);
  assert.equal(puddles(rainFor(14, 0.2)), 0);
  // How far each square lies below the land around it.
  const { size, cells } = world;
  const depth = (i) => {
    const around = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = i % size + dx, y = Math.floor(i / size) + dy;
      if (x >= 0 && y >= 0 && x < size && y < size) around.push(cells[y * size + x].elevation);
    }
    return mean(around) - cells[i].elevation;
  };
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const ground = cells.map((c, i) => i).filter((i) => !isWet(world, cells[i]));
  const [low, high] = [true, false].map((wanted) => mean(ground.filter((i) => hasPuddle(cells[i]) === wanted).map(depth)));
  assert.ok(low > high + 0.02, `${low} against ${high}`);
  assert.ok(world.weather.wet > 0.9);
  const before = soaked(world);
  forceWeather(world, 'sunny');
  run(world, 48);
  assert.equal(puddles(world), 0);
  assert.ok(soaked(world) < before * 0.5);
  assert.ok(world.weather.wet < 0.1);
  run(world, 24 * 8);
  assert.equal(world.puddled, false, 'no work is left once all is dry');
});

test('animals take cover in a downpour, owls stay in, and all go back to normal after it', () => {
  // Where a few of them happen to stand is luck, so several worlds are looked at together.
  const before = [], during = [];
  for (const seed of [2, 5, 8, 11]) {
    const world = worldWith(seed, { rabbit: 14, deer: 6, owl: 3 });
    run(world, 5);
    const calm = () => { for (const o of world.organisms) Object.assign(o, { hunger: 20, thirst: 0, energy: 90, breedingRest: 100 }); };
    const covered = () => [...alive(world, 'rabbit'), ...alive(world, 'deer')].map((o) => Number(isSheltered(world, o.x, o.y)));
    const hours = (n) => { for (let i = 0; i < n; i++) { calm(); run(world, 1); } };
    hours(6);
    before.push(...covered());
    forceWeather(world, 'storm');
    hours(16);
    assert.ok(isSevere(world.weather));
    during.push(...covered());
    assert.ok(alive(world, 'owl').every((o) => o.state === 'rest'));
    forceWeather(world, 'sunny');
    hours(8);
    assert.ok(world.organisms.some((o) => o.state === 'wander' || o.state === 'idle'));
    assert.ok(!world.organisms.some((o) => o.state === 'shelter'));
  }
  const share = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;
  assert.ok(share(during) > 0.85 && share(during) > share(before) + 0.3, `${share(before)} -> ${share(during)}`);
});

test('snow leaves no puddles', () => {
  const world = worldWith(8, {});
  Object.assign(world.clock, { day: 50, tick: 49 * 24 });
  world.weather.temperature = -5;
  forceWeather(world, 'storm');
  for (let i = 0; i < 12; i++) { world.weather.temperature = -5; run(world, 1); }
  assert.equal(puddles(world), 0);
  assert.ok(world.weather.snow > 0.3);
});

test('older saves gain rain that varies', () => {
  const old = run(generateWorld(8), 30);
  asOldSave(old, 7);
  assert.ok(isValidWorld(run(migrate(old), 50)));
  assert.ok(old.cells.some((c, i) => isDamp(old, i)));
});
