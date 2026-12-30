import test from 'node:test';
import assert from 'node:assert/strict';
import { WATER_LEVEL } from '../js/config.js';
import { SPECIES } from '../js/data/species.js';
import { createRng } from '../js/core/rng.js';
import { brushCells, createEditor } from '../js/world/editor.js';
import { generateWorld } from '../js/world/generator.js';
import { cellAt, findPath, isShore, isWalkable } from '../js/world/grid.js';
import { isValidWorld } from '../js/world/validate.js';
import { alive, run } from './helpers.js';

const setup = (seed = 31) => { const world = generateWorld(seed); return { world, editor: createEditor(world) }; };
const edit = (editor, action) => { editor.begin(); const problem = action(); return { problem, changed: editor.commit() }; };
const findCell = (world, check) => {
  const i = world.cells.findIndex((c, k) => check(c, k % world.size, Math.floor(k / world.size)));
  return { x: i % world.size, y: Math.floor(i / world.size) };
};
const land = (world) => structuredClone({ cells: world.cells, heights: world.heights });
const middle = (c, x, y) => c.type === 'soil' && x > 8 && x < 32 && y > 8 && y < 32;

test('placing animals adds healthy adults and balances the sexes', () => {
  const { world, editor } = setup();
  const { x, y } = findCell(world, (c, i, j) => isWalkable(world, i, j));
  world.organisms = [];
  for (let i = 0; i < 6; i++) assert.equal(edit(editor, () => editor.placeAnimal('fox', x, y)).problem, null);
  const foxes = alive(world, 'fox');
  assert.equal(foxes.filter((o) => o.sex === 'male').length, 3);
  assert.ok(foxes.every((o) => o.age === SPECIES.fox.maturity && o.x === x && o.y === y));
  assert.ok(isValidWorld(world));
});

test('invalid placements are refused and change nothing', () => {
  const { world, editor } = setup();
  const before = structuredClone(world);
  const wet = findCell(world, (c, x, y) => c.type === 'water' && !world.fish.some((f) => f.x === x && f.y === y));
  for (const action of [
    () => editor.placeAnimal('rabbit', wet.x, wet.y),
    () => editor.plantTree('oak', wet.x, wet.y),
    () => editor.paint('grass', [wet]),
    () => editor.clear([wet]),
  ]) {
    const { problem, changed } = edit(editor, action);
    assert.equal(typeof problem, 'string');
    assert.equal(changed, false);
  }
  assert.deepEqual(world, before);
  assert.equal(editor.canUndo, false);
});

test('a species cannot be placed beyond its limit', () => {
  const { world, editor } = setup();
  const { x, y } = findCell(world, (c, i, j) => isWalkable(world, i, j));
  let problem = null, placed = 0;
  while (!problem && placed < 99) { ({ problem } = edit(editor, () => editor.placeAnimal('fox', x, y))); placed++; }
  assert.match(problem, /full/);
  assert.equal(alive(world, 'fox').length, SPECIES.fox.maxPopulation);
});

test('lowering land floods it, moves animals off, and raising drains it', () => {
  const { world, editor } = setup();
  const spot = findCell(world, middle);
  const center = cellAt(world, spot.x, spot.y);
  const count = world.organisms.length;
  Object.assign(world.organisms[0], spot);
  editor.begin();
  for (let i = 0; i < 40; i++) editor.sculpt(spot.x, spot.y, 2, -1);
  editor.commit();
  assert.equal(center.type, 'water');
  assert.ok(center.elevation < WATER_LEVEL && !center.tree && center.grassMax === 0);
  assert.equal(world.organisms.length, count);
  assert.ok(world.organisms.every((o) => isWalkable(world, o.x, o.y)));
  assert.ok(brushCells(world, spot.x, spot.y, 5).some((p) => isShore(world, p.x, p.y)), 'new shore is usable');
  assert.ok(isValidWorld(world));
  editor.begin();
  for (let i = 0; i < 40; i++) editor.sculpt(spot.x, spot.y, 2, 1);
  editor.commit();
  assert.notEqual(center.type, 'water');
  assert.ok(isValidWorld(world));
});

test('routes respect new obstacles', () => {
  const { world, editor } = setup();
  const spot = findCell(world, (c, x, y) => middle(c, x, y) && isWalkable(world, x, y));
  const goTo = () => findPath(world, world.organisms[0], (x, y) => x === spot.x && y === spot.y);
  assert.ok(goTo());
  edit(editor, () => editor.paint('rock', [spot]));
  assert.equal(goTo(), null);
  edit(editor, () => editor.clear([spot]));
  assert.ok(goTo());
});

