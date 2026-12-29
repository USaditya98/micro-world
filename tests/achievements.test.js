import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL, createAchievements, isRecord, mendFeats, safeAt, shiningIn } from '../js/core/achievements.js';
import { createJournal, pagesOf, PLACES } from '../js/core/journal.js';
import { FOUND, GOALS, GROUPS, STORIES, TIERS } from '../js/data/achievements.js';
import { SPECIES } from '../js/data/species.js';
import { generateEmpty, generateLevels, generateWorld } from '../js/world/generator.js';

const empty = () => createJournal(null, () => {});
const story = (more = {}) => ({
  id: 'rabbit_1', speciesId: 'rabbit', sex: 'female', name: 'Pip', biome: null, world: 'My Forest', seed: 1, from: 1, since: 0, age: 0, generation: 1,
  events: [{ day: 1, season: 0, type: 'met', n: 3 }], had: 3, grand: 2, mates: 1, escapes: 1, caught: 0, prey: [], walked: 900, winters: 0, left: 2, ended: { day: 40, cause: 'age', age: 900 }, ...more,
});
const days = (achievements, world, count, change = () => {}) => {
  for (let i = 0; i < count; i++) { world.clock.day += 1; world.clock.hour = 0; change(i); achievements.follow(world); }
};
const keepOnly = (world, id, count) => {
  const some = world.organisms.filter((o) => o.speciesId === id);
  world.organisms = [...world.organisms.filter((o) => o.speciesId !== id), ...Array.from({ length: count }, (_, i) => ({ ...some[0], id: `${id}_t${i}`, alive: true }))];
};

test('every goal has three rising steps and words for each', () => {
  assert.equal(new Set(GOALS.map((goal) => goal.id)).size, GOALS.length);
  for (const { id, group, steps, says } of GOALS) {
    assert.ok(GROUPS.some(([one]) => one === group), id);
    assert.equal(steps.length, TIERS.length);
    assert.ok(steps[0] < steps[1] && steps[1] < steps[2], id);
    for (const step of steps) assert.ok(says(step).endsWith('.') && !says(step).includes('undefined'), id);
  }
  assert.equal(ALL, (GOALS.length + PLACES.length) * 3);
});

test('a new player has no medals, and finds are counted for each land', () => {
  const achievements = createAchievements(), journal = empty();
  assert.deepEqual(achievements.check(journal, null), []);
  assert.equal(achievements.won, 0);
  const world = generateWorld(3), [home] = PLACES;
  const all = Object.entries(pagesOf(home)).flatMap(([type, kinds]) => kinds.map((kind) => ({ type, kind })));
  const bronze = Math.ceil(all.length * FOUND[0]);
  for (const sight of all.slice(0, bronze)) journal.note(sight, world, 'Sunny');
  const won = achievements.check(journal, null);
  assert.deepEqual(won.map(({ goal, tier }) => [goal.id, tier]), [['land-home', 'bronze']]);
  assert.deepEqual(achievements.check(journal, null), [], 'a medal is won once');
  for (const sight of all) journal.note(sight, world, 'Sunny');
  assert.deepEqual(achievements.check(journal, null).map(({ tier }) => tier), ['gold'], 'only the best is told');
  assert.equal(achievements.won, 3);
  const land = achievements.list(journal, null).lands[0];
  assert.equal(land.value, land.all);
});

test('distance, photos and stories lead to medals', () => {
  const achievements = createAchievements(), journal = empty();
  achievements.add('walked', 1999);
  assert.equal(achievements.check(journal, null).length, 0);
  achievements.add('walked', 1);
  achievements.add('stars');
  assert.deepEqual(achievements.check(journal, null).map(({ goal }) => goal.id), ['walk', 'photos']);
  achievements.keep(story());
  assert.deepEqual(achievements.check(journal, null).map(({ goal }) => goal.id), ['lives', 'family', 'old']);
  // Whoever stops following has not seen a whole life.
  achievements.keep(story({ id: 'rabbit_2', ended: { day: 9, cause: 'stopped', age: 100 } }));
  assert.equal(achievements.list(journal, null).goals.find((goal) => goal.id === 'lives').value, 1);
  // The family of an animal that is still alive counts as well.
  achievements.check(journal, story({ id: 'rabbit_3', had: 20, grand: 10, ended: null }));
  assert.ok(achievements.record().earned['family:gold']);
});

test('photos from before there were medals are found in the journal', () => {
  const journal = empty(), world = generateWorld(3), photo = (stars) => ({ src: 'data:image/jpeg;base64,AAAA', stars, marks: [] });
  journal.note({ type: 'animals', kind: 'fox' }, world, 'Sunny', photo(3));
  journal.note({ type: 'animals', kind: 'fox' }, world, 'Sunny', photo(2));
  assert.equal(shiningIn(journal), 1);
});

