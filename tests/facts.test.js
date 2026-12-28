import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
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
