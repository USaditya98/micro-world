import assert from 'node:assert/strict';
import test from 'node:test';
import { tick } from '../js/simulation/engine.js';
import { diversityOf, genesOf, inbreedingOf, inherit, kinship, natureOf } from '../js/simulation/traits.js';
import { generateWorld } from '../js/world/generator.js';
import { isValidWorld } from '../js/world/validate.js';
import { alive, run } from './helpers.js';

const place = { seed: 7, clock: { day: 1 }, weather: { temperature: 15, snow: 0 }, organisms: [] };
const child = (id, mother, father) => {
  const baby = { id, lifespan: 1000 };
  inherit(place, baby, mother, { genes: genesOf(father), generation: 1 });
  return baby;
};
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

test('young of strangers are not inbred, and young of brothers and sisters are about a quarter', () => {
  const mother = { id: 'a' }, father = { id: 'b' };
  assert.equal(kinship(mother, father), 0);
  const litter = Array.from({ length: 60 }, (_, i) => child(`kid_${i}`, mother, father));
  assert.ok(litter.every((baby) => inbreedingOf(baby) === 0 && baby.lifespan === 1000));
  const close = [];
  for (let i = 0; i + 1 < litter.length; i += 2) for (let k = 0; k < 20; k++) close.push(child(`close_${i}_${k}`, litter[i], litter[i + 1]));
  assert.ok(Math.abs(mean(close.map(inbreedingOf)) - 0.25) < 0.05);
  const worst = close.sort((x, y) => inbreedingOf(y) - inbreedingOf(x))[0];
  assert.ok(worst.lifespan < 1000 && natureOf(worst).inbreeding === inbreedingOf(worst));
  assert.ok(diversityOf(litter) < diversityOf(Array.from({ length: 60 }, (_, i) => ({ id: `wild_${i}` }))));
});

// Everything these instincts do, seen over a few weeks in whole worlds.
test('animals stalk, warn each other, play and protect their young', () => {
  const seen = new Set();
  let driven = 0, parched = 0;
  for (const world of [generateWorld(4), generateWorld(2, 'Test', undefined, 'temperate')]) {
    for (let i = 0; i < 24 * 40; i++) {
      tick(world, (name) => { if (name === 'protected') driven += 1; if (name === 'cause:thirst') parched += 1; });
      for (const o of world.organisms) if (o.alive) seen.add(o.state);
    }
    assert.ok(isValidWorld(structuredClone(world)));
  }
  for (const state of ['stalk', 'hunt', 'alert', 'play', 'protect']) assert.ok(seen.has(state), state);
  assert.ok(driven > 0);
  // Warnings must not keep animals in hiding until they die of thirst.
  assert.ok(parched < 15, String(parched));
});

test('a loud crash sends animals nearby running, and those far away stay calm', () => {
  const world = generateWorld(6);
  world.organisms = alive(world, 'deer').slice(0, 2);
  const [near, far] = world.organisms;
  for (const o of world.organisms) Object.assign(o, { hunger: 0, thirst: 0, energy: 100 });
  const spot = world.cells.map((cell, i) => ({ cell, x: i % world.size, y: Math.floor(i / world.size) }))
    .filter(({ cell, x, y }) => cell.type === 'soil' && !cell.tree && Math.hypot(x - near.x, y - near.y) > 15)[0];
  Object.assign(far, { x: spot.x, y: spot.y });
  world.noise = { x: near.x + 1, y: near.y, tick: world.clock.tick };
  const before = Math.hypot(near.x - world.noise.x, near.y - world.noise.y);
  tick(world);
  assert.equal(near.state, 'startled');
  assert.notEqual(far.state, 'startled');
  assert.ok(Math.hypot(near.x - world.noise.x, near.y - world.noise.y) > before);
});

test('saves from before family marks still open and go on', () => {
  const world = run(generateWorld(9), 24 * 12);
  for (const o of world.organisms) if (o.genes) delete o.genes.line;
  const old = JSON.parse(JSON.stringify(world));
  assert.ok(isValidWorld(old));
  assert.ok(isValidWorld(run(old, 24 * 6)));
});