test('a kind on the brink that recovers is a rescue, and one that dies out is not', () => {
  const achievements = createAchievements(), world = generateWorld(3), id = 'deer', safe = safeAt(id);
  keepOnly(world, id, safe);
  days(achievements, world, 1);
  keepOnly(world, id, 2);
  days(achievements, world, 3);
  assert.deepEqual(world.feats.low, [id]);
  keepOnly(world, id, safe - 1);
  days(achievements, world, 1);
  assert.equal(achievements.counts.rescue, 0);
  keepOnly(world, id, safe);
  days(achievements, world, 3);
  assert.equal(achievements.counts.rescue, 1);
  keepOnly(world, id, 1);
  days(achievements, world, 1);
  world.organisms = world.organisms.filter((o) => o.speciesId !== id);
  days(achievements, world, 1);
  assert.deepEqual(world.feats.low, []);
  assert.equal(achievements.counts.rescue, 1);
  // In a land of the real world that happens by itself.
  const tundra = generateWorld(3, 'Tundra', undefined, 'tundra'), hare = tundra.organisms[0].speciesId;
  for (const count of [20, 2, 20]) { keepOnly(tundra, hare, count); days(achievements, tundra, 1); }
  assert.equal(achievements.counts.rescue, 1);
  for (const kind of Object.keys(SPECIES)) assert.ok(safeAt(kind) > 2 && safeAt(kind) <= (SPECIES[kind].maxPopulation ?? 8), kind);
});

test('days with every animal alive count in Free Play only, and in a row', () => {
  const achievements = createAchievements(), full = generateWorld(3), free = generateEmpty(3);
  days(achievements, free, 5);
  assert.equal(achievements.counts.own, 0);
  free.organisms = full.organisms;
  days(achievements, free, 12);
  assert.equal(achievements.counts.own, 12);
  days(achievements, free, 1, () => { free.organisms = free.organisms.filter((o) => o.speciesId !== 'fox'); });
  assert.equal(free.feats.days, 0);
  assert.equal(achievements.counts.own, 12);
  days(achievements, generateWorld(3, 'Tundra', undefined, 'tundra'), 20);
  days(achievements, generateLevels(3), 20);
  assert.equal(achievements.counts.own, 12);
});

test('levels and troubles are counted once', () => {
  const achievements = createAchievements(), world = generateLevels(3);
  world.levels.number = 4;
  world.levels.ready = false;
  days(achievements, world, 1);
  assert.equal(achievements.counts.level, 3);
  world.levels.ready = true;
  world.levels.care ??= {};
  world.levels.care.news = { type: 'passed', id: 'storm', day: world.clock.day };
  days(achievements, world, 4);
  assert.equal(achievements.counts.level, 4);
  assert.equal(achievements.counts.trouble, 1);
});

test('the record is kept, joined with what was there, and checked', () => {
  let saved = null;
  const first = createAchievements((record) => { saved = structuredClone(record); }), journal = empty();
  first.add('walked', 2500);
  first.keep(story());
  first.check(journal, null);
  assert.ok(isRecord(saved));
  const again = createAchievements();
  again.add('walked', 100);
  again.load(saved);
  assert.equal(again.counts.walked, 2600);
  assert.equal(again.stories.length, 1);
  assert.equal(again.won, first.won);
  // The same life, read from an older copy of its world, is not a second one.
  again.keep(story({ had: 5 }));
  assert.equal(again.stories.length, 1);
  assert.equal(again.stories[0].had, 5);
  for (let i = 0; i < STORIES + 5; i++) again.keep(story({ id: `rabbit_${i + 10}` }));
  assert.equal(again.stories.length, STORIES);
  again.forget(again.stories[0]);
  assert.equal(again.stories.length, STORIES - 1);
  for (const broken of [null, {}, { counts: { walked: -1 }, earned: {}, stories: [] }, { counts: {}, earned: { a: 'x' }, stories: [] }, { counts: {}, earned: {}, stories: 3 }]) {
    const other = createAchievements();
    other.load(broken);
    assert.equal(other.won, 0);
  }
  const mixed = createAchievements();
  mixed.load({ counts: {}, earned: { 'nothing:gold': 4 }, stories: [story(), { name: 'x' }] });
  assert.equal(mixed.stories.length, 1);
  assert.equal(mixed.won, 0);
});

test('a world with broken marks still opens, without them', () => {
  const world = generateWorld(3);
  world.feats = { days: 'x' };
  world.story = { id: 4 };
  mendFeats(world);
  assert.ok(!('feats' in world) && !('story' in world));
  days(createAchievements(), world, 2);
  const { feats } = world;
  mendFeats(world);
  assert.equal(world.feats, feats);
});
