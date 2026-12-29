import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CANOE, createPaddling, farFromCanoe, inCanoe, lakesOf, landingOf, mooringsOf } from '../js/core/boat.js';
import { CAMP, doorOf, lieOf, logFor, siteFor, tentBlocks, whyNot } from '../js/core/camp.js';
import { cellAt, isRiver, isWet } from '../js/world/grid.js';
import { generateWorld } from '../js/world/generator.js';
import { ambientAt } from '../js/core/field.js';
import { WALKER } from '../js/data/walker.js';
import { WATER_LEVEL } from '../js/config.js';

const pond = (x, y) => (Math.hypot(x - 20, y - 20) < 8 ? 1.5 : -0.4);
const paddling = (depth = () => 2, trunks = []) => createPaddling({ x: 20, y: 20, yaw: 0 }, { depth, trunks: () => trunks });
const row = (boat, seconds, hands, each = () => {}) => { for (let t = 0; t < seconds; t += 0.02) each(boat.update(0.02, hands)); return boat.now; };
const land = (h = () => 0, deep = () => 0) => (x, y) => (x < 0 || y < 0 || x > 40 || y > 40 ? null : { h: h(x, y), deep: deep(x, y) });
const me = { x: 20, y: 20, yaw: 0 };
const ground = (more = {}) => ({ footing: land(), trunks: [], things: [], rings: [], rain: 0, iced: () => false, ...more });

test('strokes push a canoe ahead, and the water brings it to rest', () => {
  const boat = paddling();
  let dips = 0, sides = new Set();
  const now = row(boat, 12, { ahead: 1 }, (now) => { dips += now.dips ? 1 : 0; sides.add(now.side); });
  assert.ok(now.speed > 0.7 && now.speed < 2.2, `speed ${now.speed}`);
  assert.ok(now.boat.y < 12 && Math.abs(now.boat.x - 20) < 0.01, 'north, where its bow points');
  assert.ok(dips >= 6 && dips <= 16, `${dips} strokes`);
  assert.equal(sides.size, 2, 'on both sides by turns');
  assert.ok(Math.abs(row(boat, 12, {}).speed) < 0.1);
});

test('it turns the way it is asked to, and backs up slowly', () => {
  assert.ok(row(paddling(), 2, { turn: 1 }).boat.yaw > 0.5);
  const left = row(paddling(), 2, { turn: -1 });
  assert.ok(left.boat.yaw < -0.5 && left.side === 1, 'the paddle pushes on the other side');
  const back = row(paddling(), 6, { ahead: -1 });
  assert.ok(back.speed < -0.1 && back.speed > -1 && back.boat.y > 20);
});

test('a canoe stays in the water, and stops at trunks', () => {
  for (const turn of [0, 0.4, -1]) {
    const boat = paddling(pond);
    let bumps = 0;
    row(boat, 40, { ahead: 1, turn }, (now) => { bumps += now.bump ? 1 : 0; assert.ok(pond(now.boat.x, now.boat.y) > 0); });
    if (!turn) assert.ok(bumps > 0, 'the shore holds it');
    assert.ok(boat.floats);
  }
  assert.ok(row(paddling(() => 2, [{ x: 20, y: 14, r: 0.3 }]), 20, { ahead: 1 }).boat.y > 14);
});

test('people step out onto the closest shore, and into the water where there is none', () => {
  const stands = (x, y) => (pond(x, y) > 0 ? null : 0);
  assert.equal(landingOf({ x: 20, y: 20, yaw: 0 }, stands), null);
  const canoe = { x: 20, y: 13.2, yaw: 0 }, at = landingOf(canoe, stands);
  assert.ok(at && stands(at.x, at.y) === 0 && farFromCanoe(canoe, at) >= 0.3);
  assert.equal(farFromCanoe(canoe, inCanoe(canoe, CANOE.seat)), 0);
});

test('canoes lie on the shores of larger lakes, the same ones every time', () => {
  let found = 0;
  for (const seed of [3, 11, 27]) {
    const world = generateWorld(seed, 'Test', 60, 'ghats'), before = JSON.stringify(world.cells);
    const depth = (x, y) => { const cell = cellAt(world, Math.floor(x), Math.floor(y)); return cell ? (WATER_LEVEL - cell.elevation) * 3 : null; };
    const lakes = lakesOf(world), moored = mooringsOf(world, { depth, trunks: [] });
    assert.ok(lakes.flat().every(({ x, y }) => isWet(world, cellAt(world, x, y)) && !isRiver(cellAt(world, x, y))));
    assert.ok(moored.length <= Math.min(CANOE.most, lakes.filter((lake) => lake.length >= CANOE.lake).length));
    for (const canoe of moored) {
      const bow = inCanoe(canoe, CANOE.long), stern = inCanoe(canoe, -CANOE.long);
      assert.ok(depth(bow.x, bow.y) > 0 && depth(bow.x, bow.y) > depth(stern.x, stern.y), 'its bow in the water');
      for (const other of moored) assert.ok(other === canoe || Math.hypot(other.x - canoe.x, other.y - canoe.y) >= CANOE.apart);
    }
    assert.deepEqual(mooringsOf(world, { depth, trunks: [] }), moored);
    assert.equal(JSON.stringify(world.cells), before, 'the world stays as it is');
    found += moored.length;
  }
  assert.ok(found > 0, 'at least one lake has a canoe');
});

