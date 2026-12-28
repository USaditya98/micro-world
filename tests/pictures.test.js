import test from 'node:test';
import assert from 'node:assert/strict';
import { PICTURES, timePicture, weatherPicture } from '../js/data/pictures.js';
import { BIOMES } from '../js/data/biomes.js';
import { SEASONS } from '../js/data/climate.js';
import { SPECIES } from '../js/data/species.js';

test('every species has a picture', () => {
  assert.deepEqual([...Object.keys(SPECIES), 'fish'].filter((id) => !PICTURES[id]), []);
  assert.deepEqual(Object.keys(PICTURES).filter((id) => id !== 'fish' && !SPECIES[id]), []);
});

test('every hour, season and weather has a picture', () => {
  for (let day = 1; day <= 15; day++) for (let hour = 0; hour < 24; hour++) assert.ok(timePicture({ day, hour }));
  assert.equal(timePicture({ day: 1, hour: 12 }), '☀️');
  assert.match(timePicture({ day: 15, hour: 0 }), /<svg/);
  assert.notEqual(timePicture({ day: 3, hour: 22 }), timePicture({ day: 9, hour: 22 }));
  for (const { name, chances } of [...SEASONS, ...Object.values(BIOMES).flatMap((b) => b.seasons)]) {
    for (const type of ['sunny', ...Object.keys(chances)]) assert.ok(weatherPicture(name, type, type), `${name}, ${type}`);
  }
});
