import test from 'node:test';
import assert from 'node:assert/strict';
import { RAIN } from '../js/data/rain.js';
import { SEASON_DAYS, SEASONS, WEATHER } from '../js/data/climate.js';
import { tick } from '../js/simulation/engine.js';
import { cloudKinds, cloudOf, forceWeather, lightOf, seasonOf, weatherName } from '../js/simulation/weather.js';
import { isDamp } from '../js/world/grid.js';
import { isValidWorld } from '../js/world/validate.js';
import { levelsFor } from '../js/audio/mixer.js';
import { alive, run, smallWorld } from './helpers.js';

const empty = (seed) => Object.assign(smallWorld(seed), { organisms: [] });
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
  // Snow and blizzards of their own belong to cold places. Here, rain falls as snow in winter.
  const here = new Set(SEASONS.flatMap((season) => Object.keys(season.chances)));
  for (const type of [...here, 'Snow']) assert.ok(seen.has(type), `never saw ${type}`);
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
    const world = run(smallWorld(2), 24 * 16);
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

test('clouds gather before rain, and shade the land', () => {
  let spells = 0;
  for (let seed = 0; seed < 4; seed++) {
    const world = empty(seed);
    for (let i = 0; i < 24 * 40; i++) {
      const before = { ...world.weather };
      tick(world);
      const { weather } = world;
      assert.ok(weather.cloud >= 0 && weather.cloud <= 1);
      if (weather.rain > 0 && before.rain === 0) { spells += 1; assert.ok(weather.cloud > 0.32, `rain from ${weather.cloud}`); }
      if (weather.type !== before.type) assert.equal(weather.type, before.next?.type ?? weather.type, 'the signs were right');
      for (const share of Object.values(cloudKinds(weather, world.clock.hour))) assert.ok(share >= 0 && share <= 1);
    }
  }
  assert.ok(spells > 5);
  const sky = (type) => { const world = empty(2); forceWeather(world, type); return run(world, 24).weather; };
  const [clear, grey, storm] = ['sunny', 'cloudy', 'storm'].map(sky);
  assert.ok(lightOf(clear) > 0.98 && lightOf(grey) < 0.75 && lightOf(storm) < 0.4);
  assert.ok(cloudKinds(storm, 14).cumulonimbus > 0.9 && cloudKinds(clear, 14).cumulus > 0.3);
  assert.equal(cloudKinds(clear, 14).cumulonimbus, 0);
  assert.ok(cloudOf({ type: 'storm', strength: 1 }) > 0.9, 'old saves have clouds too');
});

test('clouds even out day and night', () => {
  const swing = (type) => {
    const world = empty(4);
    forceWeather(world, type);
    run(world, 48);
    const heat = [];
    for (let i = 0; i < 24; i++) heat.push(run(world, 1).weather.temperature);
    return Math.max(...heat) - Math.min(...heat);
  };
  assert.ok(swing('cloudy') < swing('sunny') * 0.85);
});
