import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDriver, planSafari, SAFARI } from '../js/core/safari.js';
import { findWay } from '../js/core/route.js';
import { cellAt, isRiver, isWet } from '../js/world/grid.js';
import { generateWorld } from '../js/world/generator.js';
import { WATER_LEVEL } from '../js/config.js';

const lands = [[7], [5], [23], [7, 'ghats'], [7, 'savanna'], [7, 'desert']];
function ground(world) {
  const heights = (x, y) => {
    const n = world.size + 1, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, at = (a, b) => world.heights[(j + b) * n + i + a];
    return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
  };
  const footing = (x, y) => {
    const cell = cellAt(world, Math.floor(x), Math.floor(y));
    if (!cell) return null;
    const h = heights(x, y);
    return { h, deep: isWet(world, cell) || isRiver(cell) ? Math.max(0, (cell.river ?? WATER_LEVEL) - h) : 0 };
  };
  const trunks = world.cells.flatMap((cell, i) => (cell.tree?.growth >= 0.25 ? [{ x: (i % world.size) + 0.5, y: Math.floor(i / world.size) + 0.5, r: 0.2 }] : []));
  return { footing, trunks };
}
const plans = lands.map(([seed, biome]) => { const world = generateWorld(seed, 'Test', 60, biome ?? null), land = ground(world); return { world, ...land, name: `${seed} ${biome ?? 'home'}`, route: planSafari(world, land) }; });

test('every land has a round trip past several sights', () => {
  for (const { route, name } of plans) {
    assert.ok(route, `${name} has a road`);
    assert.ok(route.length > SAFARI.shortest, `${name}: ${route.length}`);
    assert.ok(route.zones.length >= 2, `${name}: ${route.zones.map((zone) => zone.id)}`);
  }
});

test('the road stays on the land, out of lakes, and clear of trunks', () => {
  for (const { route, footing, trunks, name } of plans) {
    let tight = 0;
    for (const dot of route.dots) {
      const place = footing(dot.x, dot.y);
      assert.ok(place, `${name} leaves the land at ${dot.x},${dot.y}`);
      assert.ok(place.deep <= SAFARI.ford + 0.12, `${name}: ${place.deep} deep`);
      if (trunks.some((trunk) => Math.hypot(trunk.x - dot.x, trunk.y - dot.y) < trunk.r + SAFARI.side * 0.8)) tight += 1;
    }
    assert.ok(tight / route.dots.length < 0.02, `${name}: ${tight} of ${route.dots.length} dots too close to a trunk`);
  }
});

test('dots are evenly spaced, and the end meets the beginning', () => {
  for (const { route } of plans) {
    const gaps = route.dots.map((dot, i) => Math.hypot(dot.x - route.dots[(i + 1) % route.dots.length].x, dot.y - route.dots[(i + 1) % route.dots.length].y));
    assert.ok(Math.max(...gaps) < 0.3 && Math.min(...gaps) > 0.1, `${Math.min(...gaps)} to ${Math.max(...gaps)}`);
    // Nor does it ever turn on the spot.
    const { dots } = route, n = dots.length;
    dots.forEach((dot, i) => {
      const from = dots[(i + n - 4) % n], to = dots[(i + 4) % n], turn = Math.atan2(to.x - dot.x, to.y - dot.y) - Math.atan2(dot.x - from.x, dot.y - from.y);
      assert.ok(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 1.7, `a hairpin at ${dot.x},${dot.y}`);
    });
    const a = route.at(0), b = route.at(route.length);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 0.01);
  }
});

test('planning a road changes nothing', () => {
  const world = generateWorld(5, 'Test'), before = JSON.stringify(world);
  planSafari(world, ground(world));
  assert.equal(JSON.stringify(world), before);
});

