import { SPECIES } from '../data/species.js';
import { FOREST } from '../data/trees.js';
import { cellAt, isRiver, isWet, landBounds } from '../world/grid.js';
import { curveThrough, findWay, rounded } from './route.js';

// A drive through the forest in a jeep: where its road runs, and how its driver drives. It only
// looks at the world. Distances are in squares, and speeds in squares per second.
export const SAFARI = {
  // How wide the jeep is to each side, and the space between its axles.
  side: 0.66, axles: 1.72,
  // Water no deeper than this can be driven through, and ground no steeper than this climbed.
  ford: 0.5, climbs: 0.75,
  speeds: { pause: 0, slow: 1.25, cruise: 3.1 },
  // Near animals and at the sights.
  gently: 1.05, sights: 1.7,
  // From here the driver slows down for an animal, and from here stops for one that is new.
  sees: 11, close: 5, stops: 7.5, waits: 8,
  // After so many seconds it goes around whoever stays on the road, with so much room.
  patience: 4, room: 1.3,
  gathers: 1.3, brakes: 2.6,
  shortest: 24,
};
// What a kilometre an hour is, for the speedometer.
export const kmh = (speed) => Math.round(speed * 5.8);

const SIGHTS = {
  water: { name: 'Waterhole', says: 'Animals come here to drink.' },
  high: { name: 'Overlook', says: 'You can see far across the land from here.' },
  woods: { name: 'Deep Forest', says: 'Keep an eye on the shadows between the trees.' },
  plain: { name: 'Grazing Plain', says: 'Grazers like the open grass.' },
  ford: { name: 'River Crossing', says: 'Hold on. The road goes through the water.' },
};

// rules: how hard each square is for a jeep. footing(x, y) gives { h, deep }.
function rulesFor(world, footing) {
  const { size, cells } = world, hard = new Float32Array(size * size);
  const tree = (x, y) => (cellAt(world, x, y)?.tree?.growth ?? 0) >= FOREST.blocks;
  cells.forEach((_, i) => {
    const x = i % size, y = Math.floor(i / size), cell = cellAt(world, x, y);
    if (!cell || tree(x, y)) return;
    let cost = cell.type === 'rock' ? 3 : 1;
    if (isWet(world, cell)) {
      if (!isRiver(cell) || (footing(x + 0.5, y + 0.5)?.deep ?? 9) > SAFARI.ford) return;
      cost = 5;
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      // Close between trees, and too close to the end of the land.
      if (!cellAt(world, x + dx, y + dy)) cost += 1.5;
      else if (tree(x + dx, y + dy)) cost += dx && dy ? 0.5 : 1.4;
    }
    hard[i] = cost;
  });
  return hard;
}

// The largest piece of land that the jeep can get around in.
function largestPart({ size }, hard, height) {
  const part = new Int32Array(hard.length);
  let best = 0, most = 0, name = 0;
  for (let first = 0; first < hard.length; first++) {
    if (!hard[first] || part[first]) continue;
    name += 1;
    const list = [first];
    part[first] = name;
    for (const at of list) {
      const x = at % size, y = Math.floor(at / size), h = height(x + 0.5, y + 0.5);
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const nx = x + dx, ny = y + dy, to = ny * size + nx;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size || !hard[to] || part[to] || Math.abs(height(nx + 0.5, ny + 0.5) - h) > SAFARI.climbs) continue;
        part[to] = name;
        list.push(to);
      }
    }
    if (list.length > most) { most = list.length; best = name; }
  }
  return (x, y) => part[y * size + x] === best;
}

