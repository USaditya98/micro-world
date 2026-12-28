import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_SECONDS, hourMs, NIGHTS, USUAL_TIME } from '../js/data/time.js';
import { SEASON_RANGE, seasonAt, seasonDays, setSeasonDays, yearDays } from '../js/simulation/calendar.js';
import { tick } from '../js/simulation/engine.js';
import { leafage } from '../js/simulation/trees.js';
import { seasonOf } from '../js/simulation/weather.js';
import { generateWorld } from '../js/world/generator.js';
import { isValidWorld } from '../js/world/validate.js';

const at = (day, hour = 0) => ({ clock: { tick: 0, day, hour } });
// The days on which a new season begins.
const turns = (world, from, to) => { const days = []; for (let day = from + 1; day <= to; day++) if (seasonOf(day, world).id !== seasonOf(day - 1, world).id) days.push(day); return days; };

test('without a choice the year has four seasons of 15 days', () => {
  const world = at(1);
  assert.equal(yearDays(world.clock), 60);
  assert.deepEqual(turns(world, 1, 70), [16, 31, 46, 61]);
  assert.equal(setSeasonDays(world, 15), false);
  assert.equal(world.clock.year, undefined);
});

test('a chosen length holds for every season', () => {
  for (const days of [10, 13, 20, 25]) {
    const world = at(1);
    assert.ok(setSeasonDays(world, days));
    assert.equal(seasonDays(world.clock), days);
    assert.deepEqual(turns(world, 1, days * 8 + 1), Array.from({ length: 8 }, (_, i) => 1 + days * (i + 1)), `seasons of ${days} days`);
  }
});

test('changing the length keeps the season and how far along it is', () => {
  for (let day = 1; day <= 130; day++) for (const days of [10, 17, 25]) {
    const world = at(day), before = seasonOf(day, world).id, { into } = seasonAt(world.clock);
    setSeasonDays(world, days);
    assert.equal(seasonOf(day, world).id, before);
    assert.ok(Math.abs(seasonAt(world.clock).into - into) < 1.51, `day ${day} to ${days}`);
    const again = seasonOf(day, world).id;
    setSeasonDays(world, 15);
    assert.equal(seasonOf(day, world).id, again);
  }
});

test('lengths stay within what nature can cope with', () => {
  const world = at(5);
  setSeasonDays(world, 500);
  assert.equal(seasonDays(world.clock), SEASON_RANGE.most);
  setSeasonDays(world, 1);
  assert.equal(seasonDays(world.clock), SEASON_RANGE.least);
});

test('leaves open and fall with the chosen seasons', () => {
  const world = at(1);
  setSeasonDays(world, 25);
  const leaves = (day) => leafage('oak', { ...world.clock, day, hour: 0 });
  assert.equal(leaves(40), 1);
  assert.ok(leaves(74) < 0.3);
  assert.equal(leaves(85), 0);
  assert.ok(leaves(104) > 0 && leaves(104) < 1);
});

test('hours add up to the chosen day, with shorter nights', () => {
  for (const day of DAY_SECONDS) for (const { share } of NIGHTS) {
    const hours = Array.from({ length: 24 }, (_, hour) => hourMs(hour, { day, night: share }));
    assert.ok(Math.abs(hours.reduce((a, b) => a + b) - day * 1000) < 1e-6);
    assert.ok(Math.abs(hours[0] - hours[12] * share) < 1e-9);
  }
  assert.equal(hourMs(12, USUAL_TIME), 1000);
  assert.equal(hourMs(0, USUAL_TIME), 1000);
});

test('a world with its own year is saved and goes on', () => {
  const world = generateWorld(3);
  setSeasonDays(world, 20);
  for (let i = 0; i < 48; i++) tick(world);
  const copy = JSON.parse(JSON.stringify(world));
  assert.ok(isValidWorld(copy));
  assert.equal(seasonDays(copy.clock), 20);
  assert.ok(!isValidWorld({ ...copy, clock: { ...copy.clock, year: { days: 0, from: 1, at: 0 } } }));
});
