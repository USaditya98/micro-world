import { cellAt, isRiver, isWalkable, isWet } from '../world/grid.js';

// The canoes of the forest walk: where they lie, and how one moves. Distances are in squares.
// They are no part of the world, which stays as it is.
export const CANOE = {
  // Half its length and width, and the water it needs under its bottom.
  long: 1.5, wide: 0.33, draught: 0.12,
  // Lakes of at least so many squares have one, and so many canoes at most.
  lake: 40, most: 3, apart: 12,
  // How hard one stroke pushes, how the water holds it back, and how fast it turns.
  pushes: 1.9, backs: 0.8, drag: 0.85, turns: 1.05,
  // Strokes in a second.
  strokes: 0.62,
  // Someone this close to its side can climb in, and gets out onto ground this close to the seat.
  boards: 0.95, lands: 2.5,
  // Where the paddler sits, seen from the middle towards the bow.
  seat: -0.62,
};

// The lakes of a world: lists of squares that hang together.
export function lakesOf(world) {
  const lakes = [], known = new Set(), { size } = world;
  const open = (x, y) => { const cell = cellAt(world, x, y); return cell && isWet(world, cell) && !isRiver(cell); };
  for (let i = 0; i < world.cells.length; i++) {
    const x = i % size, y = Math.floor(i / size);
    if (known.has(i) || !open(x, y)) continue;
    const lake = [{ x, y }];
    known.add(i);
    for (const at of lake) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = at.x + dx, ny = at.y + dy, next = ny * size + nx;
      if (known.has(next) || !open(nx, ny)) continue;
      known.add(next);
      lake.push({ x: nx, y: ny });
    }
    lakes.push(lake);
  }
  return lakes;
}

// From the middle of a canoe to a place in it: along towards the bow, side to the right.
export const inCanoe = ({ x, y, yaw }, along, side = 0) => ({ x: x + Math.sin(yaw) * along + Math.cos(yaw) * side, y: y - Math.cos(yaw) * along + Math.sin(yaw) * side });
// How far a place is from its hull. 0 is inside.
export function farFromCanoe(canoe, { x, y }) {
  const dx = x - canoe.x, dy = y - canoe.y, sin = Math.sin(canoe.yaw), cos = Math.cos(canoe.yaw);
  const along = Math.abs(dx * sin - dy * cos), side = Math.abs(dx * cos + dy * sin);
  return Math.hypot(Math.max(0, along - CANOE.long * 0.92), Math.max(0, side - CANOE.wide));
}

// One canoe on the shore of each larger lake, its stern on the land and its bow in the water.
// depth(x, y) is the water over the ground there, frozen or not, and null beyond the land.
export function mooringsOf(world, { depth, trunks }) {
  const found = [];
  for (const lake of lakesOf(world)) {
    if (lake.length < CANOE.lake) continue;
    let best = null;
    const shore = new Set();
    for (const { x, y } of lake) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const lx = x + dx, ly = y + dy, key = ly * world.size + lx;
      if (shore.has(key) || !isWalkable(world, lx, ly) || isWet(world, cellAt(world, lx, ly))) continue;
      shore.add(key);
      for (let k = 0; k < 16; k++) {
        const yaw = (k / 16) * Math.PI * 2, way = [Math.sin(yaw), -Math.cos(yaw)], at = (t) => [lx + 0.5 + way[0] * t, ly + 0.5 + way[1] * t];
        // Where the water begins, on the way out.
        let edge = 0;
        while (edge < 1.6 && !(depth(...at(edge)) > 0.03)) edge += 0.1;
        if (edge >= 1.6 || edge < 0.1) continue;
        const middle = edge + 0.75, seen = [2.2, 3.2, 4.4, 5.8].map((t) => depth(...at(middle + t)) ?? 0);
        // Deep enough to float after the first stroke, on a beach that is not steep.
        if (!(depth(...at(middle + CANOE.long)) > 0.3) || !(seen[0] > 0.3) || !(seen[1] > 0.3)) continue;
        const [sx, sy] = at(middle - CANOE.long), rise = Math.max(0, -(depth(sx, sy) ?? -9));
        if (rise > 0.42) continue;
        const [mx, my] = at(middle);
        if (trunks.some((trunk) => farFromCanoe({ x: mx, y: my, yaw }, trunk) < trunk.r + 0.12)) continue;
        const score = seen.reduce((sum, deep) => sum + Math.min(1.2, deep), 0) - rise * 4;
        if (!(score <= best?.score)) best = { x: mx, y: my, yaw, score, size: lake.length };
      }
    }
    if (best) found.push(best);
  }
  found.sort((a, b) => b.size - a.size);
  const moored = [];
  for (const one of found) if (moored.length < CANOE.most && moored.every((other) => Math.hypot(other.x - one.x, other.y - one.y) >= CANOE.apart)) moored.push(one);
  return moored.map(({ x, y, yaw }) => ({ x, y, yaw }));
}

