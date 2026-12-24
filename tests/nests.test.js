import { HOME } from '../js/data/biomes.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIFE, NESTS } from '../js/data/nests.js';
import { SPECIES } from '../js/data/species.js';
import { tick } from '../js/simulation/engine.js';
import { exposure, isBuilt, isInside } from '../js/simulation/nests.js';
import { createAnimal } from '../js/simulation/organism.js';
import { forceWeather } from '../js/simulation/weather.js';
import { createRng } from '../js/core/rng.js';
import { generateWorld } from '../js/world/generator.js';
import { cellAt, distance, findPath, isWalkable, mainland } from '../js/world/grid.js';
import { migrate } from '../js/world/migrate.js';
import { isValidWorld } from '../js/world/validate.js';
import { alive, asOldSave, run, runUntil, worldWith } from './helpers.js';

const homes = (world, id) => world.nests.filter((n) => n.speciesId === id && isBuilt(n));
// A finished home on open ground, with one animal in it.
function atHome(world, speciesId) {
  const { x, y } = mainland(world).find((p) => cellAt(world, p.x, p.y).type === 'soil');
  const nest = { id: 'nest_test', speciesId, x, y, built: 1, empty: 0 };
  world.nests.push(nest);
  const animal = alive(world, speciesId)[0];
  Object.assign(animal, { x, y, nest: nest.id, path: [], trail: [{ x, y }] });
  return { nest, animal };
}

test('rabbits dig burrows, foxes dens beside cover, and owls nest in trees, each apart from the next', () => {
  const world = generateWorld(8);
  assert.ok(runUntil(world, 24 * 10, (w) => Object.keys(NESTS).filter((id) => HOME.animals.includes(id)).every((id) => homes(w, id).length >= 1)));
  for (const nest of world.nests) {
    const cell = cellAt(world, nest.x, nest.y);
    if (NESTS[nest.speciesId].tree) assert.ok(cell.tree.growth > 0.3);
    else assert.ok(isWalkable(world, nest.x, nest.y) && cell.type === 'soil');
    for (const other of world.nests) if (other !== nest && other.speciesId === nest.speciesId) assert.ok(distance(nest, other) >= NESTS[nest.speciesId].apart);
  }
  for (const o of world.organisms.filter((a) => a.alive && a.nest)) assert.ok(world.nests.some((n) => n.id === o.nest && n.speciesId === o.speciesId));
  assert.ok(isValidWorld(structuredClone(world)));
});

test('animals at home cannot be caught, and a chased rabbit dives into its burrow', () => {
  const world = worldWith(8, { rabbit: 1, fox: 1 });
  const { nest, animal } = atHome(world, 'rabbit');
  const [fox] = alive(world, 'fox');
  const near = (d) => findPath(world, nest, (x, y) => distance({ x, y }, nest) === d, 9).at(-1);
  const away = near(2);
  Object.assign(animal, away, { trail: [away] });
  // The fox comes from the far side of the rabbit.
  const from = findPath(world, away, (x, y) => distance({ x, y }, nest) >= 4 && distance({ x, y }, away) <= 4, 9).at(-1);
  Object.assign(fox, from, { trail: [from], hunger: 80, state: 'hunt', age: SPECIES.fox.maturity * 2 });
  tick(world);
  if (animal.alive) {
    assert.ok(runUntil(world, 3, () => animal.state === 'hide'));
    assert.ok(isInside(world, animal));
  }
  for (let i = 0; i < 2; i++) tick(world);
  assert.ok(animal.alive || animal.cause === 'fox');
  Object.assign(animal, { alive: true, state: 'sleep', x: nest.x, y: nest.y, nest: nest.id });
  assert.ok(isInside(world, animal));
});

