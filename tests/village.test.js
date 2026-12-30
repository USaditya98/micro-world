import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILDINGS, PAGES, PEOPLE, VILLAGE } from '../js/data/village.js';
import { tick } from '../js/simulation/engine.js';
import { build, foodIn, found, isDone, questsOf, setHands, takeDown, trade, workersOf } from '../js/simulation/village.js';
import { BUILT, cellAt } from '../js/world/grid.js';
import { generateVillage, generateWorld } from '../js/world/generator.js';
import { cellsOf, doorOf, homeOf, siteOf, whyNot } from '../js/world/site.js';
import { isValidWorld } from '../js/world/validate.js';

// The nearest place for a building around the village fire.
function placeFor(world, kind, reach = 24) {
  const fire = homeOf(world.village), cx = fire.x + 1, cy = fire.y + 1;
  for (let r = 3; r < reach; r++) for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r) continue;
    for (let turn = 0; turn < 4; turn++) { const site = siteOf(world, kind, x, y, turn); if (!whyNot(world, site, true) && !whyNot(world, site)) return site; }
  }
  return null;
}
const days = (world, n) => { for (let i = 0; i < n * 24; i++) tick(world); };

test('a village begins with a fire, two cottages and six people, and can be saved', () => {
  for (const seed of [3, 21]) {
    const world = generateVillage(seed), { village } = world;
    assert.deepEqual(village.buildings.map(({ kind }) => kind), ['hearth', 'cottage', 'cottage']);
    assert.equal(village.people.length, PEOPLE.first);
    assert.ok(isValidWorld(world));
    assert.ok(isValidWorld(JSON.parse(JSON.stringify(world))));
    for (const b of village.buildings) for (const { x, y } of cellsOf(b)) assert.equal(cellAt(world, x, y).built, BUILT.solid === cellAt(world, x, y).built ? BUILT.solid : BUILT.fenced);
  }
});

test('other worlds have no village', () => {
  const world = generateWorld(5);
  assert.equal(world.village, undefined);
  days(world, 1);
  assert.equal(world.village, undefined);
  assert.ok(world.cells.every((cell) => cell.built === undefined));
});

test('the same village lives the same life', () => {
  const a = generateVillage(9), b = generateVillage(9);
  days(a, 3);
  days(b, 3);
  assert.deepEqual(a, b);
});

test('building takes goods and work, and gives some of it back', () => {
  const world = generateVillage(7), { village } = world, site = placeFor(world, 'well'), stone = village.goods.stone;
  assert.ok(site);
  assert.equal(build(world, site), null);
  assert.equal(village.goods.stone, stone - BUILDINGS.well.cost.stone);
  const well = village.buildings.at(-1);
  assert.ok(!isDone(well));
  assert.match(build(world, site), /stands here|lane/);
  days(world, 2);
  assert.ok(isDone(well));
  assert.equal(questsOf(world)[0].done, true);
  const before = village.goods.stone;
  assert.equal(takeDown(world, well.id), null);
  assert.equal(village.goods.stone, before + Math.floor(BUILDINGS.well.cost.stone * VILLAGE.returns));
  assert.equal(cellAt(world, well.x, well.y).built, undefined);
  assert.match(takeDown(world, homeOf(village).id), /stays/);
  assert.ok(isValidWorld(world));
});

test('nothing is built without the goods, in water or beyond the land', () => {
  const world = generateVillage(7), site = placeFor(world, 'cottage');
  world.village.goods.wood = 5;
  assert.match(build(world, site), /15 more wood/);
  assert.match(whyNot(world, siteOf(world, 'cottage', 0, 0)), /edge/);
  const water = world.cells.findIndex((cell, i) => cell.type === 'water' && i % world.size > 3 && i % world.size < world.size - 4 && i > world.size * 4 && i < world.size * (world.size - 4));
  assert.match(whyNot(world, siteOf(world, 'cottage', water % world.size, Math.floor(water / world.size))), /water|stands|edge/);
});

test('people find work, bring goods home, and a trader deals for gold', () => {
  const world = generateVillage(21), { village } = world;
  assert.match(trade(world, 'wood', -10), /Market Stall/);
  for (const kind of ['well', 'lumber', 'garden', 'market']) found(world, placeFor(world, kind), 1);
  days(world, 4);
  for (const kind of ['lumber', 'garden', 'market']) assert.ok(workersOf(village, village.buildings.find((b) => b.kind === kind)).length > 0, kind);
  assert.ok(village.total.wood > 0);
  while (world.clock.hour !== 12) tick(world);
  const gold = village.goods.gold, wood = village.goods.wood;
  assert.equal(trade(world, 'wood', -10), null);
  assert.equal(village.goods.wood, wood - 10);
  assert.ok(village.goods.gold > gold);
  const camp = village.buildings.find((b) => b.kind === 'lumber');
  setHands(world, camp.id, 0);
  assert.equal(workersOf(village, camp).length, 0);
  assert.ok(isValidWorld(world));
});

test('a village that is looked after grows, and one without food does not', () => {
  const world = generateVillage(21), { village } = world;
  for (const kind of ['well', 'lumber', 'garden', 'garden', 'fisher', 'cottage', 'cottage']) { const site = placeFor(world, kind); if (site) found(world, site, 1); }
  days(world, 12);
  assert.ok(village.people.length > PEOPLE.first, `${village.people.length} people`);
  assert.ok(foodIn(village) > 0);
  const poor = generateVillage(21);
  for (const id of ['bread', 'vegetables']) poor.village.goods[id] = 0;
  days(poor, 12);
  assert.ok(poor.village.people.length <= PEOPLE.first);
  assert.ok(isValidWorld(poor));
});

test('the pages of the Village Builder hold every building, and doors are beside them', () => {
  const shown = new Set(Object.values(PAGES).flatMap(({ list }) => list));
  for (const [kind, { first }] of Object.entries(BUILDINGS)) assert.equal(shown.has(kind), !first, kind);
  for (let turn = 0; turn < 4; turn++) {
    const b = { x: 10, y: 10, w: turn % 2 ? 3 : 4, d: turn % 2 ? 4 : 3, turn }, door = doorOf(b);
    assert.ok(door.x < b.x || door.y < b.y || door.x >= b.x + b.w || door.y >= b.y + b.d);
  }
});
