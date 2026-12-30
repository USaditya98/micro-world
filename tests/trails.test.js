import assert from 'node:assert/strict';
import test from 'node:test';
import { SPECIES } from '../js/data/species.js';
import { TRAILS } from '../js/data/trails.js';
import { grassLeft, isTrail, isValidTrails, updateTrails, walkerOf, wornAt } from '../js/simulation/trails.js';
import { generateWorld } from '../js/world/generator.js';
import { findPath, isWalkable, terrainChanged } from '../js/world/grid.js';
import { isValidWorld } from '../js/world/validate.js';
import { run } from './helpers.js';

// A world where one animal walks where it is told.
function walked(world, animal, places, hours = 1) {
  world.organisms = [animal];
  for (let h = 0; h < hours; h++) {
    world.clock.tick += 1;
    animal.trail = [{ x: animal.x, y: animal.y }, ...places];
    updateTrails(world);
  }
}
const openRow = (world, length) => {
  for (let y = 2; y < world.size - 2; y++) for (let x = 2; x < world.size - length; x++) {
    const row = Array.from({ length }, (_, k) => ({ x: x + k, y }));
    if (row.every((p) => world.cells[p.y * world.size + p.x].type === 'soil' && isWalkable(world, p.x, p.y))) return row;
  }
  return null;
};

test('walking the same way wears a trail, and it grows over once nobody comes', () => {
  const world = generateWorld(8), row = openRow(world, 6), deer = world.organisms.find((o) => o.speciesId === 'deer');
  const [i] = row.map(({ x, y }) => y * world.size + x);
  walked(world, deer, row);
  assert.ok(wornAt(world, i) > 0 && !isTrail(world, i), 'one walk leaves no trail');
  walked(world, deer, row, 60);
  assert.ok(isTrail(world, i));
  assert.equal(walkerOf(world, i), 'deer');
  world.organisms = [];
  const before = wornAt(world, i);
  for (let h = 0; h < 24 * 4; h++) { world.clock.tick += 1; updateTrails(world); }
  assert.ok(Math.abs(wornAt(world, i) / before - 0.5) < 0.06, 'half gone in four days');
  for (let h = 0; h < 24 * 25; h++) { world.clock.tick += 1; updateTrails(world); }
  assert.equal(wornAt(world, i), 0);
  assert.equal(walkerOf(world, i), null);
});

test('heavy animals wear the ground faster than light ones, and flying ones not at all', () => {
  const worn = (id) => {
    const world = generateWorld(8), row = openRow(world, 6);
    walked(world, { ...world.organisms[0], speciesId: id, age: SPECIES[id].maturity }, row, 10);
    return wornAt(world, row[0].y * world.size + row[0].x);
  };
  assert.ok(worn('asian_elephant') > worn('deer') && worn('deer') > worn('squirrel') && worn('squirrel') > 0);
  assert.equal(worn('owl'), 0);
});

test('grass gets thinner the more a place is trodden, but never dies out', () => {
  assert.equal(grassLeft(0), 1);
  assert.equal(grassLeft(TRAILS.thins[0]), 1);
  assert.ok(grassLeft(0.5) < 1 && grassLeft(0.5) > grassLeft(0.7));
  assert.ok(Math.abs(grassLeft(1) - TRAILS.bare) < 1e-9);
});

test('of ways that are equally long, animals take the trodden one', () => {
  const world = generateWorld(8);
  for (const cell of world.cells) Object.assign(cell, { type: 'soil', tree: null, elevation: 3 });
  terrainChanged(world);
  delete world.trails;
  updateTrails(world);
  const start = { x: 10, y: 10, speciesId: 'deer' }, goal = (x, y) => x === 20 && y === 14;
  const plain = findPath(world, start, goal);
  // Four steps aslant and six straight ones. The trail goes aslant first.
  const trail = [...Array.from({ length: 4 }, (_, k) => ({ x: 11 + k, y: 11 + k })), ...Array.from({ length: 5 }, (_, k) => ({ x: 15 + k, y: 14 }))];
  for (const { x, y } of trail) world.trails.worn[y * world.size + x] = 0.8;
  const found = findPath(world, start, goal);
  assert.equal(found.length, plain.length, 'no detour');
  assert.deepEqual(found.slice(0, -1), trail);
});

test('trails form by themselves, lead over land only, and are saved', () => {
  const world = run(generateWorld(8), 24 * 12);
  const trails = world.cells.map((_, i) => i).filter((i) => isTrail(world, i));
  const soil = world.cells.filter((c) => c.type === 'soil').length;
  assert.ok(trails.length > 5 && trails.length < soil * 0.15, `${trails.length} squares`);
  assert.ok(trails.every((i) => walkerOf(world, i) in SPECIES));
  const saved = JSON.parse(JSON.stringify(world));
  assert.deepEqual(saved.trails, world.trails);
  assert.ok(isValidWorld(saved));
  assert.deepEqual(run(saved, 30), run(world, 30));
  // Worlds from before there were trails start without any, and broken lists are refused.
  delete saved.trails;
  assert.ok(isValidWorld(saved));
  assert.ok(isValidWorld(run(saved, 1)));
  assert.ok(!isValidTrails({ ...world, trails: { ...world.trails, worn: [1] } }));
  assert.ok(!isValidTrails({ ...world, trails: { ...world.trails, kinds: ['dragon'] } }));
});
