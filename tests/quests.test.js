import test from 'node:test';
import assert from 'node:assert/strict';
import { BIOMES } from '../js/data/biomes.js';
import { questFor } from '../js/simulation/quests.js';
import { createEditor } from '../js/world/editor.js';
import { cellAt } from '../js/world/grid.js';
import { generateEmpty, generateWorld } from '../js/world/generator.js';

test('empty land asks for trees first, and counts them', () => {
  const world = generateEmpty(3);
  assert.deepEqual(questFor(world), { id: 'trees', text: 'Plant 10 trees', now: 0, need: 10 });
  const editor = createEditor(world);
  editor.begin();
  world.cells.map((cell, i) => [cell, i]).filter(([cell]) => cell.type === 'soil').slice(0, 10).forEach(([, i], n) => {
    if (n < 9) editor.plantTree('oak', i % world.size, Math.floor(i / world.size));
  });
  assert.equal(questFor(world).now, 9);
});

test('a kind that is nearly gone is asked for again', () => {
  const world = generateWorld(4, 'x', 60, 'savanna');
  const zebras = world.organisms.filter((o) => o.speciesId === 'zebra');
  world.organisms = world.organisms.filter((o) => o.speciesId !== 'zebra' || zebras.indexOf(o) < 2);
  assert.deepEqual(questFor(world), { id: 'zebra', text: 'Introduce 3 zebras', now: 2, need: 3 });
});

test('every place has a quest that is not finished', () => {
  for (const id of Object.keys(BIOMES)) {
    const quest = questFor(generateWorld(4, 'x', 60, id), 55);
    assert.ok(quest.text && quest.now < quest.need, `${id}: ${JSON.stringify(quest)}`);
  }
});

test('hunters wait until there is prey', () => {
  const world = generateWorld(4, 'x', 60, 'savanna');
  const lions = world.organisms.filter((o) => o.speciesId !== 'lion');
  world.organisms = lions;
  assert.equal(questFor(world).id, 'lion');
});

test('a pond is dug on low land, holds water and can be undone', () => {
  const world = generateEmpty(3), editor = createEditor(world);
  const before = JSON.stringify(world.heights);
  let made = null;
  for (let y = 5; y < world.size - 5 && !made; y++) for (let x = 5; x < world.size - 5 && !made; x++) {
    editor.begin();
    if (!editor.digPond(x, y)) made = { x, y };
    editor.commit();
  }
  assert.ok(made);
  assert.equal(cellAt(world, made.x, made.y).type, 'water');
  editor.begin();
  assert.match(editor.digPond(made.x, made.y), /water here already/);
  editor.commit();
  editor.undo();
  assert.equal(JSON.stringify(world.heights), before);
});