const drive = (driver, seconds, animals) => { let now; for (let t = 0; t < seconds; t += 0.05) now = driver.update(0.05, typeof animals === 'function' ? animals(now) : animals); return now; };
test('it cruises, goes slowly and pauses when asked', () => {
  const [{ route }] = plans, open = { ...route, zones: [] }, driver = createDriver(open);
  let fastest = 0;
  drive(driver, 20, (now) => { fastest = Math.max(fastest, now?.speed ?? 0); return []; });
  assert.ok(fastest > 2.2 && fastest <= SAFARI.speeds.cruise + 0.01, `${fastest}`);
  driver.set('slow');
  assert.ok(drive(driver, 5, []).speed <= SAFARI.speeds.slow + 0.01);
  driver.set('pause');
  assert.equal(drive(driver, 5, []).speed, 0);
  driver.set('cruise');
  driver.stopForPhoto();
  assert.equal(drive(driver, 5, []).speed, 0);
  driver.stopForPhoto();
  assert.ok(drive(driver, 5, []).speed > 0.5);
});

test('it stops a while for a new animal, goes gently past known ones, and never runs one over', () => {
  const [{ route }] = plans, open = { ...route, zones: [] }, beside = (far, aside, fresh) => { const p = route.at(far), q = route.at(far + 0.5), yaw = Math.atan2(q.x - p.x, p.y - q.y); return { id: 'a', speciesId: 'deer', x: p.x + Math.cos(yaw) * aside, y: p.y + Math.sin(yaw) * aside, fresh }; };
  const watcher = createDriver(open);
  let stood = 0;
  // Less than one round, as the next time it stops again.
  drive(watcher, 28, (now) => { if (now && now.speed === 0 && now.reason === 'waits') stood += 0.05; return [beside(12, 4, true)]; });
  assert.ok(stood > SAFARI.waits * 0.5 && stood < SAFARI.waits + 1, `stood for ${stood} s`);
  const passer = createDriver(open);
  let slowest = 9, near = 9;
  drive(passer, 30, (now) => { const deer = beside(14, 4, false); if (now?.at > 6 && now.at < 16) { slowest = Math.min(slowest, now.speed); near = Math.min(near, Math.hypot(now.x - deer.x, now.y - deer.y)); } return [deer]; });
  assert.ok(slowest > 0.3 && slowest < 1.3, `${slowest}`);
  const careful = createDriver({ ...open, fits: () => true });
  const still = beside(12, 0, false);
  let nearest = 9;
  const measure = (now) => { if (now) { const dx = still.x - now.x, dy = still.y - now.y, ahead = dx * Math.sin(now.yaw) - dy * Math.cos(now.yaw), off = dx * Math.cos(now.yaw) + dy * Math.sin(now.yaw); if (Math.abs(ahead) < 1.2) nearest = Math.min(nearest, Math.abs(off)); } return [still]; };
  const end = drive(careful, 7, measure);
  assert.equal(end.speed, 0);
  assert.ok(end.at < 12 - 1.2, `${end.at}`);
  // It does not stand there forever, and leaves room as it goes around.
  const past = drive(careful, 50, measure);
  assert.ok(past.driven > 14, `drove ${past.driven}`);
  assert.ok(nearest > SAFARI.side, `passed at ${nearest}`);
  // Without room beside the road, only the horn helps.
  const narrow = createDriver({ ...open, fits: () => false });
  let horns = 0;
  const waits = drive(narrow, 30, (now) => { if (now?.horn) horns += 0.05; return [beside(12, 0, false)]; });
  assert.equal(waits.speed, 0);
  assert.ok(horns > 1 && horns < 8, `${horns}`);
});

test('a way goes around walls and gives up when there is none', () => {
  const wall = (x, y) => (x === 5 && y < 9 ? 0 : 1), flat = () => 0;
  const path = findWay(10, { x: 1, y: 1 }, { x: 8, y: 1 }, { cost: wall, height: flat });
  assert.ok(path.length > 15 && path.every((p) => wall(Math.floor(p.x), Math.floor(p.y))));
  assert.equal(findWay(10, { x: 1, y: 1 }, { x: 8, y: 1 }, { cost: (x) => (x === 5 ? 0 : 1), height: flat }), null);
});