test('sown grass is edible and keeps growing', () => {
  const { world, editor } = setup();
  const bare = findCell(world, (c) => c.type === 'soil' && c.grassMax === 0 && !c.tree);
  edit(editor, () => editor.paint('grass', [bare]));
  const cell = cellAt(world, bare.x, bare.y);
  assert.ok(cell.grass >= 0.8);
  cell.grass = 0;
  world.organisms = [];
  run(world, 24 * 25);
  assert.ok(cell.grass > 0.5);
});

test('undo and redo restore every kind of edit exactly', () => {
  const { world, editor } = setup();
  const spot = findCell(world, middle);
  const states = [land(world)];
  const animals = [world.organisms.map((o) => o.id).sort()];
  const cells = brushCells(world, spot.x, spot.y, 2);
  const steps = [
    () => editor.paint('sand', cells),
    () => editor.paint('grass', cells),
    () => editor.plantTree('pine', spot.x, spot.y),
    () => { for (let i = 0; i < 30; i++) editor.sculpt(spot.x, spot.y, 2, -1); return null; },
    () => editor.removeAnimal(world.organisms[3].id),
    () => editor.placeAnimal('rabbit', world.organisms[0].x, world.organisms[0].y),
  ];
  for (const step of steps) {
    assert.equal(edit(editor, step).problem, null);
    states.push(land(world));
    animals.push(world.organisms.map((o) => o.id).sort());
  }
  for (const round of [1, 2]) {
    for (let i = steps.length - 1; i >= 0; i--) {
      assert.ok(editor.undo());
      assert.deepEqual(land(world), states[i], `round ${round} undo ${i}`);
      assert.deepEqual(world.organisms.map((o) => o.id).sort(), animals[i]);
    }
    assert.equal(editor.undo(), false);
    for (let i = 1; i <= steps.length; i++) {
      assert.ok(editor.redo());
      assert.deepEqual(land(world), states[i], `round ${round} redo ${i}`);
      assert.deepEqual(world.organisms.map((o) => o.id).sort(), animals[i]);
    }
    assert.equal(editor.redo(), false);
  }
  editor.undo();
  const dry = findCell(world, (c) => c.type === 'soil');
  edit(editor, () => editor.paint('rock', [dry]));
  assert.equal(editor.canRedo, false, 'a new edit clears redo');
});

test('thousands of random edits mixed with time never break the world', () => {
  const { world, editor } = setup(77);
  const rng = createRng(1);
  for (let i = 0; i < 1500; i++) {
    const x = rng.int(0, 39), y = rng.int(0, 39), radius = rng.int(0, 2);
    const cells = brushCells(world, x, y, radius);
    const roll = rng.int(0, 9);
    if (roll === 8) editor.undo();
    else if (roll === 9) editor.redo();
    else {
      editor.begin();
      [
        () => editor.placeAnimal('rabbit', x, y),
        () => editor.placeAnimal('fox', x, y),
        () => editor.plantTree('oak', x, y),
        () => editor.paint(['grass', 'soil', 'sand', 'rock'][rng.int(0, 3)], cells),
        () => { for (let k = 0; k < 6; k++) editor.sculpt(x, y, radius, 1); },
        () => { for (let k = 0; k < 6; k++) editor.sculpt(x, y, radius, -1); },
        () => editor.clear(cells),
        () => editor.removeAnimal(world.organisms[0]?.id),
      ][roll]();
      editor.commit();
    }
    if (i % 3 === 0) run(world, 1);
    if (i % 25 === 0) assert.ok(isValidWorld(world), `broken after edit ${i}`);
    assert.equal(new Set(world.organisms.map((o) => o.id)).size, world.organisms.length);
  }
});

test('a flooded world empties safely, and undo brings everyone back', () => {
  const { world, editor } = setup();
  const count = world.organisms.length;
  editor.begin();
  for (let k = 0; k < 40; k++) for (let y = 2; y < 40; y += 4) for (let x = 2; x < 40; x += 4) editor.sculpt(x, y, 3, -1);
  editor.commit();
  run(world, 5);
  assert.ok(isValidWorld(world));
  editor.undo();
  assert.ok(isValidWorld(world));
  assert.ok(world.organisms.length >= count - 1);
});
