import test from 'node:test';
import assert from 'node:assert/strict';
import { SEASON_DAYS } from '../js/data/climate.js';
import { tick } from '../js/simulation/engine.js';
import { airOf, humidityOf, updateAtmosphere } from '../js/simulation/atmosphere.js';
import { forceWeather, seasonOf } from '../js/simulation/weather.js';
import { isValidWorld } from '../js/world/validate.js';
import { run, smallWorld } from './helpers.js';

const empty = (seed) => Object.assign(smallWorld(seed), { organisms: [] });
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

// A year of hours: what the air was like, by season and hour.
function year(seeds) {
  const by = {};
  for (const seed of seeds) {
    const world = empty(seed);
    for (let i = 0; i < 24 * SEASON_DAYS * 4 - 8; i++) {
      tick(world);
      const air = airOf(world);
      for (const [key, value] of Object.entries(air)) assert.ok(value >= 0 && value <= 1, `${key} is ${value}`);
      ((by[seasonOf(world.clock.day).id] ??= [])[world.clock.hour] ??= []).push(air);
    }
  }
  return (season, hour, key) => mean(by[season][hour].map((air) => air[key]));
}
const at = year([1, 2, 3]);

test('fog and dew come in the morning and are gone by the afternoon, in every season', () => {
  for (const season of ['spring', 'summer', 'autumn', 'winter']) {
    assert.ok(at(season, 6, 'fog') > at(season, 14, 'fog') * 4, `${season} fog`);
    assert.ok(at(season, 14, 'fog') < 0.05, `${season} afternoon fog`);
    assert.ok(at(season, 6, 'dew') > at(season, 15, 'dew') * 1.5, `${season} dew`);
    assert.ok(at(season, 6, 'humidity') > at(season, 15, 'humidity'), `${season} humidity`);
  }
});

test('each season has its own air', () => {
  assert.ok(at('autumn', 6, 'fog') > at('spring', 6, 'fog'));
  assert.ok(at('spring', 6, 'fog') > at('summer', 6, 'fog'));
  assert.ok(at('autumn', 6, 'mist') > at('summer', 6, 'mist'));
  assert.ok(at('winter', 6, 'frost') > 0.4 && at('summer', 6, 'frost') === 0);
});

test('rain makes the air humid, and drought dries it', () => {
  const after = (type) => {
    const world = empty(4);
    run(world, 24 * 20);
    forceWeather(world, type);
    const list = [];
    for (let i = 0; i < 48; i++) { tick(world); list.push(humidityOf(world)); }
    return mean(list.slice(24));
  };
  const rain = after('rain'), sunny = after('sunny'), drought = after('drought');
  assert.ok(rain > sunny + 0.05 && sunny > drought + 0.05, `${rain} ${sunny} ${drought}`);
});

test('strong wind keeps fog away', () => {
  const world = empty(5);
  run(world, 24 * 32);
  forceWeather(world, 'storm');
  run(world, 24);
  for (let i = 0; i < 24; i++) { tick(world); assert.ok(world.weather.fog < 0.1); }
});

test('the air changes nothing else, and uses no chance', () => {
  const world = smallWorld(6);
  run(world, 30);
  const rest = () => { const { vapour, fog, mist, dew, ...weather } = world.weather; return JSON.stringify({ ...world, weather }); };
  const before = rest();
  for (let i = 0; i < 50; i++) updateAtmosphere(world);
  assert.equal(rest(), before);
});

test('saves from before there was humidity still open and go on', () => {
  const world = smallWorld(7);
  run(world, 10);
  for (const key of ['vapour', 'fog', 'mist', 'dew']) delete world.weather[key];
  assert.ok(isValidWorld(world));
  tick(world);
  assert.ok(isValidWorld(world) && humidityOf(world) > 0);
  world.weather.fog = 'thick';
  assert.ok(!isValidWorld(world));
});