const HULL = [[CANOE.long * 0.92, 0], [CANOE.long * 0.5, CANOE.wide * 0.85], [CANOE.long * 0.5, -CANOE.wide * 0.85], [-CANOE.long * 0.5, CANOE.wide * 0.85], [-CANOE.long * 0.5, -CANOE.wide * 0.85], [-CANOE.long * 0.92, 0]];

// A canoe with someone in it. at: { x, y, yaw }, which it changes. update takes what they want:
// ahead from -1 to 1 and turn from -1, left, to 1.
export function createPaddling(at, { depth, trunks }) {
  // phase: of the stroke, from 0 to 1. side: of the paddle, 1 on the right.
  const now = { boat: at, speed: 0, turning: 0, phase: 0, side: 1, much: 0, far: 0, dips: false, bump: null };
  let strokes = 0;
  // The water under the shallowest part of the hull, or none where a trunk stands.
  const under = ({ x, y, yaw }) => {
    let least = 9;
    for (const [along, side] of HULL) { const p = inCanoe({ x, y, yaw }, along, side); least = Math.min(least, depth(p.x, p.y) ?? -9); }
    return trunks().some((trunk) => farFromCanoe({ x, y, yaw }, trunk) < trunk.r * 0.8) ? -9 : least;
  };
  // Whoever lies on the beach may always go where the water is deeper.
  const goes = (to) => { const deep = under(to); return deep >= CANOE.draught || deep > under(at) + 1e-6; };

  function update(dt, { ahead = 0, turn = 0 }) {
    const works = Math.min(1, Math.max(Math.abs(ahead), Math.abs(turn) * 0.8));
    now.much += ((works > 0.08 ? 1 : 0) - now.much) * (1 - Math.exp(-dt * 6));
    now.dips = false;
    now.bump = null;
    if (works > 0.08 || (now.phase > 0.02 && now.phase < 0.98)) {
      const before = now.phase;
      now.phase += dt * CANOE.strokes * (0.75 + 0.45 * works);
      if (before < 0.12 && now.phase >= 0.12) now.dips = true;
      if (now.phase >= 1) {
        now.phase = works > 0.08 ? now.phase - 1 : 0;
        strokes += 1;
        // Turning left is done by paddling on the right. Straight on, the sides take turns.
        now.side = Math.abs(turn) > 0.25 ? (turn < 0 ? 1 : -1) * (ahead < -0.1 ? -1 : 1) : strokes % 4 === 0 ? -now.side : now.side;
      }
    }
    // The blade only pushes while it is in the water.
    const pull = now.phase > 0.1 && now.phase < 0.58 ? Math.sin(((now.phase - 0.1) / 0.48) * Math.PI) * 1.9 : 0.25;
    now.speed += (ahead > 0 ? ahead * CANOE.pushes : ahead * CANOE.backs) * pull * 0.62 * dt;
    now.speed *= Math.exp(-dt * CANOE.drag * (ahead ? 0.72 : 0.5));
    const wants = turn * CANOE.turns * (0.55 + 0.45 * pull);
    now.turning += (wants - now.turning) * (1 - Math.exp(-dt * (Math.abs(turn) > 0.05 ? 2.2 : 1.4)));
    const yaw = at.yaw + now.turning * dt;
    // It turns about its seat more than about its middle, and slides a little in bends.
    if (goes({ ...at, yaw })) at.yaw = yaw; else { now.turning *= -0.15; now.bump = 'side'; }
    const step = now.speed * dt, next = { x: at.x + Math.sin(at.yaw) * step, y: at.y - Math.cos(at.yaw) * step, yaw: at.yaw };
    now.far = 0;
    if (goes(next)) { Object.assign(at, next); now.far = Math.abs(step); }
    else { if (Math.abs(now.speed) > 0.25) now.bump = 'shore'; now.speed *= -0.12; }
    return now;
  }
  return { now, update, get floats() { return under(at) >= CANOE.draught; } };
}

// Where someone can step out of a canoe: the closest dry ground, or shallow water. null in the
// middle of a lake. stands(x, y) gives how deep the water is there, or null where nobody can stand.
export function landingOf(canoe, stands) {
  const from = inCanoe(canoe, CANOE.seat);
  let best = null;
  for (let r = 0.6; r <= CANOE.lands; r += 0.2) for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, x = from.x + Math.sin(a) * r, y = from.y - Math.cos(a) * r, deep = stands(x, y);
    if (deep === null || farFromCanoe(canoe, { x, y }) < 0.3) continue;
    const worth = r + deep * 4;
    if (!(worth >= best?.worth)) best = { x, y, worth };
  }
  return best && { x: best.x, y: best.y };
}
