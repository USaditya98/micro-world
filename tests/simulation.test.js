import { natureOf } from '../js/simulation/traits.js';
import { HOME } from '../js/data/biomes.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_EVENTS, MAX_HISTORY } from '../js/config.js';
import { SPECIES } from '../js/data/species.js';
import { tick } from '../js/simulation/engine.js';
import { generateWorld } from '../js/world/generator.js';
import { canBeAt, distance, isShore } from '../js/world/grid.js';
import { alive, run, runUntil, worldWith } from './helpers.js';

const deaths = (world, cause) => world.events.filter((e) => e.type === 'death' && e.cause === cause);

test('the same seed gives the same world and the same future', () => {
  assert.deepEqual(run(generateWorld(8492), 500), run(generateWorld(8492), 500));
  assert.notDeepEqual(generateWorld(1).heights, generateWorld(2).heights);
});

test('a reloaded save continues exactly like an uninterrupted world', () => {
  const saved = structuredClone(run(generateWorld(7), 333));
  assert.deepEqual(run(saved, 400), run(generateWorld(7), 733));
});

test('animals stay where they can be, keep to their speed and respect every limit', () => {
  const world = generateWorld(11);
  const seen = new Set();
  for (let i = 0; i < 1000; i++) {
    const before = new Map(world.organisms.map((o) => [o.id, { x: o.x, y: o.y }]));
    const { shore, frozen } = world.water;
    tick(world);
    // Rising water and breaking ice push animals back onto land.
    const pushed = world.water.shore !== shore || world.water.frozen !== frozen;
    for (const o of world.organisms) {
      const { fleeSpeed = 0, huntSpeed = 0, speed } = SPECIES[o.speciesId];
      seen.add(o.state);
      assert.ok(canBeAt(world, SPECIES[o.speciesId], o.x, o.y));
      if (before.has(o.id) && !pushed) assert.ok(distance(o, before.get(o.id)) <= Math.max(speed, fleeSpeed, huntSpeed) + (natureOf(o).extraStep ? 1 : 0));
      for (const key of ['health', 'energy', 'hunger', 'thirst']) assert.ok(o[key] >= 0 && o[key] <= 100);
    }
    for (const s of HOME.animals.map((id) => SPECIES[id])) assert.ok(alive(world, s.id).length <= s.maxPopulation);
  }
  for (const state of ['idle', 'wander', 'search_food', 'search_water', 'eat', 'drink', 'seek_mate', 'flee', 'hunt', 'rest', 'roost', 'dead']) {
    assert.ok(seen.has(state), `never saw ${state}`);
  }
  assert.ok(world.events.length <= MAX_EVENTS && world.history.length <= MAX_HISTORY);
  assert.equal(new Set(world.organisms.map((o) => o.id)).size, world.organisms.length);
});

test('a thirsty animal walks to the shore and drinks', () => {
  const world = worldWith(3, { rabbit: 1 });
  const [rabbit] = world.organisms;
  Object.assign(rabbit, { thirst: 80, hunger: 0 });
  assert.ok(runUntil(world, 40, () => rabbit.state === 'drink'));
  assert.ok(isShore(world, rabbit.x, rabbit.y));
  run(world, 2);
  assert.ok(rabbit.thirst < 40);
});

test('eating removes grass, and grazed grass grows back', () => {
  const world = worldWith(3, { rabbit: 1 });
  const [rabbit] = world.organisms;
  Object.assign(rabbit, { hunger: 60, thirst: 0 });
  assert.ok(runUntil(world, 60, () => rabbit.state === 'eat'));
  const cell = world.cells[rabbit.y * world.size + rabbit.x];
  const grazed = cell.grass;
  assert.ok(grazed < cell.grassMax);
  world.organisms = [];
  run(world, 24 * 20);
  assert.ok(cell.grass > grazed);
});

test('with no grass, rabbits die of hunger and their remains disappear', () => {
  const world = worldWith(4, { rabbit: 3 });
  for (const c of world.cells) { c.grass = 0; c.grassMax = 0; }
  run(world, 150);
  assert.equal(deaths(world, 'hunger').length, 3);
  assert.equal(world.organisms.length, 0);
});

test('animals die of old age at the end of their lifespan', () => {
  const world = worldWith(5, { rabbit: 1 });
  const [rabbit] = world.organisms;
  rabbit.age = rabbit.lifespan - 1;
  tick(world);
  assert.equal(rabbit.alive, false);
  assert.equal(deaths(world, 'age').length, 1);
});

test('a pair breeds, and the young start small beside their mother', () => {
  const world = worldWith(6, { rabbit: 2 });
  assert.deepEqual(world.organisms.map((o) => o.sex), ['female', 'male']);
  Object.assign(world.organisms[1], { x: world.organisms[0].x, y: world.organisms[0].y });
  assert.ok(runUntil(world, 400, () => world.events.some((e) => e.type === 'birth')));
  // Others may have wandered in meanwhile, but only the newborn have no age yet.
  const [mother] = world.organisms, young = alive(world, 'rabbit').filter((o) => o.age === 0);
  const [min, max] = SPECIES.rabbit.litter;
  assert.ok(young.length >= min && young.length <= max);
  for (const kit of young) assert.ok(kit.age === 0 && distance(kit, mother) === 0);
  assert.ok(mother.breedingRest > 0 && !mother.pregnant);
});

test('young animals do not breed', () => {
  const young = worldWith(6, { rabbit: 2 });
  for (const o of young.organisms) o.age = 0;
  run(young, 48);
  assert.ok(young.organisms.every((o) => !o.pregnant));
});

test('a hungry fox hunts, feeds and leaves one rabbit fewer', () => {
  const world = worldWith(8, { rabbit: 1, fox: 1 });
  const [rabbit, fox] = world.organisms;
  Object.assign(fox, { hunger: 70, x: rabbit.x, y: rabbit.y });
  assert.ok(runUntil(world, 200, () => !rabbit.alive));
  assert.equal(rabbit.cause, 'fox');
  assert.ok(fox.hunger < 40);
});

test('rabbits run from a hunting fox', () => {
  let escaped = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const world = worldWith(seed, { rabbit: 1, fox: 1 });
    const [rabbit, fox] = world.organisms;
    Object.assign(fox, { hunger: 70, state: 'hunt', x: rabbit.x, y: rabbit.y });
    tick(world);
    // Some are caught within the hour, however fast they run.
    if (!rabbit.alive) continue;
    assert.equal(rabbit.state, 'flee');
    escaped += 1;
  }
  assert.ok(escaped >= 3);
});

test('a mate arrives for a single-sex species, but never for an extinct one', () => {
  const world = worldWith(9, { fox: 1 });
  Object.assign(world.organisms[0], { lifespan: 99999 });
  const kept = () => Object.assign(world.organisms[0], { hunger: 0, thirst: 0, health: 100 });
  assert.ok(runUntil(world, 24 * 60, () => { kept(); return alive(world, 'fox').length > 1; }));
  assert.notEqual(world.organisms[1].sex, world.organisms[0].sex);
  assert.equal(alive(world, 'rabbit').length, 0);
});