// The best place of each kind that is worth a visit, some way apart from the others.
function findSights(world, reachable, height) {
  const { size } = world, { radius } = landBounds(world), apart = Math.min(10, radius * 0.42), found = [];
  const around = (x, y, reach, count) => {
    let sum = 0;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) { const cell = cellAt(world, x + dx, y + dy); if (cell) sum += count(cell); }
    return sum / (reach * 2 + 1) ** 2;
  };
  const lake = (cell) => (isWet(world, cell) && !isRiver(cell) ? 1 : 0), stands = (cell) => ((cell.tree?.growth ?? 0) > 0.3 ? 1 : 0);
  const score = {
    ford: (x, y, cell) => (isWet(world, cell) && isRiver(cell) ? 1 : 0),
    water: (x, y, cell) => (isWet(world, cell) || !around(x, y, 2, lake) ? 0 : Math.min(0.3, around(x, y, 3, lake)) + 0.2 - around(x, y, 1, stands)),
    high: (x, y, cell) => (isWet(world, cell) ? 0 : Math.max(0, height(x + 0.5, y + 0.5) - 0.9) * 0.3 - around(x, y, 2, stands) * 0.3),
    plain: (x, y, cell) => (isWet(world, cell) || cell.type !== 'soil' ? 0 : around(x, y, 3, (c) => c.grass ?? 0) - around(x, y, 3, stands) * 2),
    woods: (x, y, cell) => (isWet(world, cell) ? 0 : around(x, y, 3, stands)),
  };
  for (const [id, rate] of Object.entries(score)) {
    let best = null;
    for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
      if (!reachable(x, y) || found.some((spot) => Math.hypot(spot.x - x, spot.y - y) < apart)) continue;
      const luck = Math.sin(x * 12.9898 + y * 78.233 + (world.seed ?? 0)) * 43758.5453, good = rate(x, y, cellAt(world, x, y));
      if (good > 0.02 && !(good + (luck - Math.floor(luck)) * 0.02 <= best?.good)) best = { id, x, y, good: good + (luck - Math.floor(luck)) * 0.02 };
    }
    if (best) found.push(best);
  }
  // Where most grazers are today, the road passes as well.
  const herd = world.organisms.filter((o) => o.alive && reachable(o.x, o.y) && (SPECIES[o.speciesId].body ?? 1) >= 1.5 && !SPECIES[o.speciesId].flies);
  let crowd = null;
  for (const one of herd) {
    const kin = herd.filter((o) => o.speciesId === one.speciesId && Math.hypot(o.x - one.x, o.y - one.y) < 6).length;
    if (kin >= 2 && !(kin <= crowd?.kin) && found.every((spot) => Math.hypot(spot.x - one.x, spot.y - one.y) >= apart * 0.7)) crowd = { id: 'herd', x: one.x, y: one.y, kin, name: `${SPECIES[one.speciesId].name} Crossing`, says: 'They often cross the road around here.' };
  }
  if (crowd) found.push(crowd);
  return found.map((spot) => ({ ...SIGHTS[spot.id], ...spot }));
}

// Ways that lead into a dead end and back out again are left out.
function withoutSpurs(path) {
  const out = [];
  for (const p of path) {
    const last = out.at(-1), before = out.at(-2);
    if (last && last.x === p.x && last.y === p.y) continue;
    if (before && before.x === p.x && before.y === p.y) out.pop();
    else out.push(p);
  }
  while (out.length > 3) {
    if (out[0].x === out.at(-1).x && out[0].y === out.at(-1).y) out.pop();
    else if (out[1].x === out.at(-1).x && out[1].y === out.at(-1).y) out.shift();
    else break;
  }
  return out;
}

// Short side trips that come straight back to where they left the road are left out too.
function withoutLoops(path) {
  const out = [...path];
  for (let i = 0; i < out.length; i++) for (let j = Math.min(out.length - 1, i + 9); j > i + 3; j--) if (Math.hypot(out[i].x - out[j].x, out[i].y - out[j].y) < 1.6) { out.splice(i + 1, j - i - 1); break; }
  return out;
}

const turnAt = (dots, i, k = 4) => {
  const n = dots.length, a = dots[(i - k + n) % n], p = dots[i], b = dots[(i + k) % n], turn = Math.atan2(b.x - p.x, b.y - p.y) - Math.atan2(p.x - a.x, p.y - a.y);
  return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
};

