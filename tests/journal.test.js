import assert from 'node:assert/strict';
import test from 'node:test';
import { clueFor, createJournal, isJournal, nameOf, pageOf, pagesOf, PLACES, ratePhoto } from '../js/core/journal.js';
import { meadowOf } from '../js/data/meadow.js';
import { generateWorld } from '../js/world/generator.js';

test('every page of every place has a name, facts and a clue', () => {
  for (const place of PLACES) for (const [type, kinds] of Object.entries(pagesOf(place))) {
    assert.ok(kinds.length >= 3, `${place.name} ${type}`);
    for (const kind of kinds) {
      const sight = { type, kind }, { latin, about, rows } = pageOf(sight, place);
      assert.ok(nameOf(sight) && latin && about.length > 20, kind);
      assert.ok(rows.length && rows.every(([name, value]) => name && value && !String(value).includes('undefined')), kind);
      assert.ok(clueFor(sight, place).length > 10 && !clueFor(sight, place).includes('undefined'), kind);
    }
  }
});

test('each place has bees and butterflies of its own, and real colours', () => {
  for (const { id } of PLACES) {
    const { insects, flowers } = meadowOf(id);
    assert.ok(Object.values(insects).some((one) => one.bee) && Object.values(insects).some((one) => one.wide));
    for (const one of [...Object.values(flowers), ...Object.values(insects).filter((i) => !i.bee)]) assert.match(one.colour, /^#[0-9a-f]{6}$/);
  }
});

test('a find is noted once, and a photo is added to it', () => {
  let saved = null;
  const world = generateWorld(3), journal = createJournal(null, (pages) => { saved = pages; });
  const fox = { type: 'animals', kind: 'fox' };
  assert.equal(journal.has(fox), false);
  assert.match(journal.note(fox, world, 'Spring'), /1 of 8 animals/);
  assert.ok(isJournal(saved));
  world.clock.day = 9;
  const photo = { src: 'data:image/jpeg;base64,AAAA', stars: 2, marks: ['Clear'] };
  assert.match(journal.note(fox, world, 'Spring', photo), /★★☆ Fox: clear/);
  assert.equal(journal.get(fox).day, 1);
  assert.equal(journal.get(fox).photos[0].day, 9);
  assert.ok(isJournal(saved));
  const again = createJournal(saved);
  assert.ok(again.has(fox));
  assert.equal(again.counts(PLACES[0]).animals.found, 1);
});

test('a damaged journal is not used', () => {
  assert.equal(isJournal({ found: { 'animals:fox': { day: 1, where: 'x', photos: [{ src: 'javascript:1', stars: 1, marks: [] }] } } }), false);
  assert.equal(isJournal({ found: { 'animals:fox': null } }), false);
  assert.deepEqual(createJournal({ found: 5 }).found, {});
});

test('photos earn stars, and the best ones are kept', () => {
  const world = generateWorld(3), id = world.organisms[0].id;
  Object.assign(world.weather, { type: 'sunny', rain: 0 });
  world.clock.hour = 12;
  world.organisms[0].state = 'idle';
  const sight = { type: 'animals', kind: 'fox', id, off: 0.4, share: 0.05 };
  assert.deepEqual(ratePhoto(sight, world), { stars: 1, marks: [] });
  assert.deepEqual(ratePhoto({ ...sight, off: 0.02, share: 0.5 }, world).marks, ['Clear', 'Close-up']);
  world.weather.type = 'fog';
  world.organisms[0].state = 'drink';
  assert.deepEqual(ratePhoto(sight, world), { stars: 3, marks: ['In the fog', 'Drinking'] });
  // A rare animal is worth a star of its own, and so is the light at sunrise.
  world.weather.type = 'sunny';
  world.organisms[0].state = 'idle';
  assert.deepEqual(ratePhoto({ ...sight, kind: 'nilgiri_tahr' }, world), { stars: 2, marks: ['Rare species'] });
  world.clock.hour = 6;
  assert.deepEqual(ratePhoto(sight, world).marks, ['Golden hour']);
  const journal = createJournal(null);
  for (const stars of [3, 1, 2, 2, 3, 2]) journal.note(sight, world, 'Fog', { src: 'data:image/jpeg;base64,AAAA', stars, marks: [] });
  assert.deepEqual(journal.get(sight).photos.map((one) => one.stars).sort(), [2, 2, 3, 3]);
  assert.equal(journal.photosOf(PLACES[0])[0].photo.stars, 3);
  journal.remove(sight, journal.get(sight).photos[0]);
  assert.equal(journal.get(sight).photos.length, 3);
});

test('each season leaves its own stamp', () => {
  const world = generateWorld(3), journal = createJournal(null), fox = { type: 'animals', kind: 'fox' };
  journal.note(fox, world, 'Sunny');
  assert.match(journal.note(fox, world, 'Sunny'), /^Fox: /);
  world.clock.day = 20;
  assert.match(journal.note(fox, world, 'Sunny'), /New season stamp: Fox in summer/);
  assert.deepEqual(journal.get(fox).seasons, ['spring', 'summer']);
});
