import assert from 'node:assert/strict';
import test from 'node:test';
import { createRng } from '../js/core/rng.js';
import { TENDING, ZONES } from '../js/data/zones.js';
import { isAlive } from '../js/simulation/trees.js';
import { tendZones } from '../js/simulation/zones.js';
import { createEditor } from '../js/world/editor.js';
import { generateWorld } from '../js/world/generator.js';
import { isValidWorld } from '../js/world/validate.js';
import { run } from './helpers.js';

const square = (x0, y0, n) => Array.from({ length: n * n }, (_, k) => ({ x: x0 + (k % n), y: y0 + Math.floor(k / n) }));
// Good soil without trees, high enough to stay dry.
function field(zone) {
  const world = generateWorld(8), place = square(20, 20, 12);
  for (const { x, y } of place) Object.assign(world.cells[y * world.size + x], { type: 'soil', tree: null, grass: 0.8, grassMax: 0.9, nutrients: 0.9, fertility: 0.9, moisture: 0.8, elevation: 3, flowers: 0 });
  const editor = createEditor(world);
  editor.begin();
  editor.zone(zone, place);
  editor.commit();
  return { world, editor, cells: place.map(({ x, y }) => world.cells[y * world.size + x]) };
}
const mornings = (world, days, seed = 5) => { const rng = createRng(seed); world.clock.hour = TENDING.hour; for (let d = 0; d < days; d++) tendZones(world, rng); };
const trees = (cells) => cells.filter((c) => isAlive(c.tree)).length;

test('a zone can be painted, undone and saved', () => {
  const { world, editor, cells } = field('wood');
  assert.ok(cells.every((c) => c.zone === 'wood'));
  assert.ok(isValidWorld(JSON.parse(JSON.stringify(world))));
  editor.undo();
  assert.ok(world.cells.every((c) => c.zone === undefined));
  editor.redo();
  assert.equal(world.cells.filter((c) => c.zone === 'wood').length, 144);
  editor.begin();
  editor.zone(null, square(20, 20, 12));
  editor.commit();
  assert.ok(world.cells.every((c) => !('zone' in c)));
  world.cells[0].zone = 'castle';
  assert.ok(!isValidWorld(world));
  assert.deepEqual(Object.keys(ZONES), ['wood', 'meadow', 'rest']);
});

test('young trees are planted in woodland until it is thick, and nowhere else', () => {
  const { world, cells } = field('wood'), before = world.cells.filter((c) => c.tree).length;
  mornings(world, 1);
  assert.equal(trees(cells), Math.ceil(144 / TENDING.squares));
  mornings(world, 60);
  const now = trees(cells);
  assert.ok(now > 25 && now <= 144 * TENDING.dense, `${now} trees`);
  assert.equal(world.cells.filter((c) => c.tree).length, before + now);
});

test('a meadow stays open and gets flowers', () => {
  const { world, cells } = field('wood');
  mornings(world, 20);
  for (const c of cells) c.zone = 'meadow';
  assert.ok(trees(cells) > 10);
  mornings(world, 30);
  assert.equal(trees(cells), 0);
  assert.ok(cells.filter((c) => c.flowers >= TENDING.flowers).length > 30);
});

test('herds leave resting ground alone, and its grass grows', () => {
  const grazed = (zone) => {
    const { world, cells } = field(zone);
    for (const c of cells) c.grass = 0.3;
    const visits = { n: 0 };
    for (let h = 0; h < 24 * 5; h++) { run(world, 1); visits.n += world.organisms.filter((o) => o.state === 'eat' && ['rabbit', 'deer'].includes(o.speciesId) && world.cells[o.y * world.size + o.x].zone === 'rest').length; }
    return { grass: cells.reduce((s, c) => s + c.grass, 0) / cells.length, visits: visits.n };
  };
  const open = grazed(null), rest = grazed('rest');
  assert.equal(rest.visits, 0);
  assert.ok(rest.grass > open.grass, `${rest.grass} and ${open.grass}`);
});

test('a world without zones leaves nothing to chance', () => {
  const world = generateWorld(8), rng = createRng(3), { state } = rng;
  world.clock.hour = TENDING.hour;
  tendZones(world, rng);
  assert.equal(rng.state, state);
});
