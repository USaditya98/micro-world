import test from 'node:test';
import assert from 'node:assert/strict';
import { BIOMES } from '../js/data/biomes.js';
import { EXPLORED, findAnimals, meatOf, profileOf, weightOf } from '../js/data/profile.js';
import { voiceOf } from '../js/data/voices.js';

test('every animal has six corners between the least and the most', () => {
  for (const id of EXPLORED) {
    const profile = profileOf(id);
    assert.equal(profile.length, 6);
    for (const { name, share, text } of profile) {
      assert.ok(share >= 0 && share <= 1, `${name} of ${id} is ${share}`);
      assert.ok(text && !/NaN|undefined/.test(text), `${name} of ${id} has words`);
    }
  }
});

test('weights and diets are read from the facts', () => {
  assert.equal(weightOf('zebra'), 280);
  assert.equal(weightOf('yak'), 650);
  assert.ok(weightOf('african_elephant') > 4000 && weightOf('lemming') < 0.1);
  assert.equal(meatOf('lion'), 1);
  assert.equal(meatOf('zebra'), 0);
  assert.ok(meatOf('fox') > 0.5 && meatOf('fox') < 1);
});

test('every animal has a call with a description', () => {
  for (const id of EXPLORED) {
    const { name, notes } = voiceOf(id);
    assert.ok(name?.length > 3, `${id} has words for its call`);
    assert.ok(notes.length && notes.every((note) => note.length === 4 && note.every(Number.isFinite)), `${id} has notes`);
  }
});

test('animals are found by name, scientific name and place', () => {
  const ids = (...search) => findAnimals(...search).flatMap(({ animals }) => animals);
  assert.deepEqual(ids('cervus elaphus'), ['deer']);
  assert.ok(ids('FOX').includes('fennec') && ids('fox').includes('arctic_fox'));
  assert.deepEqual(ids('savanna elephant'), ['african_elephant']);
  assert.deepEqual(ids('', BIOMES.savanna), BIOMES.savanna.animals);
  assert.deepEqual(ids('dragon'), []);
  assert.equal(new Set(ids('')).size, EXPLORED.length);
});
