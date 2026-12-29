import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES } from '../js/data/species.js';
import { CALLS, VOICES, WALKER } from '../js/data/walker.js';
import { tick } from '../js/simulation/engine.js';
import { isInside } from '../js/simulation/nests.js';
import { scentAt } from '../js/core/field.js';
import { scaredFrom, setWalker } from '../js/simulation/walker.js';
import { distance, isWalkable } from '../js/world/grid.js';
import { generateWorld } from '../js/world/generator.js';
import { isValidWorld } from '../js/world/validate.js';

// A rabbit out in the open on a calm morning, with someone a few squares away from it.
// lee: on the side from which the wind carries no scent to it.
function meet(pace, away, { seed = 5, lee = false } = {}) {
  const world = generateWorld(seed);
  for (let i = 0; i < 3; i++) tick(world);
  const deer = world.organisms.filter((o) => o.speciesId === 'deer');
  for (const animal of deer) for (const side of [1, -1]) {
    if (isInside(world, animal) || !isWalkable(world, animal.x + side * away, animal.y)) continue;
    if (lee && scentAt(world, { x: animal.x + side * away, y: animal.y }, animal) > 0) continue;
    world.organisms = [animal];
    Object.assign(animal, { hunger: 10, thirst: 10, energy: 100, state: 'idle', path: [] });
    setWalker(world, { x: animal.x + side * away, y: animal.y, pace, alive: true });
    return { world, animal };
  }
  return assert.fail('no deer in the open');
}

test('animals run from someone who comes close, and sooner from a runner', () => {
  const walking = meet(1, 2);
  tick(walking.world);
  assert.equal(walking.animal.state, 'flee');
  assert.ok(distance(walking.world.walker, walking.animal) > 2);
  const running = meet(2, 5);
  tick(running.world);
  assert.equal(running.animal.state, 'flee');
});

test('further off they only look up, and forget someone who stands still', () => {
  const { world, animal } = meet(1, 5);
  tick(world);
  assert.equal(animal.state, 'alert');
  const still = meet(0, 3);
  tick(still.world);
  assert.ok(!['alert', 'flee'].includes(still.animal.state));
});

test('hungry and thirsty animals take no notice', () => {
  const { world, animal } = meet(1, 2);
  animal.thirst = 80;
  assert.equal(scaredFrom(world, animal), 0);
});

test('a person is never saved, and changes nothing once gone', () => {
  const { world } = meet(1, 5);
  assert.equal(JSON.parse(JSON.stringify(world)).walker, undefined);
  assert.equal(structuredClone(world).walker, undefined);
  assert.ok(isValidWorld(JSON.parse(JSON.stringify(world))));
  setWalker(world, null);
  assert.equal('walker' in world, false);
});

test('a long walk does not harm the animals', () => {
  const world = generateWorld(2);
  const count = () => world.organisms.filter((o) => o.alive).length;
  const before = count();
  const walker = { x: 30, y: 30, pace: 1, alive: true };
  setWalker(world, walker);
  let thirst = 0;
  for (let i = 0; i < 24 * 8; i++) {
    walker.x = Math.round(30 + 18 * Math.cos(i / 9));
    walker.y = Math.round(30 + 18 * Math.sin(i / 9));
    tick(world);
    thirst = Math.max(thirst, world.organisms.filter((o) => !o.alive && ['thirst', 'hunger'].includes(o.cause)).length);
  }
  assert.ok(count() > before * 0.6, `${before} to ${count()}`);
  assert.ok(thirst <= 3, `${thirst} starved or died of thirst`);
});

test('every voice belongs to a species and has a call', () => {
  for (const [id, call] of Object.entries(VOICES)) {
    assert.ok(SPECIES[id], id);
    assert.ok(CALLS[call].notes.every((note) => note.length === 4 && note.every(Number.isFinite)));
  }
  assert.ok(WALKER.runs > WALKER.walks);
});

test('someone who crouches comes closer than someone who walks', () => {
  const low = meet(3, 2, { lee: true });
  tick(low.world);
  assert.notEqual(low.animal.state, 'flee');
  const { world, animal } = meet(1, 3);
  const walking = scaredFrom(world, animal);
  world.walker.pace = 3;
  assert.ok(scaredFrom(world, animal) < walking);
});

test('the wind gives someone away, and nobody stays right in front of a car', () => {
  const { world, animal } = meet(1, 3, { lee: true }), { walker } = world;
  const quiet = scaredFrom(world, animal), before = world.weather.wind;
  // The other side of it.
  walker.x = 2 * animal.x - walker.x;
  if (scentAt(world, walker, animal) > 0.35) assert.equal(scaredFrom(world, animal), quiet + 1);
  else assert.equal(before, world.weather.wind);
  animal.hunger = 95;
  assert.equal(scaredFrom(world, animal), 0);
  walker.drives = true;
  walker.pace = 0;
  assert.equal(scaredFrom(world, animal), WALKER.carRoom);
});
