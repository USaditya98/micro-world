import test from 'node:test';
import assert from 'node:assert/strict';
import { WATER } from '../js/data/water.js';
import { tick } from '../js/simulation/engine.js';
import { generateWorld } from '../js/world/generator.js';
import { cellAt, isIce, isWalkable, isWet, streamNear } from '../js/world/grid.js';
import { migrate } from '../js/world/migrate.js';
import { isValidWorld } from '../js/world/validate.js';
import { alive, run, worldWith } from './helpers.js';

const winter = (seed, counts) => {
  const world = worldWith(seed, counts);
  world.clock = { tick: 24 * 50, day: 51, hour: 0 };
  world.water.temperature = 2;
  return world;
};
const spots = (world, check) => world.cells.flatMap((cell, i) => {
  const x = i % world.size, y = Math.floor(i / world.size);
  return check(cell, x, y) ? [{ x, y }] : [];
});

test('lakes freeze in lasting cold, bear animals, and thaw again, while streams stay open', () => {
  const world = winter(4, {});
  const lake = spots(world, (cell, x, y) => isWet(world, cell) && cell.type === 'water' && streamNear(world, x, y) === null)[0];
  assert.equal(isWalkable(world, lake.x, lake.y), false);
  world.water.ice = 0.9;
  world.water.frozen = true;
  assert.ok(isIce(world, lake.x, lake.y) && isWalkable(world, lake.x, lake.y));
  for (const { x, y } of spots(world, (cell, cx, cy) => isWet(world, cell) && streamNear(world, cx, cy) !== null)) assert.equal(isIce(world, x, y), false);
  assert.ok(isValidWorld(structuredClone(world)));
  world.water.ice = 0;
  world.water.frozen = false;
  assert.equal(isWalkable(world, lake.x, lake.y), false);
});

test('a real winter freezes the lakes, every fish but the old lives through it, and spring thaws them', () => {
  const world = winter(1, {});
  const fish = world.fish.length;
  let frozen = 0;
  for (let i = 0; i < 24 * 20; i++) { tick(world); if (world.water.frozen) frozen++; }
  assert.ok(frozen > 24, `${frozen} frozen hours`);
  assert.equal(world.water.frozen, false);
  assert.ok(world.fish.filter((f) => f.alive).length > fish * 0.6);
});

test('when the ice breaks up, no animal is left standing in the water', () => {
  const world = winter(6, { rabbit: 10, deer: 4 });
  world.water.ice = WATER.breaks + 0.01;
  world.water.frozen = true;
  const ice = spots(world, (cell, x, y) => isIce(world, x, y));
  alive(world, 'rabbit').forEach((animal, i) => Object.assign(animal, { ...ice[i * 3], path: [], trail: [{ ...ice[i * 3] }] }));
  world.water.temperature = 8;
  world.weather.temperature = 12;
  for (let i = 0; i < 48 && world.water.frozen; i++) tick(world);
  assert.equal(world.water.frozen, false);
  for (const o of world.organisms.filter((a) => a.alive && a.speciesId !== 'owl')) assert.equal(isWet(world, cellAt(world, o.x, o.y)), false);
  assert.ok(isValidWorld(structuredClone(world)));
});

test('thirsty animals eat snow when the lakes are frozen', () => {
  const world = winter(9, { rabbit: 1 });
  Object.assign(world.water, { ice: 1, frozen: true });
  world.weather.snow = 0.8;
  const [rabbit] = alive(world, 'rabbit');
  Object.assign(rabbit, { thirst: 80, hunger: 5, energy: 90 });
  const seen = new Set();
  for (let i = 0; i < 12; i++) { world.weather.snow = 0.8; tick(world); seen.add(rabbit.state); }
  assert.ok(seen.has('eat_snow') || seen.has('drink'), [...seen].join());
  assert.ok(rabbit.alive && rabbit.thirst < 80);
});

test('a save from before ice gains ice and plays on', () => {
  const old = run(generateWorld(12), 30);
  old.version = 10;
  delete old.water.ice;
  delete old.water.frozen;
  const world = migrate(old);
  assert.ok(isValidWorld(world));
  assert.equal(world.water.ice, 0);
  assert.ok(isValidWorld(run(world, 48)));
});
