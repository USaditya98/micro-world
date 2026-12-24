import test from 'node:test';
import assert from 'node:assert/strict';
import { RAIN } from '../js/data/rain.js';
import { SEASON_DAYS, SEASONS, WEATHER } from '../js/data/climate.js';
import { tick } from '../js/simulation/engine.js';
import { forceWeather, seasonOf, weatherName } from '../js/simulation/weather.js';
import { generateWorld } from '../js/world/generator.js';
import { isDamp } from '../js/world/grid.js';
import { isValidWorld } from '../js/world/validate.js';
import { levelsFor } from '../js/audio/mixer.js';
import { alive, run } from './helpers.js';

const empty = (seed) => Object.assign(generateWorld(seed), { organisms: [] });
const grassOn = (world, damp) => world.cells.reduce((sum, c, i) => sum + (isDamp(world, i) === damp ? c.grass : 0), 0);

test('seasons follow each other and repeat every year', () => {
  const year = SEASON_DAYS * SEASONS.length;
  assert.deepEqual([1, 16, 31, 46, 61].map((d) => seasonOf(d).id), ['spring', 'summer', 'autumn', 'winter', 'spring']);
  assert.equal(seasonOf(year).id, 'winter');
});

test('a year brings every weather, in its own season, with cold winters and warm summers', () => {
  const heat = {}, seen = new Set();
  for (let seed = 0; seed < 8; seed++) {
    const world = empty(seed);
    for (let i = 0; i < 24 * SEASON_DAYS * 4 - 8; i++) {
      tick(world);
      const { weather, clock } = world;
      const season = seasonOf(clock.day);
      (heat[season.id] ??= []).push(weather.temperature);
      seen.add(weather.type).add(weatherName(weather));
      if (clock.hour > 0) assert.ok(weather.type in season.chances, `${weather.type} in ${season.id}`);
      assert.ok(weather.water >= 0 && weather.water <= 1.25 && weather.snow >= 0 && weather.snow <= 1);
    }
  }
  const mean = (list) => list.reduce((a, b) => a + b) / list.length;
  assert.ok(mean(heat.winter) < 6 && mean(heat.summer) > 20);
  for (const type of [...Object.keys(WEATHER), 'Snow']) assert.ok(seen.has(type), `never saw ${type}`);
});

test('rain wets the ground, and drought withers grass except near water', () => {
  const wet = empty(3), dry = empty(3);
  wet.weather.water = 0.3;
  forceWeather(wet, 'rain');
  run(wet, 24);
  assert.ok(wet.weather.water > 0.6);

  run(dry, 24 * 10);
  const before = { damp: grassOn(dry, true), open: grassOn(dry, false) };
  forceWeather(dry, 'drought');
  run(dry, 24 * 20);
  assert.ok(dry.weather.water < 0.1);
  assert.ok(grassOn(dry, false) < before.open * 0.5, 'open grass withers');
  assert.ok(grassOn(dry, true) > before.damp * 0.85, 'shores stay green');
  forceWeather(dry, null);
});

test('winter slows growth compared with spring', () => {
  const growth = (day) => {
    const world = empty(5);
    Object.assign(world.clock, { day, tick: (day - 1) * 24 });
    world.weather.temperature = seasonOf(day).temperature;
    forceWeather(world, 'cloudy');
    for (const c of world.cells) c.grass = c.grassMax * 0.3;
    const start = grassOn(world, false);
    return grassOn(run(world, 24 * 6), false) - start;
  };
  assert.ok(growth(47) < growth(2) * 0.6);
});

test('forced weather holds until released, and survives a save', () => {
  const world = structuredClone(empty(6));
  forceWeather(world, 'storm');
  assert.ok(isValidWorld(run(world, 24 * 20)));
  assert.equal(world.weather.type, 'storm');
  forceWeather(world, null);
  tick(world);
  assert.notEqual(world.weather.type, 'storm');
});

test('a long drought thins out the rabbits', () => {
  const after = (force) => {
    const world = run(generateWorld(2), 24 * 16);
    if (force) forceWeather(world, force);
    return alive(run(world, 24 * 24), 'rabbit').length;
  };
  assert.ok(after('drought') < after(null) * 0.8);
});

test('sound follows the weather, and stops with the simulation', () => {
  const heard = (type, temperature = 12, running = true) => levelsFor({ type, temperature, strength: RAIN.usual, rain: { rain: RAIN.usual, storm: RAIN.storm }[type] ?? 0 }, running);
  assert.ok(heard('storm').wind > heard('rain').wind && heard('rain').wind > heard('sunny').wind);
  assert.ok(heard('storm').rain > heard('rain').rain);
  assert.equal(heard('sunny').rain, 0);
  assert.equal(heard('rain', -3).rain, 0, 'snow is silent');
  assert.ok(Object.values(heard('storm', 12, false)).every((level) => level === 0));
  assert.ok(heard('storm').roar > heard('rain').roar && heard('storm').rumble > 0 && heard('rain').rumble === 0);
});
