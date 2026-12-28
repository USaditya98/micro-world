import assert from 'node:assert/strict';
import test from 'node:test';
import { FIRE } from '../js/data/fire.js';
import { TRAITS } from '../js/data/traits.js';
import { tick } from '../js/simulation/engine.js';
import { fireRisk, fuelOf, putOut, startFire } from '../js/simulation/fire.js';
import { oldness, traitOf } from '../js/simulation/traits.js';
import { generateWorld } from '../js/world/generator.js';
import { isValidWorld } from '../js/world/validate.js';

const parched = (seed) => {
  const world = generateWorld(seed);
  world.clock = { day: 20, tick: 19 * 24 + 12, hour: 12 };
  Object.assign(world.weather, { type: 'drought', forced: true, water: 0.2, temperature: 32, wet: 0 });
  return world;
};
const best = (world) => world.cells.reduce((top, _, i) => (fuelOf(world, i) > fuelOf(world, top) ? i : top), 0);
const burnOut = (world) => {
  const burnt = new Set();
  for (let h = 0; world.fire && h < 120; h++) { for (const [i] of world.fire.cells) burnt.add(i); tick(world); }
  return burnt;
};

test('only hot, dry land can burn, and rain ends the risk', () => {
  const world = parched(2);
  assert.ok(fireRisk(world) > 0.8);
  assert.equal(fireRisk({ weather: { ...world.weather, rain: 0.3 } }), 0);
  assert.equal(fireRisk({ weather: { ...world.weather, temperature: 10 } }), 0);
  assert.equal(fireRisk(generateWorld(2)), 0);
});

test('a fire spreads, stays local, and never burns water, rock or sand', () => {
  for (const seed of [2, 5]) {
    const world = parched(seed);
    assert.ok(startFire(world, best(world)));
    const { limit } = world.fire;
    const burnt = burnOut(world);
    assert.equal(world.fire, undefined);
    assert.ok(burnt.size > 5 && burnt.size <= limit + 8, `${burnt.size} of ${limit}`);
    for (const i of burnt) assert.equal(world.cells[i].type, 'soil');
    assert.ok(isValidWorld(JSON.parse(JSON.stringify(world))));
  }
});

test('ash feeds the soil and fades, and the land turns green again', () => {
  const world = parched(2);
  const at = best(world), before = world.cells[at].nutrients;
  startFire(world, at);
  const burnt = burnOut(world);
  assert.ok(world.cells[at].ash > 0.7 && world.cells[at].nutrients > before);
  Object.assign(world.weather, { forced: true, type: 'cloudy', water: 1 });
  for (let h = 0; h < (FIRE.ashDays + 1) * 24; h++) { world.weather.water = 1; tick(world); }
  assert.ok(world.cells.every((cell) => !cell.ash));
  assert.equal(world.ashy, undefined);
  const open = [...burnt].map((i) => world.cells[i]).filter((cell) => cell.grassMax > 0.3);
  assert.ok(open.reduce((sum, cell) => sum + cell.grass / cell.grassMax, 0) / open.length > 0.3);
});

test('animals run from flames, and water puts them out', () => {
  const world = parched(2);
  const besides = (animal) => world.cells.findIndex((_, i) => fuelOf(world, i) > 0.1 && Math.max(Math.abs((i % world.size) - animal.x), Math.abs(Math.floor(i / world.size) - animal.y)) === 2);
  // One that has something to burn beside it.
  const animal = world.organisms.find((o) => o.speciesId === 'deer' && besides(o) >= 0);
  const near = besides(animal);
  assert.ok(startFire(world, near));
  const from = { x: near % world.size, y: Math.floor(near / world.size) };
  const gap = () => Math.hypot(animal.x - from.x, animal.y - from.y);
  const before = gap();
  tick(world);
  assert.equal(animal.state, 'flee');
  assert.ok(gap() > before);
  const flames = world.fire.cells.map(([i]) => ({ x: i % world.size, y: Math.floor(i / world.size) }));
  assert.equal(putOut(world, flames), flames.length);
  assert.equal(world.fire, undefined);
  assert.ok(world.fireRest > world.clock.day);
});

test('birds gather on a body by day and carry it off, and leave it by night', () => {
  const world = generateWorld(3);
  Object.assign(world.weather, { type: 'sunny', forced: true, rain: 0 });
  const rabbit = world.organisms.find((o) => o.speciesId === 'rabbit');
  world.organisms = [rabbit];
  Object.assign(rabbit, { alive: false, state: 'dead', cause: 'age', deadFor: 4, remains: 0.4 });
  const litter = () => world.cells.reduce((sum, cell) => sum + cell.litter, 0);
  assert.ok(litter() >= 0);
  tick(world);
  assert.equal(rabbit.crows, 1);
  tick(world);
  assert.equal(rabbit.crows, 2);
  world.clock.hour = 22;
  tick(world);
  assert.equal(rabbit.crows, undefined);
});

test('a hungry fox eats a body in winter, but looks for prey in summer', () => {
  const setUp = (day) => {
    const world = generateWorld(4);
    world.clock = { day, tick: day * 24 + 22, hour: 22 };
    const fox = world.organisms.find((o) => o.speciesId === 'fox'), body = world.organisms.find((o) => o.speciesId === 'rabbit');
    world.organisms = [fox, body];
    Object.assign(fox, { hunger: 60, age: 400, thirst: 0, energy: 90, mother: null });
    Object.assign(body, { alive: false, state: 'dead', cause: 'age', deadFor: 1, remains: 0.4, x: fox.x, y: fox.y });
    tick(world);
    return fox;
  };
  assert.ok(setUp(50).hunger < 50);
  assert.ok(setUp(20).hunger >= 60);
});

test('traits belong to an animal for life, and most animals have one', () => {
  const ids = Array.from({ length: 2000 }, (_, i) => ({ id: `rabbit_${i}` }));
  const share = ids.filter((animal) => traitOf(animal).name).length / ids.length;
  assert.ok(share > 0.52 && share < 0.68, String(share));
  for (const { name } of Object.values(TRAITS)) assert.ok(ids.filter((animal) => traitOf(animal).name === name).length > 150, name);
  assert.equal(traitOf(ids[5]), traitOf({ id: 'rabbit_5' }));
  assert.equal(oldness({ age: 50, lifespan: 100 }), 0);
  assert.equal(oldness({ age: 100, lifespan: 100 }), 1);
});
