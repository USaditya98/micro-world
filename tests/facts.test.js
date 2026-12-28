import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { RELEASE } from '../js/config.js';
import { DIORAMAS } from '../js/data/dioramas.js';
import { TREES } from '../js/data/trees.js';
import { FACTS, STATUS } from '../js/data/facts.js';
import { SPECIES } from '../js/data/species.js';
import { BIOMES, HOME } from '../js/data/biomes.js';

test('every animal that can be explored has its facts', () => {
  const shown = [HOME, ...Object.values(BIOMES)].flatMap((biome) => biome.animals);
  for (const id of new Set([...shown, ...Object.keys(FACTS)])) {
    assert.ok(SPECIES[id], `${id} is a species`);
    const facts = FACTS[id];
    for (const part of ['latin', 'size', 'weight', 'life', 'food', 'range', 'about']) assert.ok(facts?.[part]?.length > 1, `${id} has ${part}`);
    assert.ok(STATUS[facts.status], `${id} has a known status`);
  }
});

test('the game can be opened offline with every one of its files', () => {
  const root = new URL('../', import.meta.url);
  const worker = readFileSync(new URL('service-worker.js', root), 'utf8');
  const walk = (dir) => readdirSync(new URL(dir, root)).flatMap((name) => (statSync(new URL(dir + name, root)).isDirectory() ? walk(`${dir}${name}/`) : [dir + name]));
  for (const file of walk('js/')) assert.ok(worker.includes(`'${file}'`) || worker.includes(`'./${file}'`), `${file} is kept for offline play`);
});

test('the version on the start screen is that of the files kept for offline play', () => {
  assert.match(readFileSync(new URL('../service-worker.js', import.meta.url), 'utf8'), new RegExp(`PREFIX}v${RELEASE}\\b`));
});

test('every biome has its island and card for the map, with wildlife that lives there', () => {
  for (const [id, { trees, animals, kind, difficulty }] of Object.entries(BIOMES)) {
    assert.ok(kind && ['Easy', 'Medium', 'Hard'].includes(difficulty), `${id} has its card`);
    for (const [tree] of DIORAMAS[id].trees) assert.ok(trees.includes(tree), `${tree} grows in ${id}`);
    for (const [animal] of DIORAMAS[id].animals) assert.ok(animals.includes(animal), `${animal} lives in ${id}`);
  }
  for (const [tree] of DIORAMAS.home.trees) assert.ok(TREES[tree]);
  for (const [animal] of DIORAMAS.home.animals) assert.ok(SPECIES[animal]);
});
