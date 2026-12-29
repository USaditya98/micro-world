import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWheel, DRIVE, nearestOn } from '../js/core/drive.js';
import { planSafari } from '../js/core/safari.js';
import { cellAt, isRiver, isWet } from '../js/world/grid.js';
import { generateWorld } from '../js/world/generator.js';
import { WATER_LEVEL } from '../js/config.js';

const flat = (deep = () => 0, h = () => 0) => (x, y) => (x < 0 || y < 0 || x > 40 || y > 40 ? null : { h: h(x, y), deep: deep(x, y) });
const plain = { dots: [{ x: 20, y: 20 }], length: 1, at: () => ({ x: 20, y: 20 }), zones: [] };
const start = { x: 20, y: 30, yaw: 0, speed: 0 };
const drive = (wheel, seconds, hands, animals = [], each = () => {}) => { let now; for (let t = 0; t < seconds; t += 0.02) { now = wheel.update(0.02, hands, animals); each(now); } return now; };
const wheelOn = (footing, trunks = [], from = start, route = plain) => createWheel(route, { footing, trunks: () => trunks }, from);

test('gas, brake and reverse', () => {
  const wheel = wheelOn(flat());
  const fast = drive(wheel, 3, { gas: 1 });
  assert.ok(fast.speed > 2 && fast.speed <= DRIVE.fast && fast.y < 26 && Math.abs(fast.x - 20) < 0.01);
  const rolling = drive(wheel, 0.5, {});
  assert.ok(rolling.speed > 0 && rolling.speed < fast.speed, 'it rolls on without gas');
  assert.ok(Math.abs(drive(wheel, 1.2, { brake: true }).speed) < 0.01);
  assert.ok(drive(wheel, 1.5, { gas: -1 }).speed < -1, 'then it backs up');
});

test('it turns the way the wheel does, and wider when it is fast', () => {
  const right = drive(wheelOn(flat()), 2, { gas: 1, turn: 1 }), left = drive(wheelOn(flat()), 2, { gas: 1, turn: -1 });
  assert.ok(right.yaw > 0.5 && right.x > 20.5 && left.yaw < -0.5 && left.x < 19.5);
  // Nobody turns on the spot.
  assert.equal(drive(wheelOn(flat()), 1, { turn: 1 }).yaw, 0);
  const slow = wheelOn(flat());
  drive(slow, 1, { gas: 0.2, turn: 1 });
  assert.ok(drive(slow, 0.5, { gas: 0.2, turn: 1 }).steer > right.steer);
});

test('trunks, lakes, cliffs and the end of the land stop it, and it can always back out', () => {
  const places = {
    tree: wheelOn(flat(), [{ x: 20, y: 25, r: 0.25 }]),
    water: wheelOn(flat((x, y) => (y < 25 ? 1.5 : 0))),
    steep: wheelOn(flat(() => 0, (x, y) => (y < 25 ? (25 - y) * 2 : 0))),
    edge: wheelOn(flat(), [], { ...start, y: 4 }),
  };
  for (const [name, wheel] of Object.entries(places)) {
    const hits = new Set(), stood = drive(wheel, 6, { gas: 1 }, [], ({ hit }) => hits.add(hit));
    assert.ok(hits.has(name), `${name}: ${[...hits]}`);
    assert.ok(name === 'edge' ? stood.y > 0.8 : stood.y > 24.9, `${name} at ${stood.y}`);
    const back = drive(wheel, 3, { gas: -1 });
    assert.ok(back.y > stood.y + 1, `${name} lets it go`);
  }
});

test('a trunk beside the way only pushes it aside', () => {
  const past = drive(wheelOn(flat(), [{ x: 20.6, y: 26, r: 0.2 }]), 6, { gas: 1 });
  assert.ok(past.y < 22, `${past.y}`);
});

test('nobody is run over, forwards or backwards', () => {
  for (const [gas, y] of [[1, 22], [-1, 35]]) {
    const wheel = wheelOn(flat()), animal = { id: 1, speciesId: 'deer', x: 20, y };
    let near = Infinity;
    const end = drive(wheel, 8, { gas }, [animal], (now) => { near = Math.min(near, Math.abs(now.y - y)); });
    assert.ok(near > 1.5, `${near}`);
    assert.equal(end.reason, 'blocked');
    assert.equal(end.watched, animal);
    // The other way is still open.
    assert.ok(Math.abs(drive(wheel, 2, { gas: -gas }, [animal]).y - y) > near + 0.8);
  }
});

test('someone who keeps to the road gets all the way round in every land', () => {
  for (const [seed, biome] of [[7], [5], [7, 'ghats'], [7, 'savanna'], [7, 'desert'], [7, 'himalaya'], [7, 'amazon']]) {
    const world = generateWorld(seed, 'Test', 60, biome ?? null), n = world.size + 1;
    const heights = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, at = (a, b) => world.heights[(j + b) * n + i + a]; return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v; };
    const footing = (x, y) => { const cell = cellAt(world, Math.floor(x), Math.floor(y)); if (!cell) return null; const h = heights(x, y); return { h, deep: isWet(world, cell) || isRiver(cell) ? Math.max(0, (cell.river ?? WATER_LEVEL) - h) : 0 }; };
    const trunks = world.cells.flatMap((cell, i) => (cell.tree?.growth >= 0.25 ? [{ x: (i % world.size) + 0.5, y: Math.floor(i / world.size) + 0.5, r: 0.2 }] : []));
    const route = planSafari(world, { footing, trunks }), a = route.at(0), b = route.at(0.8);
    const wheel = createWheel(route, { footing, trunks: () => trunks }, { ...a, yaw: Math.atan2(b.x - a.x, a.y - b.y), speed: 0 });
    let now = wheel.update(0, {}), at = 0, stuck = 0, backs = 0;
    for (let t = 0; t < 420 && at < route.length - 2; t += 0.04) {
      // A careful driver, who looks a little ahead.
      const goal = route.at(at + 1.7), angle = Math.atan2(goal.x - now.x, now.y - goal.y) - now.yaw, off = Math.atan2(Math.sin(angle), Math.cos(angle));
      backs = Math.max(0, backs - 0.04);
      now = wheel.update(0.04, backs ? { gas: -0.8, turn: -Math.sign(off) } : { gas: Math.abs(off) > 0.5 ? 0.3 : 0.6, turn: off * 2.4 });
      stuck = Math.abs(now.speed) < 0.05 && !backs ? stuck + 0.04 : 0;
      if (stuck > 0.6) { backs = 1.4; stuck = 0; }
      const near = nearestOn(route, now), gain = near.at - at;
      if (gain > 0 && gain < 5) at = near.at;
    }
    assert.ok(at >= route.length - 2, `${seed} ${biome ?? 'home'}: ${at.toFixed(1)} of ${route.length.toFixed(1)}`);
  }
});
