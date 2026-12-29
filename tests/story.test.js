import assert from 'node:assert/strict';
import test from 'node:test';
import { mendFeats } from '../js/core/achievements.js';
import { ageOf, beginStory, cleanName, closeStory, companionOf, isStory, suggestName, watchStory, wordsOf, writeStory } from '../js/core/story.js';
import { tick } from '../js/simulation/engine.js';
import { isAdult } from '../js/simulation/organism.js';
import { fatherOf } from '../js/simulation/traits.js';
import { generateWorld } from '../js/world/generator.js';
import { isValidWorld } from '../js/world/validate.js';

const first = (world, id, wanted = () => true) => world.organisms.find((o) => o.alive && o.speciesId === id && wanted(o));
const hour = (world) => { const before = watchStory(world); tick(world); return writeStory(world, before); };
const until = (world, hours) => { for (let i = 0; i < hours && world.story && !world.story.ended; i++) hour(world); };

test('a story begins with a name, and a proposed one when none is given', () => {
  const world = generateWorld(7), fox = first(world, 'fox');
  assert.equal(cleanName('  Red   Tail \n'), 'Red Tail');
  assert.equal(cleanName('x'.repeat(60)).length, 18);
  beginStory(world, fox, '   ');
  assert.equal(world.story.name, suggestName(world, fox));
  beginStory(world, fox, 'Rusty');
  assert.equal(world.story.name, 'Rusty');
  assert.equal(companionOf(world), fox);
  assert.ok(isStory(world.story) && isValidWorld(world));
});

test('following an animal changes nothing in the world', () => {
  const plain = generateWorld(7), told = generateWorld(7);
  beginStory(told, first(told, 'rabbit'), 'Pip');
  for (let i = 0; i < 24 * 4; i++) { tick(plain); if (told.story.ended) tick(told); else hour(told); }
  const { story, ...rest } = told;
  assert.ok(story.events.length > 0);
  assert.deepEqual(rest, plain);
});

test('a whole life is written down, in order, and ends with its cause', () => {
  const world = generateWorld(7);
  beginStory(world, first(world, 'rabbit', (o) => !isAdult(o)) ?? first(world, 'rabbit'), 'Pip');
  until(world, 24 * 90);
  const { story } = world;
  assert.ok(story.ended, 'a rabbit does not live for ninety days');
  assert.equal(story.events.filter((event) => event.type === 'end').length, 1);
  assert.equal(story.events.at(-1).type, 'end');
  assert.ok(story.events.every((event, i) => !i || event.day >= story.events[i - 1].day));
  assert.ok(story.walked > 0);
  assert.ok(story.events.every((event) => wordsOf(event, story).endsWith('.') && !wordsOf(event, story).includes('undefined')));
  const kept = closeStory(world);
  assert.ok(isStory(kept) && !('young' in kept) && !('story' in world));
  assert.ok(kept.left <= kept.had);
  assert.equal(ageOf(kept), Math.floor(kept.ended.age / 24));
});

test('young are counted for a mother, for a father and for their children', () => {
  const world = generateWorld(7);
  for (const sex of ['female', 'male']) {
    const one = first(world, 'rabbit', (o) => o.sex === sex && isAdult(o) && !o.pregnant);
    const other = first(world, 'rabbit', (o) => o.sex !== sex && isAdult(o) && !o.pregnant);
    beginStory(world, one, 'Pip');
    const [mother, father] = sex === 'female' ? [one, other] : [other, one];
    mother.pregnant = 1;
    mother.father = fatherOf(father);
    mother.health = 100;
    const known = new Set(world.organisms.map((o) => o.id));
    hour(world);
    const babies = world.organisms.filter((o) => !known.has(o.id) && o.mother === mother.id);
    assert.ok(babies.length > 0, sex);
    assert.equal(world.story.had, babies.length, sex);
    assert.deepEqual([...world.story.young].sort(), babies.map((o) => o.id).sort());
    assert.match(wordsOf(world.story.events.at(-1), world.story), sex === 'female' ? /mother of/ : /father of/);
    const daughter = babies[0];
    Object.assign(daughter, { sex: 'female', age: 24 * 20, pregnant: 1, father: null, health: 100, hunger: 0, thirst: 0 });
    hour(world);
    assert.ok(world.story.grand > 0, `grandchildren of a ${sex}`);
    closeStory(world);
  }
});

test('an animal that is taken away has left, and its story ends', () => {
  const world = generateWorld(7), fox = first(world, 'fox');
  beginStory(world, fox, 'Rusty');
  const before = watchStory(world);
  world.organisms = world.organisms.filter((o) => o !== fox);
  tick(world);
  const [end] = writeStory(world, before);
  assert.equal(wordsOf(end, world.story), 'Left this land.');
  // Taken away while the world stood still.
  const next = first(world, 'fox') ?? first(world, 'deer');
  closeStory(world);
  beginStory(world, next, 'Two');
  world.organisms = world.organisms.filter((o) => o !== next);
  hour(world);
  assert.equal(world.story.ended.cause, 'left');
});

test('to stop following keeps the story, and nothing is written without one', () => {
  const world = generateWorld(7);
  assert.equal(watchStory(world), null);
  assert.deepEqual(writeStory(world, null), []);
  assert.equal(closeStory(world), null);
  beginStory(world, first(world, 'deer'), 'Moss');
  until(world, 30);
  const kept = closeStory(world);
  assert.equal(kept.ended.cause, 'stopped');
  assert.ok(isStory(kept));
});

test('a story is saved with its world, and a broken one is dropped', () => {
  const world = generateWorld(7);
  beginStory(world, first(world, 'deer'), 'Moss');
  until(world, 48);
  const copy = structuredClone(world);
  mendFeats(copy);
  assert.deepEqual(copy.story, world.story);
  for (const breakIt of [(s) => { s.speciesId = 'dragon'; }, (s) => { s.name = ''; }, (s) => { s.events = []; }, (s) => { s.events[0].type = 'x'; }, (s) => { s.walked = NaN; }, (s) => { s.biome = 'moon'; }, (s) => { delete s.young; }]) {
    const other = structuredClone(world);
    breakIt(other.story);
    mendFeats(other);
    assert.ok(!('story' in other), breakIt.toString());
  }
});
