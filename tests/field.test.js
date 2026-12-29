import assert from 'node:assert/strict';
import test from 'node:test';
import { ambientAt, footingOf, placeName, scentAt, soundOfStep, windAt } from '../js/core/field.js';
import { WIND } from '../js/data/trees.js';
import { deepened, drawnHeight } from '../js/rendering/bed.js';
import { WATER_LEVEL } from '../js/config.js';
import { tick } from '../js/simulation/engine.js';
import { generateWorld } from '../js/world/generator.js';

const morning = () => { const world = generateWorld(5); for (let i = 0; i < 4; i++) tick(world); Object.assign(world.weather, { type: 'sunny', rain: 0, wet: 0, snow: 0, strength: 0 }); return world; };
const squares = (world) => world.cells.map((cell, i) => ({ cell, x: (i % world.size) + 0.5, y: Math.floor(i / world.size) + 0.5 })).filter(({ cell }) => cell);

test('the wind carries scent one way only, and none when it is still', () => {
  const world = morning(), me = { x: 20, y: 20 };
  world.weather.type = 'windy';
  const with_ = { x: 20 + WIND.x * 4, y: 20 + WIND.y * 4 }, against = { x: 20 - WIND.x * 4, y: 20 - WIND.y * 4 };
  assert.ok(scentAt(world, me, with_) > 0.9);
  assert.ok(scentAt(world, me, against) < -0.9);
  const rabbit = world.organisms.find((o) => o.speciesId === 'rabbit' && o.alive);
  world.organisms = [Object.assign(rabbit, { x: Math.round(with_.x), y: Math.round(with_.y) })];
  assert.equal(windAt(world, me).risky, true);
  Object.assign(rabbit, { x: Math.round(against.x), y: Math.round(against.y) });
  assert.equal(windAt(world, me).risky, false);
  assert.match(windAt(world, me).says, /Downwind/);
  // Birds do not mind it.
  rabbit.speciesId = 'owl';
  assert.equal(windAt(world, me).risky, undefined);
});

test('every square has a name and a footing, and rain and snow change it', () => {
  const world = morning();
  for (const { x, y } of squares(world)) {
    assert.ok(placeName(world, x, y).length > 4);
    assert.ok(footingOf(world, x, y).every((word) => word?.length > 3));
  }
  const rock = squares(world).find(({ cell }) => cell.type === 'rock');
  assert.equal(footingOf(world, rock.x, rock.y)[1], 'Firm footing');
  world.weather.wet = 0.8;
  assert.equal(footingOf(world, rock.x, rock.y)[1], 'Slippery');
  Object.assign(world.weather, { wet: 0, snow: 0.8 });
  assert.equal(footingOf(world, rock.x, rock.y)[0], 'Deep snow');
});

test('sounds add up as they do in nature, and an engine drowns the birds', () => {
  const world = morning();
  world.clock.hour = 10;
  const quiet = ambientAt(world, {}), running = ambientAt(world, { pace: 2, moving: true }), driving = ambientAt(world, { engine: 3 });
  assert.ok(quiet.loud > 15 && quiet.loud < 40, `${quiet.loud}`);
  assert.ok(running.loud > quiet.loud && driving.loud > running.loud);
  assert.equal(driving.says, 'Diesel engine');
  // A jeep that stands still leaves the forest to be heard.
  assert.equal(ambientAt(world, { engine: 0 }).loud, quiet.loud);
  assert.equal(ambientAt(world, { water: 1 }).says, 'Water nearby');
  world.weather.type = 'storm';
  assert.ok(ambientAt(world, {}).loud > 60);
});

test('lakes are drawn deeper in the middle, and nothing on land moves', () => {
  let last = -1;
  for (let under = 0; under < 2; under += 0.05) { assert.ok(deepened(under) > last && deepened(under) >= under); last = deepened(under); }
  for (const h of [WATER_LEVEL, WATER_LEVEL + 0.4, WATER_LEVEL + 5]) assert.equal(drawnHeight(h), h);
  assert.ok(drawnHeight(WATER_LEVEL - 0.6) < WATER_LEVEL - 0.6);
});

test('a step sounds like what is underfoot', () => {
  const world = morning(), { x, y, cell } = squares(world).find(({ cell: one, x: a, y: b }) => one.type === 'soil' && !one.tree && !/Shallow|Stream/.test(footingOf(world, a, b)[0]));
  Object.assign(cell, { grass: 0.5, litter: 0, puddle: 0, soak: 0, ash: 0 });
  assert.equal(soundOfStep(world, x, y), 'grass');
  cell.litter = 0.3;
  assert.equal(soundOfStep(world, x, y), 'leaves');
  // Wet leaves do not rustle, and wet grass is not mud.
  world.weather.wet = 0.9;
  assert.equal(soundOfStep(world, x, y), 'grass');
  assert.equal(footingOf(world, x, y)[0], 'Wet grass');
  cell.grass = 0.1;
  assert.equal(soundOfStep(world, x, y), 'mud');
  cell.puddle = 0.6;
  assert.equal(soundOfStep(world, x, y), 'puddle');
  world.weather.snow = 0.8;
  assert.equal(soundOfStep(world, x, y), 'snow');
  assert.equal(soundOfStep(world, -5, 3), 'grass');
});