// Where the road turns on the spot, the narrow way in and out is given up.
function withoutHairpins(dots) {
  let i = 0;
  for (let k = 1; k < dots.length; k++) if (turnAt(dots, k) > turnAt(dots, i)) i = k;
  if (turnAt(dots, i) < 1.6) return dots;
  const n = dots.length, near = (k) => dots[(k + n * 2) % n];
  let k = 4;
  while (k < n / 4 && Math.hypot(near(i - k).x - near(i + k).x, near(i - k).y - near(i + k).y) < 1.5) k += 1;
  return Array.from({ length: n - 2 * k + 1 }, (_, m) => near(i + k + m));
}

// Hairpins become bends that a jeep can take.
function eased(dots, fits) {
  let points = dots;
  const n = points.length, near = (i) => points[(i + n) % n];
  for (let round = 0; round < 60; round++) {
    const sharp = new Uint8Array(n);
    points.forEach((_, i) => {
      if (turnAt(points, i) > 0.75) for (let k = -8; k <= 8; k++) sharp[(i + k + n) % n] = 1;
    });
    if (!sharp.includes(1)) break;
    points = points.map((p, i) => {
      if (!sharp[i]) return p;
      let x = 0, y = 0;
      for (let k = -5; k <= 5; k++) { x += near(i + k).x / 11; y += near(i + k).y / 11; }
      return fits(x, y) ? { x, y } : p;
    });
  }
  return points;
}

// Pieces of road that ended up under water move to the nearest shore.
function onShore(dots, dry) {
  let points = dots;
  for (let round = 0; round < 10 && !points.every(dry); round++) {
    const ashore = points.map((p) => {
      if (dry(p)) return p;
      for (let far = 0.15; far <= 2.4; far += 0.15) for (let k = 0; k < 16; k++) {
        const to = { x: p.x + Math.cos((k * Math.PI) / 8) * far, y: p.y + Math.sin((k * Math.PI) / 8) * far };
        if (dry(to)) return to;
      }
      return p;
    });
    points = rounded(ashore, 3, true).map((p, i) => (dry(p) ? p : ashore[i]));
  }
  return points;
}

// The trunks around a place, without going through the whole forest.
function nearby(trunks) {
  const boxes = new Map(), box = (x, y) => Math.floor(y / 2) * 4096 + Math.floor(x / 2);
  for (const trunk of trunks) { const id = box(trunk.x, trunk.y); if (boxes.has(id)) boxes.get(id).push(trunk); else boxes.set(id, [trunk]); }
  const none = [];
  return function* around(x, y) { for (let dy = -2; dy <= 2; dy += 2) for (let dx = -2; dx <= 2; dx += 2) yield* boxes.get(box(x + dx, y + dy)) ?? none; };
}

// A round trip past the sights of this land, or null where there is no room for one.
// trunks: { x, y, r } of whatever stands in the way. A way that leads through deep water, between
// trunks that are too close, or past a single sight is planned again: rounded off less, or without one of the stops.
export function planSafari(world, ground) {
  let best = planRoad(world, ground);
  for (const change of best?.good >= 2 ? [] : [{ rounds: 5 }, { rounds: 2 }, ...(best?.sights ?? []).map((left) => ({ left }))]) {
    const other = planRoad(world, ground, change);
    if (other && other.good > best.good) best = other;
    if (best.good >= 2) break;
  }
  if (!best) return null;
  const { good, sights, ...road } = best;
  return road;
}

