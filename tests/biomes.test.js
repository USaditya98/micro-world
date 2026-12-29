import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { BIOMES, biomeOf, felt, HOME } from '../js/data/biomes.js';
import { FISH } from '../js/data/fish.js';
import { LIFE, NESTS } from '../js/data/nests.js';
import { nicheOf, SPECIES } from '../js/data/species.js';
import { TREES } from '../js/data/trees.js';
import { createLog } from '../js/simulation/log.js';
import { tick } from '../js/simulation/engine.js';
import { buildReport } from '../js/simulation/report.js';
import { createTracks, surveyWorld } from '../js/simulation/survey.js';
import { seasonOf } from '../js/simulation/weather.js';
import { generateWorld } from '../js/world/generator.js';
import { isValidWorld } from '../js/world/validate.js';

const ALL = Object.values(BIOMES);
const worlds = new Map();
const worldOf = (id) => { if (!worlds.has(id)) worlds.set(id, generateWorld(5, 'Test', 60, id)); return worlds.get(id); };

test('there are eight biomes, and no species belongs to two', () => {
  assert.equal(ALL.length, 8);
  for (const list of ['animals', 'fish', 'trees']) {
    const ids = [...HOME[list], ...ALL.flatMap((b) => b[list])];
    assert.equal(new Set(ids).size, ids.length);
  }
});

test('every native has a niche, a home where its kind builds one, and prey from its own biome', () => {
  for (const { id, animals, fish, trees } of ALL) {
    for (const niche of ['rabbit', 'deer', 'fox', 'owl', 'duck', 'goat', 'wolf', 'giant']) assert.ok(animals.some((a) => nicheOf(a) === niche), `${id} ${niche}`);
    for (const a of animals) {
      if (HOME.animals.includes(nicheOf(a))) assert.ok(LIFE.cold[a] === LIFE.cold[nicheOf(a)] && (LIFE.sleeps[a] || nicheOf(a) === 'owl'), a);
      if (NESTS[nicheOf(a)]) assert.ok(NESTS[a], a);
      const { prey, young = [] } = SPECIES[a].diet;
      assert.ok([...prey, ...young].every((p) => animals.includes(p)), a);
      if (['fox', 'owl', 'wolf'].includes(nicheOf(a))) assert.ok(prey.length, a);
    }
    assert.equal(fish.filter((f) => fish.includes(FISH[f].prey)).length, 1, id);
    assert.ok(trees.length === (id === 'ghats' ? 15 : 5) && trees.every((t) => TREES[t].name));
  }
});

test('each biome has land, seasons and weather of its own', () => {
  for (const { id, seasons, land, climate } of ALL) {
    assert.deepEqual(seasons.map((s) => s.id), HOME.seasons.map((s) => s.id));
    for (const { chances } of seasons) assert.equal(Object.values(chances).reduce((a, b) => a + b), 100, id);
    for (const woods of Object.values(land.woods)) {
      assert.ok(Math.abs(Object.values(woods).reduce((a, b) => a + b) - 1) < 1e-9, id);
      assert.ok(Object.keys(woods).every((t) => BIOMES[id].trees.includes(t)), id);
    }
    assert.ok(Number.isFinite(climate.usedTo));
  }
  assert.equal(new Set(ALL.map((b) => JSON.stringify([b.land, b.climate, b.seasons]))).size, 8);
  assert.equal(seasonOf(16, { biome: 'ghats' }).name, 'Monsoon');
  assert.equal(seasonOf(16, {}).id, 'summer');
});

test('a biome world holds only its natives, all of them, and can be saved', () => {
  for (const { id, animals, fish, trees } of ALL) {
    const world = worldOf(id);
    assert.ok(isValidWorld(JSON.parse(JSON.stringify(world))), id);
    assert.deepEqual([...new Set(world.organisms.map((o) => o.speciesId))].sort(), [...animals].sort());
    assert.ok(world.fish.every((f) => fish.includes(f.speciesId)));
    assert.deepEqual([...new Set(world.cells.filter((c) => c.tree).map((c) => c.tree.kind))].sort(), [...trees].sort(), id);
  }
  assert.ok(!isValidWorld({ ...worldOf('ghats'), biome: 'moon' }));
  assert.equal(biomeOf(generateWorld(5)), HOME);
});

test('plants and animals feel the temperature that they are used to', () => {
  assert.equal(felt({ biome: 'desert' }, 26), 13);
  assert.equal(felt({}, 26), 26);
  for (const { seasons, climate } of ALL) for (const s of seasons) assert.ok(s.temperature - climate.usedTo < 28 && s.temperature - climate.usedTo > -3);
});

test('the dashboard and Blueprint Mode describe natives, not the forest', () => {
  for (const id of ['savanna', 'tundra']) {
    const world = worldOf(id), tracks = createTracks();
    for (let i = 0; i < 24; i++) tick(world);
    const text = JSON.stringify(buildReport(world, surveyWorld(world, tracks), createLog()).map((s) => [s.name, s.headline(), s.rows()]));
    assert.ok(!/Rabbits|Foxes|Owls|Minnow|Oaks|undefined|NaN/.test(text.replaceAll('Eagle-owls', '').replace(id === 'tundra' ? /Foxes|Owls/g : /$^/, '')), text.match(/.{60}(Rabbits|Foxes|Owls|Minnow|Oaks|undefined|NaN).{20}/)?.[0]);
  }
});

test('every native has a model, colours and room in the offline cache', () => {
  const read = (file) => readFileSync(new URL(`../js/rendering/${file}`, import.meta.url), 'utf8');
  const models = read('native-models.js'), shapes = read('tree-shapes.js'), colours = read('native-colours.js');
  for (const { animals, fish, trees } of ALL) {
    for (const a of animals) assert.match(models, new RegExp(`\\n  ${a}[:,]`), a);
    for (const f of fish) assert.match(colours, new RegExp(`\\n  ${f}: \\{`), f);
    for (const t of trees) { assert.match(shapes, new RegExp(`\\b${t}: '`), t); assert.equal(colours.match(new RegExp(`\\b${t}: ['[]`, 'g')).length, 2, t); }
  }
});
