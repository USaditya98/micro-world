import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYERS } from '../js/data/layers.js';
import { tick } from '../js/simulation/engine.js';
import { createLog } from '../js/simulation/log.js';
import { buildReport } from '../js/simulation/report.js';
import { createTracks, surveyWorld } from '../js/simulation/survey.js';
import { generateLevels, generateWorld } from '../js/world/generator.js';
import { alive, run } from './helpers.js';

const watch = (world, hours, log = createLog()) => {
  log.start(world);
  for (let i = 0; i < hours; i++) { tick(world, log.report); log.follow(world); }
  return log;
};
const read = (world, log = createLog()) => {
  if (!log.covered) log.start(world);
  const sections = buildReport(world, surveyWorld(world, createTracks()), log);
  return Object.fromEntries(sections.map((s) => [s.id, Object.fromEntries(s.rows().map((r) => [r.id, r]))]));
};

test('watching a world does not change its future', () => {
  const watched = generateWorld(8);
  const log = watch(watched, 300);
  read(watched, log);
  assert.deepEqual(watched, run(generateWorld(8), 300));
});

test('every section fills in for free play and levels, with real layers and no broken numbers', () => {
  for (const world of [generateWorld(3), generateLevels(1003)]) {
    const log = watch(world, 30);
    for (const section of buildReport(world, surveyWorld(world, createTracks()), log)) {
      assert.ok(section.headline().length > 0);
      const rows = section.rows();
      assert.ok(rows.length >= 5, section.id);
      assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
      for (const r of rows) {
        const text = JSON.stringify([r.value, r.details, r.note ?? '']);
        assert.ok(!/NaN|undefined|Infinity|null/.test(text), `${section.id} ${r.id}: ${text}`);
        if (r.share !== undefined) assert.ok(r.share >= 0 && r.share <= 1, `${r.id} ${r.share}`);
        if (r.layer) assert.ok(LAYERS.some((l) => l.id === r.layer));
      }
    }
  }
});

test('figures match the world', () => {
  const world = run(generateWorld(8), 100);
  const { animals, vegetation, environment } = read(world);
  assert.equal(Number(animals.rabbit.value), alive(world, 'rabbit').length);
  assert.equal(Number(animals.fish.value), world.fish.filter((f) => f.alive).length);
  assert.equal(Number(vegetation.trees.value.replace(',', '')), world.cells.filter((c) => c.tree?.growth > 0 && !c.tree.dead).length);
  assert.ok(environment.time.value.startsWith(`Day ${world.clock.day}`));
  world.organisms = world.organisms.filter((o) => o.speciesId !== 'fox');
  assert.match(read(world).animals.extinct.value, /Foxes/);
});

test('births, deaths and meals add up over the last day only', () => {
  const world = generateWorld(8);
  const log = createLog();
  log.start(world);
  let births = 0, deaths = 0;
  for (let i = 0; i < 24 * 12; i++) {
    const before = new Map([...world.organisms, ...world.fish].map((o) => [o, o.alive]));
    tick(world, log.report);
    log.follow(world);
    if (i < 24 * 11) continue;
    for (const [o, was] of before) if (was && !o.alive) deaths += 1;
    for (const o of [...world.organisms, ...world.fish]) if (!before.has(o)) births += 1;
  }
  const total = (kind) => Object.values(log.each(kind)).reduce((a, b) => a + b, 0);
  assert.equal(log.covered, 24);
  assert.equal(total('birth'), births);
  assert.equal(total('death'), deaths);
  assert.equal(total('cause'), deaths);
  assert.ok(log.total('grazed') > 0 && log.total('drunk') > 0 && log.total('grown') > 0);
});