function planRoad(world, { footing, trunks = [] }, { left = null, rounds = 14 } = {}) {
  const { size } = world, height = (x, y) => footing(x, y)?.h ?? 0, hard = rulesFor(world, footing), reachable = largestPart(world, hard, height);
  const around = nearby(trunks), sights = findSights(world, reachable, height).filter(({ id }) => id !== left?.id);
  const bounds = landBounds(world), stops = [...sights];
  // Small or plain lands need a few more corners for a round trip.
  for (let k = 0; stops.length < 4 && k < 8; k++) {
    const a = k * 2.4, near = { x: Math.floor(bounds.x + Math.cos(a) * bounds.radius * 0.45), y: Math.floor(bounds.y + Math.sin(a) * bounds.radius * 0.45) };
    if (cellAt(world, near.x, near.y) && reachable(near.x, near.y) && stops.every((s) => Math.hypot(s.x - near.x, s.y - near.y) > bounds.radius * 0.3)) stops.push({ id: null, ...near });
  }
  if (stops.length < 3) return null;
  const middle = { x: stops.reduce((sum, s) => sum + s.x, 0) / stops.length, y: stops.reduce((sum, s) => sum + s.y, 0) / stops.length };
  stops.sort((a, b) => Math.atan2(a.y - middle.y, a.x - middle.x) - Math.atan2(b.y - middle.y, b.x - middle.x));
  const used = new Set(), whole = [];
  const cost = (x, y) => (reachable(x, y) ? hard[y * size + x] * (used.has(y * size + x) ? 5 : 1) : 0);
  let from = stops[0];
  for (const to of [...stops.slice(1), stops[0]]) {
    const path = findWay(size, from, to, { cost, height, steepest: SAFARI.climbs });
    if (!path) continue;
    whole.push(...path);
    for (const p of path.slice(2, -2)) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) used.add(Math.floor(p.y + dy) * size + Math.floor(p.x + dx));
    from = to;
  }
  let road = withoutLoops(withoutSpurs(whole));
  if (road.length < SAFARI.shortest) return null;
  // Wide bends, and room beside every trunk.
  const dry = ({ x, y }) => (footing(x, y)?.deep ?? 9) <= SAFARI.ford;
  for (let round = 0; round < rounds; round++) {
    const before = road;
    road = rounded(road, 2, true).map((p, i) => {
      let { x, y } = p;
      for (const trunk of around(x, y)) {
        const dx = x - trunk.x, dy = y - trunk.y, far = Math.hypot(dx, dy), room = trunk.r + SAFARI.side + 0.12;
        if (far < room && far > 0.001) { x += (dx / far) * (room - far); y += (dy / far) * (room - far); }
      }
      // A bend is not cut short through a lake.
      return [{ x, y }, p, before[i]].find(dry) ?? p;
    });
  }
  const fits = (x, y) => (footing(x, y)?.deep ?? 9) <= SAFARI.ford && ![...around(x, y)].some((trunk) => Math.hypot(trunk.x - x, trunk.y - y) <= trunk.r + SAFARI.side * 0.85);
  let curve = curveThrough(eased(curveThrough(road).dots, fits));
  for (let round = 0; round < 8 && curve.dots.some((_, i) => turnAt(curve.dots, i) >= 1.6); round++) curve = curveThrough(eased(withoutHairpins(curve.dots), fits));
  // The curve between two dots can lean out again a little.
  for (let round = 0; round < 6 && !curve.dots.every(dry); round++) curve = curveThrough(onShore(curve.dots, dry));
  if (curve.length < SAFARI.shortest) return null;
  const zones = sights.map((spot) => {
    let at = 0, near = Infinity;
    curve.dots.forEach((dot, i) => { const far = Math.hypot(dot.x - spot.x - 0.5, dot.y - spot.y - 0.5); if (far < near) { near = far; at = (i / curve.dots.length) * curve.length; } });
    return { ...spot, at, near };
  }).filter((zone) => zone.near < (zone.id === 'ford' ? 4.5 : 6)).sort((a, b) => a.at - b.at).map((zone) => ({ ...zone, look: outlook(world, zone, height) }));
  const wet = curve.dots.some((dot) => (footing(dot.x, dot.y)?.deep ?? 9) > SAFARI.ford + 0.1);
  const tight = curve.dots.filter(({ x, y }) => [...around(x, y)].some((trunk) => Math.hypot(trunk.x - x, trunk.y - y) < trunk.r + SAFARI.side * 0.8)).length;
  return { ...curve, zones, fits, sights, good: zones.length - (wet ? 20 : 0) - (tight > curve.dots.length * 0.015 ? 10 : 0) };
}

