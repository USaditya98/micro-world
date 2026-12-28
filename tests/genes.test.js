import assert from 'node:assert/strict';
import test from 'node:test';
import { SPECIES } from '../js/data/species.js';
import { TRAITS } from '../js/data/traits.js';
import { tick } from '../js/simulation/engine.js';
import { describeKinds, fatherOf, genesOf, generationOf, inherit, isPure, isReady, natureOf, oldness, recordEvolution } from '../js/simulation/traits.js';
import { generateWorld } from '../js/world/generator.js';
import { isValidWorld } from '../js/world/validate.js';
import { alive, run } from './helpers.js';

const plain = { size: [0.5, 0.5], shade: [0.5, 0.5] };
const world = { seed: 7, clock: { day: 1 }, weather: { temperature: 15, snow: 0 }, organisms: [] };
const young = (mother, father, count = 2000) => Array.from({ length: count }, (_, i) => {
  const baby = { id: `rabbit_${i + 100}` };
  inherit(world, baby, { id: 'mother', genes: mother }, { genes: father, generation: 3 });
  return baby;
});
const share = (animals, trait) => animals.filter((animal) => natureOf(animal).traits.includes(trait)).length / animals.length;
const near = (value, goal, by = 0.05) => assert.ok(Math.abs(value - goal) < by, `${value}, not about ${goal}`);

test('animals without known parents keep the same traits, and most have one', () => {
  const animals = Array.from({ length: 3000 }, (_, i) => ({ id: `rabbit_${i}` }));
  near(animals.filter((animal) => natureOf(animal).traits.length).length / animals.length, 0.94);
  for (const [id, { chance }] of Object.entries(TRAITS)) near(share(animals, id), chance, 0.03);
  assert.deepEqual(genesOf({ id: 'rabbit_5' }), genesOf({ id: 'rabbit_5' }));
  assert.equal(oldness({ age: 50, lifespan: 100 }), 0);
  assert.equal(oldness({ age: 100, lifespan: 100 }), 1);
});

test('young get one copy of each gene from either parent', () => {
  const one = { ...plain, speed: ['swift', ''] }, both = { ...plain, speed: ['swift', 'swift'] };
  near(share(young(one, plain), 'swift'), 0.5);
  near(share(young(one, one), 'swift'), 0.75);
  near(share(young(both, plain), 'swift'), 1);
  near(share(young(plain, plain), 'swift'), 0, 0.02);
  assert.ok(isPure({ id: 'a', genes: both }, 'swift') && !isPure({ id: 'b', genes: one }, 'swift'));
  // One copy each of two opposite traits cancel out.
  assert.deepEqual(natureOf({ id: 'c', genes: { ...plain, nerve: ['bold', 'shy'] } }).traits, []);
  assert.ok(young(one, plain).every((baby) => generationOf(baby) === 4));
});

test('size and shade lie between those of the parents, with small changes', () => {
  const babies = young({ size: [0.8, 0.9], shade: [0.1, 0.1] }, { size: [0.8, 0.9], shade: [0.1, 0.1] });
  const mean = (key) => babies.reduce((sum, baby) => sum + natureOf(baby)[key], 0) / babies.length;
  near(mean('size'), 0.85, 0.02);
  near(mean('shade'), 0.1, 0.02);
  assert.ok(babies.some((baby) => natureOf(baby).size < 0.75) && babies.every((baby) => genesOf(baby).size.every((copy) => copy >= 0 && copy <= 1)));
});

test('now and then a new trait appears', () => {
  const babies = young(plain, plain, 6000);
  const changed = babies.filter((baby) => natureOf(baby).traits.length).length;
  assert.ok(changed > 60 && changed < 600, String(changed));
});

test('the right coat for the weather breeds more readily', () => {
  const days = (coat, temperature) => {
    let ready = 0;
    for (let day = 1; day <= 400; day++) if (isReady({ clock: { day }, weather: { temperature } }, { id: 'deer_1', genes: { ...plain, ...(coat ? { coat: [coat, coat] } : {}) } })) ready += 1;
    return ready / 400;
  };
  assert.equal(days('thick', -5), 1);
  assert.equal(days('thin', 30), 1);
  assert.ok(days('thin', -5) < days('', -5) && days('thick', 30) < days('', 30));
  assert.equal(days('thin', 15), 1);
});

test('a father is remembered until the birth, even when he is gone', () => {
  const place = generateWorld(4);
  const [mother] = alive(place, 'rabbit').filter((o) => o.sex === 'female');
  const father = { id: 'father', genes: { ...plain, stamina: ['tireless', 'tireless'] }, generation: 5 };
  place.organisms = [mother];
  Object.assign(mother, { pregnant: 1, father: fatherOf(father), age: SPECIES.rabbit.maturity + 10, hunger: 0, thirst: 0 });
  assert.ok(isValidWorld(structuredClone(place)));
  tick(place);
  const litter = place.organisms.filter((o) => o !== mother);
  assert.ok(litter.length >= 2 && mother.father === undefined);
  for (const baby of litter) {
    assert.equal(generationOf(baby), 6);
    assert.ok(genesOf(baby).stamina?.includes('tireless'));
  }
});

test('changes are recorded, saved and checked', () => {
  const place = run(generateWorld(11), 24 * 32);
  assert.ok(place.evolution.length >= 2 && place.evolution.length <= 3);
  assert.ok(place.evolution[1].kinds.rabbit.generation > 1.5);
  const kinds = describeKinds(place);
  assert.equal(kinds.rabbit.count, alive(place, 'rabbit').length);
  const saved = JSON.parse(JSON.stringify(place));
  assert.ok(isValidWorld(saved));
  const born = saved.organisms.find((o) => o.genes);
  born.genes.speed = ['wings', ''];
  assert.ok(!isValidWorld(saved));
  // Worlds from before there were genes open as they are.
  for (const o of saved.organisms) { delete o.genes; delete o.generation; delete o.father; }
  delete saved.evolution;
  assert.ok(isValidWorld(saved));
  recordEvolution(saved);
  assert.equal(saved.evolution.length, 1);
});