test('a fire and a tent need dry, open and even ground', () => {
  for (const kind of ['fire', 'tent']) {
    const site = siteFor(kind, me, ground());
    assert.ok(Math.abs(site.x - 20) < 1e-9 && Math.abs(site.y - (20 - CAMP[kind].ahead)) < 1e-9, 'straight ahead');
    assert.match(siteFor(kind, me, ground({ footing: land(() => 0, () => 0.2) })).no, /wet/);
    assert.match(siteFor(kind, me, ground({ iced: () => true })).no, /ice/);
    assert.match(siteFor(kind, me, ground({ footing: land((x) => x) })).no, /flat/);
    assert.match(siteFor(kind, { x: 20, y: 0.5, yaw: 0 }, ground()).no, /room/);
    // A trunk straight ahead: a little aside is fine.
    const tree = { x: 20, y: 20 - CAMP[kind].ahead - 0.2, r: 0.15 }, aside = siteFor(kind, me, ground({ trunks: [tree] }));
    assert.ok(!aside.no && !whyNot(kind, aside, ground({ trunks: [tree] })) && whyNot(kind, site, ground({ trunks: [tree] })));
  }
});

test('they lean with a gentle slope', () => {
  const lie = lieOf('tent', { x: 20, y: 20, yaw: 0 }, land((x, y) => 0.1 * x - 0.2 * y));
  assert.ok(Math.abs(lie.right - 0.1) < 1e-9 && Math.abs(lie.ahead - 0.2) < 1e-9 && lie.rough < 1e-9 && Math.abs(lie.h + 2) < 1e-9);
  assert.equal(whyNot('tent', { x: 20, y: 20, yaw: 0 }, ground({ footing: land((x, y) => 0.1 * x - 0.2 * y) })), null);
  assert.match(whyNot('tent', { x: 20, y: 20, yaw: 0 }, ground({ footing: land((x) => (x > 20.3 ? 0.5 : 0)) })), /flat/, 'but not over a step');
});

test('a fire uses the stones of a bench again, and does not burn in hard rain', () => {
  const ring = { x: 21, y: 20.5, yaw: 1 };
  assert.deepEqual(siteFor('fire', me, ground({ rings: [{ x: 30, y: 30, yaw: 0 }, ring] })), { ...ring, ring: true });
  assert.ok(!siteFor('fire', me, ground({ rings: [{ x: 30, y: 30, yaw: 0 }] })).ring);
  assert.match(siteFor('fire', me, ground({ rain: 0.8, rings: [ring] })).no, /rain/);
  assert.ok(!siteFor('tent', me, ground({ rain: 0.8 })).no, 'a tent can always be pitched');
});

test('the log beside a fire faces it, and nobody stands in its way', () => {
  const fire = siteFor('fire', me, ground()), log = logFor(fire, me, ground());
  assert.ok(Math.abs(Math.hypot(log.x - fire.x, log.y - fire.y) - CAMP.seat) < 1e-9 && Math.hypot(log.x - me.x, log.y - me.y) >= 0.75);
  assert.ok(Math.hypot(log.x + Math.sin(log.yaw) * CAMP.seat - fire.x, log.y - Math.cos(log.yaw) * CAMP.seat - fire.y) < 1e-6);
  const around = Array.from({ length: 24 }, (_, k) => ({ x: fire.x + Math.sin(k * 0.262) * CAMP.seat, y: fire.y - Math.cos(k * 0.262) * CAMP.seat, r: 0.2 }));
  assert.equal(logFor(fire, me, ground({ trunks: around })), null);
});

test('whoever pitched a tent stands in front of its door', () => {
  const tent = siteFor('tent', me, ground()), door = doorOf(tent);
  assert.ok(Math.hypot(door.x - me.x, door.y - me.y) < CAMP.door);
  for (const block of tentBlocks(tent)) assert.ok(Math.hypot(block.x - door.x, block.y - door.y) > block.r && Math.hypot(block.x - me.x, block.y - me.y) > block.r);
});

test('a fast swimmer hears splashes, not steps', () => {
  const world = generateWorld(3), fast = { pace: 2, moving: true };
  assert.equal(ambientAt(world, { ...fast, afloat: 'Your own splashes' }).says, 'Your own splashes');
  assert.equal(ambientAt(world, fast).says, 'Your running steps');
});

test('swimming is slower than walking, and begins where feet no longer reach the ground', () => {
  assert.ok(WALKER.swims < WALKER.walks && WALKER.races > WALKER.swims && WALKER.races < WALKER.runs);
  // One square is four metres.
  assert.ok(WALKER.floats * 4 > 1 && WALKER.floats > WALKER.sinks);
});
