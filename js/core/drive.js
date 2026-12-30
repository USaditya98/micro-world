import { SAFARI } from './safari.js';

// The jeep with the player at the wheel. Unlike the driver of a safari it is not bound to the
// road: it goes wherever there is room. Distances are in squares, and speeds in squares per second.
export const DRIVE = {
  // The most it does on the road, beside it, through water, and backwards.
  fast: 4.6, rough: 3, wades: 1.7, back: 1.6,
  gathers: 1.8, brakes: 4.6, rolls: 0.9,
  // How far the front wheels turn, and how quickly.
  turns: 0.6, quick: 2.4,
  // Its room, as three circles from front to back.
  body: 0.5, ends: 0.85,
  // Steeper ground than this is too much, and water deeper than this.
  climbs: 1.1, ford: SAFARI.ford + 0.12,
  // The road is this wide to each side.
  road: 1.3,
  // Whoever swung off it can always climb back from as far as this.
  returns: 3,
  // Distance to an animal at which it stands still, and how long the horn sounds.
  keeps: 2.1, honks: 0.7,
};
const ALONG = [DRIVE.ends, 0, -DRIVE.ends];
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

// footing(x, y) gives { h, deep } of the ground, or null beyond the land. trunks() lists
// { x, y, r } of what stands in the way. start: { x, y, yaw, speed }.
export function createWheel(route, { footing, trunks }, start) {
  let { x, y, yaw } = start, speed = Math.max(0, start.speed ?? 0), steer = start.steer ?? 0, driven = 0, horn = 0;
  const been = new Set();
  const spots = (px, py, turn) => ALONG.map((far) => ({ x: px + Math.sin(turn) * far, y: py - Math.cos(turn) * far, far }));

  const toRoad = (px, py) => route.dots.reduce((near, dot) => Math.min(near, Math.hypot(dot.x - px, dot.y - py)), Infinity);
  // What is wrong with a place, or null. from: where the jeep is now, as it may always get out of trouble.
  function trouble(px, py, turn, way, onRoad) {
    const now = spots(x, y, yaw), next = spots(px, py, turn).map((spot) => ({ ...spot, ground: footing(spot.x, spot.y) }));
    if (next.some(({ ground }) => !ground)) return 'edge';
    // The road was made for jeeps: up its slopes and through its fords it always gets.
    if (onRoad) return null;
    if (next.some(({ ground }, i) => ground.deep > DRIVE.ford && ground.deep > (footing(now[i].x, now[i].y)?.deep ?? 9))) return 'water';
    // Only the end that goes first has to climb.
    const first = way >= 0 ? next[0] : next[2], rise = (first.ground.h - next[1].ground.h) / DRIVE.ends;
    if (Math.abs(rise) > DRIVE.climbs) {
      const was = way >= 0 ? now[0] : now[2], before = ((footing(was.x, was.y)?.h ?? 0) - (footing(x, y)?.h ?? 0)) / DRIVE.ends;
      if (Math.abs(rise) > Math.abs(before)) {
        const far = toRoad(first.x, first.y);
        if (far > DRIVE.returns || far >= toRoad(way >= 0 ? now[0].x : now[2].x, way >= 0 ? now[0].y : now[2].y)) return 'steep';
      }
    }
    return null;
  }

  // hands: { gas, turn, brake }, from -1 to 1. turn: 1 is right. animals: { id, speciesId, x, y }.
  function update(dt, { gas = 0, turn = 0, brake = false } = {}, animals = []) {
    const here = footing(x, y) ?? { h: 0, deep: 0 }, front = footing(x + Math.sin(yaw), y - Math.cos(yaw)), onRoad = route.dots.some((dot) => Math.abs(dot.x - x) < DRIVE.road && Math.abs(dot.y - y) < DRIVE.road && Math.hypot(dot.x - x, dot.y - y) < DRIVE.road);
    const slope = front ? clamp(front.h - here.h, -1, 1) : 0;
    const most = (here.deep > 0.05 ? DRIVE.wades : onRoad ? DRIVE.fast : DRIVE.rough) * clamp(1 - slope * 0.5, 0.5, 1.1);
    // Nobody is run over: the brakes work by themselves.
    const wants = brake ? 0 : gas, way = speed > 0.05 ? 1 : speed < -0.05 ? -1 : Math.sign(wants);
    let watched = null, near = Infinity;
    for (const animal of animals) {
      const dx = animal.x - x, dy = animal.y - y, ahead = (dx * Math.sin(yaw) - dy * Math.cos(yaw)) * way, off = dx * Math.cos(yaw) + dy * Math.sin(yaw);
      if (ahead > 0 && ahead < DRIVE.keeps + (speed * speed) / (2 * DRIVE.brakes) && Math.abs(off) < SAFARI.side + 0.3 && ahead < near) { near = ahead; watched = animal; }
    }
    const held = watched && Math.sign(wants || way) === way;
    let goal = held ? 0 : wants > 0 ? (speed < -0.05 ? 0 : most * wants) : wants < 0 ? (speed > 0.05 ? 0 : DRIVE.back * wants) : 0;
    const rate = held || brake || (wants && !goal) ? DRIVE.brakes : wants ? (Math.abs(speed) > Math.abs(goal) ? 1.8 : DRIVE.gathers) : DRIVE.rolls;
    if (watched && !held) goal = clamp(goal, -DRIVE.back, most);
    speed += clamp(goal - speed, -rate * dt, rate * dt);
    // The faster, the wider the bends.
    const bend = DRIVE.turns * (1 - 0.5 * Math.min(1, Math.abs(speed) / DRIVE.fast));
    steer += clamp(clamp(turn, -1, 1) * bend - steer, -DRIVE.quick * dt, DRIVE.quick * dt);
    let turned = yaw + (speed / SAFARI.axles) * Math.tan(steer) * dt, nx = x + Math.sin(turned) * speed * dt, ny = y - Math.cos(turned) * speed * dt, hit = null, frontal = 0;

    // Trunks and boulders push it aside, or stop it.
    const close = trunks().filter((trunk) => Math.abs(trunk.x - x) < 2.6 && Math.abs(trunk.y - y) < 2.6);
    const deepest = (px, py, angle) => { let most = 0; for (const spot of spots(px, py, angle)) for (const trunk of close) most = Math.max(most, trunk.r + DRIVE.body - Math.hypot(spot.x - trunk.x, spot.y - trunk.y)); return most; };
    if (speed && close.length) {
      const before = deepest(x, y, yaw);
      for (let round = 0; round < 3; round++) for (const far of ALONG) for (const trunk of close) {
        const cx = nx + Math.sin(turned) * far, cy = ny - Math.cos(turned) * far, dx = cx - trunk.x, dy = cy - trunk.y, gap = Math.hypot(dx, dy) || 0.001, push = trunk.r + DRIVE.body - gap;
        if (push <= 0) continue;
        const ux = dx / gap, uy = dy / gap, side = ux * Math.cos(turned) + uy * Math.sin(turned);
        nx += ux * push;
        ny += uy * push;
        turned += clamp(side * push * Math.sign(far) * 0.6, -0.04, 0.04);
        frontal = Math.max(frontal, -(ux * Math.sin(turned) - uy * Math.cos(turned)) * Math.sign(speed));
      }
      if (deepest(nx, ny, turned) > Math.max(0.03, before)) { hit = 'tree'; [nx, ny, turned] = [x, y, yaw]; } else if (frontal > 0.8) hit = 'tree';
    }
    const bad = speed ? trouble(nx, ny, turned, speed, onRoad) : null;
    if (bad) { hit = bad; [nx, ny, turned] = [x, y, yaw]; }
    const far = Math.hypot(nx - x, ny - y) * Math.sign(speed);
    const bump = hit ? Math.abs(speed) : 0;
    if (hit) speed = 0;
    else if (frontal > 0) speed -= speed * Math.min(1, frontal * dt * 5);
    x = nx; y = ny; yaw = turned;
    driven += Math.abs(far);
    horn = Math.max(0, horn - dt);

    const zones = route.zones.map((zone) => ({ zone, far: Math.hypot(zone.x + 0.5 - x, zone.y + 0.5 - y) })).sort((a, b) => a.far - b.far);
    const zone = zones[0]?.far < 4.5 ? zones[0].zone : null;
    if (zone) been.add(zone);
    if (been.size === route.zones.length) { been.clear(); if (zone) been.add(zone); }
    return { x, y, yaw, steer, speed, far, driven, zone, next: zones.find((one) => !been.has(one.zone)) ?? null, reason: held ? 'blocked' : null, watched, choice: null, photo: false, horn: horn > 0, own: true, onRoad, hit, bump };
  }
  return { update, honk() { horn = DRIVE.honks; } };
}

// The closest place on the road: how far along it, how far away, and which way the road goes there.
export function nearestOn(route, { x, y }) {
  let at = 0, far = Infinity;
  route.dots.forEach((dot, i) => { const gap = Math.hypot(dot.x - x, dot.y - y); if (gap < far) { far = gap; at = (i / route.dots.length) * route.length; } });
  const a = route.at(at - 0.6), b = route.at(at + 0.6);
  return { at, far, yaw: Math.atan2(b.x - a.x, a.y - b.y) };
}
