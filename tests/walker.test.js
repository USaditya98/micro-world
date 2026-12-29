import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES } from '../js/data/species.js';
import { temperOf, WARNINGS } from '../js/data/tempers.js';
import { warningOf } from '../js/data/voices.js';
import { CALLS, VOICES, WALKER } from '../js/data/walker.js';
import { tick } from '../js/simulation/engine.js';
import { isInside } from '../js/simulation/nests.js';
import { scentAt } from '../js/core/field.js';
import { noticeWalker, reactionTo, scaredFrom, setWalker } from '../js/simulation/walker.js';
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

// One grown animal of a kind, alone on open ground, with someone some squares away from it.
function face(id, pace, away, more = {}) {
  const { world, animal } = meet(1, 6, { lee: true });
  Object.assign(animal, { speciesId: id, sex: 'male', age: SPECIES[id].maturity + 100, hunger: 10, thirst: 10, state: 'idle' }, more);
  // Not one that is bolder or shyer than others, and not a breath of wind.
  delete animal.genes;
  world.weather.wind = 0;
  Object.assign(world.walker, { x: animal.x + (world.walker.x > animal.x ? away : -away), pace });
  return { world, animal, walker: world.walker };
}
const reaction = (...args) => { const { world, animal } = face(...args); return reactionTo(world, animal); };

test('elephants warn someone, let them come closer than a deer does, and walk away without running', () => {
  const { world, animal } = face('asian_elephant', 1, 3), deer = face('deer', 1, 3);
  assert.equal(reactionTo(world, animal), 'warn');
  assert.ok(scaredFrom(world, animal) < scaredFrom(deer.world, deer.animal));
  const { x, y } = animal;
  tick(world);
  assert.equal(animal.state, 'warn');
  assert.deepEqual([animal.x, animal.y], [x, y]);
  assert.equal(reaction('asian_elephant', 1, 1), 'leave');
  assert.equal(reaction('asian_elephant', 2, 2), 'leave');
});

test('big cats stare, then growl, then leave, and run only from a runner', () => {
  assert.deepEqual([9, 6, 4, 2].map((away) => reaction('tiger', 1, away)), [null, 'stare', 'warn', 'leave']);
  assert.equal(reaction('tiger', 2, 4), 'flee');
  const { world, animal, walker } = face('tiger', 1, 2), before = distance(walker, animal);
  tick(world);
  assert.equal(animal.state, 'leave');
  assert.ok(distance(walker, animal) > before);
});

test('calm animals carry on until someone is almost too close', () => {
  assert.equal(reaction('deer', 1, 4), 'alert');
  assert.equal(reaction('camel', 1, 4), null);
  assert.equal(reaction('camel', 1, 1), 'leave');
  assert.equal(reaction('duck', 1, 4), null);
});

test('mothers warn from further off, and the young always run', () => {
  const { world, animal, walker } = face('asian_elephant', 1, 5, { sex: 'female' });
  assert.notEqual(reactionTo(world, animal), 'warn');
  const calf = { ...structuredClone(animal), id: 'calf', age: 1, mother: animal.id };
  world.organisms.push(calf);
  assert.equal(reactionTo(world, animal), 'warn');
  walker.x = calf.x + 2;
  assert.equal(reactionTo(world, calf), 'flee');
});

test('even the largest keep clear of a car, and nobody minds someone far away or standing still', () => {
  const { world, animal, walker } = face('asian_elephant', 4, 2);
  walker.drives = true;
  assert.equal(reactionTo(world, animal), 'leave');
  walker.pace = 2;
  assert.equal(reactionTo(world, animal), 'flee');
  for (const id of ['tiger', 'gaur', 'deer']) {
    assert.equal(reaction(id, 0, 3), null);
    assert.equal(reaction(id, 1, WALKER.minds + 1), null);
  }
});

test('every warning has words and a sound', () => {
  for (const id of Object.keys(SPECIES)) {
    const { warns, closer } = temperOf(id);
    assert.ok(closer >= 0 && closer <= 2, id);
    if (!warns) { assert.equal(warningOf(id), null); continue; }
    assert.ok(WARNINGS[warns], id);
    assert.ok(warningOf(id).every((note) => note.length === 4 && note.every(Number.isFinite)), id);
  }
  for (const id of ['asian_elephant', 'african_elephant', 'gaur', 'tiger', 'lion', 'king_cobra']) assert.ok(temperOf(id).warns, id);
});

test('they look up, stare and warn at once, and calm down only with the hour', () => {
  const { world, animal, walker } = face('tiger', 1, 6), { x, y } = animal, side = Math.sign(walker.x - x);
  noticeWalker(world);
  assert.equal(animal.state, 'stare');
  walker.x = x + side * 4;
  noticeWalker(world);
  assert.equal(animal.state, 'warn');
  walker.x = x + side * 6;
  noticeWalker(world);
  assert.equal(animal.state, 'warn');
  assert.deepEqual([animal.x, animal.y], [x, y]);
  // Those with something more urgent to do are left to it.
  animal.state = 'flee';
  noticeWalker(world);
  assert.equal(animal.state, 'flee');
  setWalker(world, null);
  animal.state = 'idle';
  noticeWalker(world);
  assert.equal(animal.state, 'idle');
});

test('after a warning they calm down hour by hour while someone stands still', () => {
  const { world, animal } = face('tiger', 0, 4, { state: 'warn' });
  tick(world);
  assert.equal(animal.state, 'stare');
  tick(world);
  assert.equal(animal.state, 'alert');
  tick(world);
  assert.ok(!['stare', 'alert', 'warn'].includes(animal.state));
});