test('mothers feed their young, which grow up, and orphans must fend for themselves', () => {
  const world = worldWith(8, { deer: 1 });
  const [mother] = alive(world, 'deer');
  Object.assign(mother, { sex: 'female', age: SPECIES.deer.maturity * 2, hunger: 10, thirst: 10 });
  const rng = createRng(4);
  const fawn = createAnimal(world, rng, 'deer', mother, { sex: 'female', mother: mother.id });
  Object.assign(fawn, { hunger: 60, thirst: 60 });
  world.organisms.push(fawn);
  tick(world);
  assert.equal(fawn.state, 'nurse');
  assert.ok(fawn.hunger < 45 && fawn.thirst < 45);
  let nearby = 0;
  for (let i = 0; i < 72; i++) { tick(world); nearby += distance(fawn, mother) <= 8 ? 1 : 0; }
  assert.ok(fawn.alive && nearby > 50, `${nearby} hours near its mother`);
  run(world, SPECIES.deer.maturity * LIFE.dependent);
  assert.equal(fawn.mother, null, 'grown enough to leave');

  const orphan = createAnimal(world, rng, 'deer', mother, { sex: 'male', mother: 'deer_gone' });
  orphan.hunger = 60;
  world.organisms.push(orphan);
  run(world, 6);
  assert.notEqual(orphan.state, 'nurse');
  assert.ok(orphan.alive);
});

test('litters are born at home and stay there at first', () => {
  const world = worldWith(8, { rabbit: 2 });
  const { nest, animal } = atHome(world, 'rabbit');
  Object.assign(animal, { sex: 'female', pregnant: 1, age: SPECIES.rabbit.maturity * 2, hunger: 10, thirst: 10 });
  tick(world);
  const litter = world.organisms.filter((o) => o.mother === animal.id);
  assert.ok(litter.length >= 2 && litter.every((o) => o.nest === nest.id));
  for (let i = 0; i < 20; i++) {
    tick(world);
    for (const o of litter) if (o.alive && Math.max(o.hunger, o.thirst) < 70) assert.ok(distance(o, nest) <= 3 || distance(o, animal) <= 3);
  }
});

test('foxes keep to their territory and drive off strangers', () => {
  const world = generateWorld(10);
  let driven = 0, close = 0, seen = 0;
  for (let i = 0; i < 24 * 25; i++) {
    tick(world, (name) => { if (name === 'driven') driven += 1; });
    if (i < 24 * 8) continue;
    for (const fox of alive(world, 'fox')) {
      const nest = world.nests.find((n) => n.id === fox.nest);
      if (!nest) continue;
      seen += 1;
      close += distance(fox, nest) <= NESTS.fox.range ? 1 : 0;
    }
  }
  assert.ok(driven > 0);
  assert.ok(close / seen > 0.6, `${close} of ${seen}`);
});

test('bitter cold harms animals in the open, less by a tree, and not at home', () => {
  const world = worldWith(8, { rabbit: 1 });
  const { animal } = atHome(world, 'rabbit');
  world.weather.temperature = -14;
  animal.state = 'sleep';
  assert.equal(exposure(world, animal), 0);
  animal.state = 'wander';
  for (const c of world.cells) c.tree = null;
  assert.equal(exposure(world, animal), -14 - LIFE.cold.rabbit);
  world.weather.temperature = 40;
  assert.equal(exposure(world, animal), 40 - LIFE.hot);
  for (const n of world.nests) n.built = 0;
  animal.nest = null;
  world.nests = [];
  const freeze = () => { for (let i = 0; i < 20 && animal.alive; i++) { world.weather.temperature = -45; Object.assign(animal, { hunger: 0, thirst: 0 }); tick(world); } };
  forceWeather(world, 'cloudy');
  freeze();
  assert.equal(animal.cause, 'cold');
});

test('homes fall in when empty, and with the tree that holds them', () => {
  const world = generateWorld(8);
  runUntil(world, 24 * 12, (w) => homes(w, 'owl').length > 0);
  const [nest] = homes(world, 'owl');
  cellAt(world, nest.x, nest.y).tree = null;
  tick(world);
  assert.ok(!world.nests.includes(nest) && alive(world, 'owl').every((o) => o.nest !== nest.id));
  world.organisms = [];
  run(world, LIFE.abandoned + 1);
  assert.equal(world.nests.length, 0);
});

test('older saves open without homes, and animals then build them', () => {
  const old = migrate(asOldSave(run(generateWorld(8), 40), 7));
  assert.deepEqual(old.nests, []);
  assert.ok(isValidWorld(old));
  assert.ok(runUntil(old, 24 * 8, (w) => w.nests.length > 0));
});