// Which way there is something to see: the water, the valley, or the herd.
function outlook(world, { id, x, y }, height) {
  if (id === 'woods' || id === 'ford') return null;
  let sx = 0, sy = 0;
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
    const cell = cellAt(world, x + dx, y + dy), far = Math.hypot(dx, dy);
    if (!cell || !far) continue;
    const pull = id === 'water' ? (isWet(world, cell) && !isRiver(cell) ? 1 : 0) : id === 'high' ? height(x + 0.5, y + 0.5) - height(x + dx + 0.5, y + dy + 0.5) : id === 'plain' ? (cell.tree ? -0.5 : cell.grass ?? 0) : 0;
    sx += (dx / far) * pull;
    sy += (dy / far) * pull;
  }
  return Math.hypot(sx, sy) > 0.5 ? Math.atan2(sx, -sy) : null;
}

const between = (a, b, length) => { const d = (((b - a) % length) + length) % length; return d > length / 2 ? d - length : d; };

// The driver. choice: pause, slow or cruise, as the passenger asks for.
export function createDriver(route, start = 0) {
  let at = start, speed = 0, choice = 'cruise', photo = false, wait = null, ignoring = 3, zone = null, driven = 0, aside = 0, around = null, stuck = 0, horn = 0, backing = false;
  const stopped = new Map();
  const { length, fits = () => true } = route;
  // Beside the road, seen from a place on it.
  const beside = (far, much) => { const a = route.at(far - 0.4), b = route.at(far + 0.4), p = route.at(far), yaw = Math.atan2(b.x - a.x, a.y - b.y); return { x: p.x + Math.cos(yaw) * much, y: p.y + Math.sin(yaw) * much }; };

  // How sharply the road bends a little further on.
  function bend() {
    const a = route.at(at), b = route.at(at + 1.6), c = route.at(at + 3.2);
    return Math.abs(Math.atan2(Math.sin(Math.atan2(c.x - b.x, b.y - c.y) - Math.atan2(b.x - a.x, a.y - b.y)), Math.cos(Math.atan2(c.x - b.x, b.y - c.y) - Math.atan2(b.x - a.x, a.y - b.y))));
  }

  // animals: { id, speciesId, x, y, fresh } of those in sight. fresh: not in the journal yet.
  function update(dt, animals = []) {
    const here = beside(at, aside), front = route.at(at + SAFARI.axles / 2), back = route.at(at - SAFARI.axles / 2), yaw = Math.atan2(front.x - back.x, back.y - front.y);
    ignoring = Math.max(0, ignoring - dt);
    let limit = Infinity, reason = null, watched = null, blocked = null, close = false;
    for (const animal of animals) {
      const dx = animal.x - here.x, dy = animal.y - here.y, far = Math.hypot(dx, dy), ahead = dx * Math.sin(yaw) - dy * Math.cos(yaw), off = dx * Math.cos(yaw) + dy * Math.sin(yaw);
      // Nobody is run over.
      if (ahead > 0 && ahead < 3 + (speed * speed) / (2 * SAFARI.brakes) && Math.abs(off) < SAFARI.side + 0.35) { blocked = { off: off + aside, ahead }; watched = animal; }
      if (ahead > -2.6 && ahead < 4.5 && Math.abs(off + aside) < SAFARI.side + 0.5) close = true;
      if (far > SAFARI.sees || ahead < -3 || ignoring) continue;
      if (!watched || far < Math.hypot(watched.x - here.x, watched.y - here.y)) watched = blocked && watched ? watched : animal;
      // Those that are known already only matter when they are close.
      if (!animal.fresh && far > SAFARI.close) continue;
      limit = Math.min(limit, SAFARI.gently);
      reason ??= 'animals';
      if (animal.fresh && far < SAFARI.stops && !wait && !(stopped.get(animal.speciesId) > driven - length * 0.9)) {
        stopped.set(animal.speciesId, driven);
        wait = { id: animal.id, speciesId: animal.speciesId, left: SAFARI.waits };
      }
    }
    if (wait) {
      wait.left -= dt;
      if (wait.left <= 0 || !animals.some((animal) => animal.id === wait.id)) wait = null;
      else { limit = 0; reason = 'waits'; }
    }
    // After a while the driver goes around, or sounds the horn where there is no room for that.
    horn = Math.max(0, horn - dt);
    stuck = blocked ? stuck + dt : 0;
    if (blocked && around === null && stuck > SAFARI.patience) {
      const ways = [-1, 1].map((side) => blocked.off + side * SAFARI.room).sort((a, b) => Math.abs(a) - Math.abs(b));
      around = ways.find((much) => [0.8, 1.6, 2.4, 3.2, 4, 4.8].every((far) => { const { x, y } = beside(at + far, much); return fits(x, y); })) ?? null;
      if (around === null) horn = 1;
      stuck = 0;
    }
    if (around !== null && !close) around = null;
    // Too close to turn, it goes back a little first.
    if (around === null || !blocked || blocked.ahead > 3) backing = false;
    else if (blocked.ahead < 1.9 && Math.abs(blocked.off - aside) < SAFARI.side + 0.2) backing = true;
    // Whoever comes too close to the bonnet gets more room.
    if (blocked && around === null && blocked.ahead < 2.1 && stuck > 1) { limit = -0.4; reason = 'blocked'; }
    else if (blocked && around === null) { limit = 0; reason = 'blocked'; }
    else if (around !== null) { limit = backing ? -0.55 : Math.min(limit, 0.7); reason = 'around'; }
    const goes = (around ?? 0) - aside, most = Math.abs(speed) * dt * 0.75, moves = Math.max(-most, Math.min(most, goes));
    aside += moves;
    zone = route.zones.find((one) => Math.abs(between(at, one.at, length)) < 4.5) ?? null;
    if (zone && limit > SAFARI.sights) { limit = SAFARI.sights; reason ??= 'sight'; }
    const wants = photo ? 0 : SAFARI.speeds[choice], goal = Math.min(wants, limit, 3.6 - Math.min(2.4, bend() * 2.6));
    speed = goal > speed ? Math.min(goal, speed + SAFARI.gathers * dt) : Math.max(goal, speed - SAFARI.brakes * dt);
    const far = speed * dt;
    at = (at + far + length) % length;
    driven += Math.abs(far);
    const place = beside(at, aside), f = route.at(at + SAFARI.axles / 2), b = route.at(at - SAFARI.axles / 2), after = route.at(at + SAFARI.axles / 2 + 0.7);
    const heading = Math.atan2(f.x - b.x, b.y - f.y), turn = Math.atan2(after.x - f.x, f.y - after.y) - heading;
    const next = route.zones.reduce((best, one) => { const ahead = (((one.at - at) % length) + length) % length; return ahead > 1 && !(ahead >= best?.far) ? { zone: one, far: ahead } : best; }, null);
    return { ...place, yaw: heading + (speed > 0.05 ? Math.atan2(moves, speed * dt) * 0.7 : 0), steer: Math.max(-0.6, Math.min(0.6, Math.atan2(Math.sin(turn), Math.cos(turn)))), speed, far, at, driven, zone, next, reason: photo ? 'photo' : wants === 0 ? 'paused' : goal < wants ? reason : null, watched: watched ?? (wait && animals.find((animal) => animal.id === wait.id)) ?? null, choice, photo, horn: horn > 0 };
  }

  return {
    update,
    // Asking for a speed also means driving on past whatever the jeep has stopped for.
    set(next) { choice = next; photo = false; if (next !== 'pause') { wait = null; ignoring = 6; } },
    stopForPhoto(on = !photo) { photo = on; if (!on) { wait = null; ignoring = 6; if (choice === 'pause') choice = 'cruise'; } },
    get choice() { return choice; },
    get photo() { return photo; },
  };
}
