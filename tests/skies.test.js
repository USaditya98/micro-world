import assert from 'node:assert/strict';
import test from 'node:test';
import { WEATHER } from '../js/data/climate.js';
import { AIR } from '../js/data/atmosphere.js';
import { tick } from '../js/simulation/engine.js';
import { forceWeather, isSnowing, weatherName, windOf, windSpeed } from '../js/simulation/weather.js';
import { generateWorld } from '../js/world/generator.js';
import { isValidWorld } from '../js/world/validate.js';

const under = (type, hours, biome = null) => {
  const world = generateWorld(5, 'Test', 48, biome);
  forceWeather(world, type);
  for (let i = 0; i < hours; i++) tick(world);
  return world;
};

test('every kind of weather runs, has a name and can be saved', () => {
  for (const type of Object.keys(WEATHER)) {
    assert.ok(type in AIR.weather, type);
    const world = under(type, 14);
    assert.equal(world.weather.type, type);
    assert.ok(weatherName(world.weather));
    assert.ok(isValidWorld(JSON.parse(JSON.stringify(world))), type);
  }
});

test('snow brings cold and settles, even in a warm place', () => {
  for (const biome of [null, 'savanna']) {
    const { weather } = under('snow', 20, biome);
    assert.ok(isSnowing(weather) && weather.temperature < 1.5 && weather.snow > 0.3, `${biome} ${weather.temperature} ${weather.snow}`);
  }
  assert.ok(under('blizzard', 20).weather.temperature < under('snow', 20).weather.temperature);
});

test('hail is not snow, and beats the grass down', () => {
  const hail = under('hail', 30), cloudy = under('cloudy', 30);
  assert.equal(isSnowing({ ...hail.weather, temperature: 0 }), false);
  const grass = (world) => world.cells.reduce((sum, c) => sum + c.grass, 0);
  assert.ok(grass(hail) < grass(cloudy) * 0.97);
});

test('fog, wind and heat do what they say', () => {
  assert.ok(under('fog', 10).weather.fog > 0.7);
  assert.ok(windOf({ type: 'windy' }) > 0.8);
  const heat = under('heatwave', 40), sunny = under('sunny', 40);
  assert.ok(heat.weather.temperature > sunny.weather.temperature + 4);
  assert.ok(heat.weather.water < sunny.weather.water);
});

test('Natural hands the weather back', () => {
  const world = under('blizzard', 10);
  forceWeather(world, null);
  for (let i = 0; i < 48; i++) tick(world);
  assert.notEqual(world.weather.type, 'blizzard');
  assert.equal(world.weather.forced, false);
});

test('wind speed follows the weather', () => {
  const at = (type) => windSpeed({ weather: { type, strength: 0 }, clock: { tick: 12 } });
  assert.ok(at('fog').speed < 3 && at('fog').name === 'Calm');
  assert.ok(at('sunny').speed < at('cloudy').speed && at('cloudy').speed < at('windy').speed && at('windy').speed < at('storm').speed);
  assert.ok(at('storm').speed > 55 && at('storm').speed < 90);
});
