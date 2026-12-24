import { WATER_LEVEL } from '../config.js';
import { LAND } from '../data/land.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Which side of the map the mountains stand on: the one furthest from where the
// stream leaves. 0 left, 1 right, 2 top, 3 bottom.
export function mountainSide(stream, size) {
  const [x, y] = stream.at(-1);
  const away = [x, size - x, y, size - y];
  return away.indexOf(Math.max(...away));
}

// Squares from the mountain side, for any point.
export const fromSide = (side, size, x, y) => [x, size - x, y, size - y][side];

// Lifts one side of the map into a range of ridges. Low ground keeps its height,
// so lakes there end up in deep valleys.
export function raiseMountains(heights, size, side, noise, land = LAND) {
  const corners = size + 1;
  for (let y = 0; y < corners; y++) {
    for (let x = 0; x < corners; x++) {
      const i = y * corners + x;
      const u = x / size, v = y / size;
      const wavy = fromSide(side, size, x, y) + (noise.broad(u, v) - 0.5) * 12;
      const near = ease(land.reach, land.reach * 0.2, wavy);
      if (!near) continue;
      const open = ease(0.05, 1, heights[i] - WATER_LEVEL);
      const ridge = 1 - Math.abs(noise.ridge(u, v) * 2 - 1);
      heights[i] += open * (near * land.foothills + near ** 1.6 * ridge ** 1.7 * land.peaks);
    }
  }
}

// The river's way down: the easiest route from a high spring to the nearest lake.
function route(heights, size, side, noise, land) {
  const corners = size + 1;
  const at = (x, y) => heights[y * corners + x];
  let spring = null;
  for (let y = 4; y <= size - 4; y++) {
    for (let x = 4; x <= size - 4; x++) {
      const from = fromSide(side, size, x, y);
      if (from < 3 || from > land.reach * 0.55) continue;
      // High, but near the middle of the range.
      const along = side < 2 ? y : x;
      const score = Math.min(at(x, y), 7) - Math.abs(along - size / 2) * 0.12;
      if (!spring || score > spring.score) spring = { x, y, score };
    }
  }
  const cost = new Float64Array(corners * corners).fill(Infinity);
  const from = new Int32Array(corners * corners).fill(-1);
  const start = spring.y * corners + spring.x;
  cost[start] = 0;
  // Buckets of rising cost, which is much faster than sorting.
  const buckets = [[start]];
  const done = new Uint8Array(corners * corners);
  for (let b = 0; b < buckets.length; b++) for (const i of buckets[b] ?? []) {
    if (done[i]) continue;
    done[i] = 1;
    const x = i % corners, y = Math.floor(i / corners);
    // It ends in a lake beyond the mountains.
    if (heights[i] < WATER_LEVEL - 0.08 && fromSide(side, size, x, y) > land.reach && Math.hypot(x - spring.x, y - spring.y) > 14) {
      const path = [];
      for (let k = i; k !== -1; k = from[k]) path.push({ x: k % corners, y: Math.floor(k / corners) });
      return path.reverse();
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 3 || ny < 3 || nx > size - 3 || ny > size - 3) continue;
      const n = ny * corners + nx;
      const climb = Math.max(0, heights[n] - heights[i]);
      const step = Math.hypot(dx, dy) * (0.35 + noise.fine(nx / size, ny / size) * 2.2) + climb * 7 + Math.max(0, heights[n] - WATER_LEVEL) * 0.1
        // Rather past a mountain lake than through it.
        + (heights[n] < WATER_LEVEL + 0.15 && fromSide(side, size, nx, ny) < land.reach ? 5 : 0);
      if (cost[i] + step >= cost[n]) continue;
      cost[n] = cost[i] + step;
      (buckets[Math.floor(cost[n] * 4)] ??= []).push(n);
      from[n] = i;
    }
  }
  return null;
}

// Cuts the river into the land and returns its course as points of
// [x, y, height of the water, whether it can be waded], in the direction it runs.
export function carveRiver(heights, size, side, noise, land = LAND) {
  const { halfWidth, depth, fall, slope, bank, fordEvery, fordLength } = LAND.river;
  const path = route(heights, size, side, noise, land);
  if (!path) return [];
  const corners = size + 1;
  // Rounds the corners of the route, then takes a point every half square.
  let line = path.map(({ x, y }) => [x, y]);
  for (let pass = 0; pass < 4; pass++) line = line.map((p, k) => (k === 0 || k === line.length - 1 ? p : [0, 1].map((a) => (line[k - 1][a] + p[a] * 2 + line[k + 1][a]) / 4)));
  const course = [];
  for (let k = 1; k < line.length; k++) {
    const [ax, ay] = line[k - 1], [bx, by] = line[k];
    const parts = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) * 2));
    for (let s = 0; s < parts; s++) course.push([ax + ((bx - ax) * s) / parts, ay + ((by - ay) * s) / parts]);
  }
  const ground = course.map(([x, y]) => heights[Math.round(y) * corners + Math.round(x)] - 0.1);
  // Lowest ground met so far, so that the water never has to climb.
  for (let k = 1; k < ground.length; k++) ground[k] = Math.min(ground[k], ground[k - 1]);
  // Worked out upstream: nearly level, then a leap up at each waterfall.
  let level = WATER_LEVEL, sinceFall = 0;
  for (let k = course.length - 1; k >= 0; k--) {
    sinceFall += 1;
    if (ground[k] - level > fall && sinceFall > 7) { level = ground[k]; sinceFall = 0; }
    else level = Math.min(level + slope, Math.max(level, ground[k]));
    course[k].push(level);
  }
  // Shallow places to wade, away from the falls and the lake.
  let since = 0;
  course.forEach((point, k) => {
    const level2 = course.slice(Math.max(0, k - 5), k + 6);
    const steady = level2[0][2] - level2.at(-1)[2] < 0.3 && k > 6 && point[2] > WATER_LEVEL + 0.06;
    since += 0.5;
    const ford = steady && since > fordEvery;
    if (since > fordEvery + fordLength) since = 0;
    point.push(ford ? 1 : 0);
  });

  const reach = 6;
  // The nearest point of the course to each corner close to it.
  const closest = new Map();
  course.forEach(([cx, cy], k) => {
    for (let y = Math.max(0, Math.ceil(cy - reach)); y <= Math.min(size, cy + reach); y++) {
      for (let x = Math.max(0, Math.ceil(cx - reach)); x <= Math.min(size, cx + reach); x++) {
        const d = Math.hypot(cx - x, cy - y), i = y * corners + x;
        if (d < reach && d < (closest.get(i)?.near ?? Infinity)) closest.set(i, { near: d, at: k });
      }
    }
  });
  for (const [i, { near, at }] of closest) {
    {
      const [, , surface, ford] = course[at];
      if (near <= halfWidth) {
        const bed = surface - (ford ? 0.02 : depth * (1.25 - near / halfWidth / 2));
        heights[i] = surface <= WATER_LEVEL + 0.02 ? Math.min(heights[i], bed) : bed;
      } else {
        // The sides of the valley, and a low bank wherever the ground falls away.
        heights[i] = Math.min(heights[i], surface + 0.08 + (near - halfWidth) * bank * (ford ? 0.6 : 1));
        if (near < halfWidth + 1.1 && surface > WATER_LEVEL + 0.02) heights[i] = Math.max(heights[i], surface + 0.05);
      }
    }
  }
  const round = (v) => Math.round(v * 100) / 100;
  return course.map((point) => point.map(round));
}

// The height of the river's water over each square where it runs, by cell.
export function riverCells(course, size) {
  const found = new Map();
  const reach = LAND.river.halfWidth - 0.1;
  for (const [cx, cy, surface, ford] of course) {
    for (let y = Math.max(0, Math.floor(cy - 2)); y <= Math.min(size - 1, cy + 2); y++) {
      for (let x = Math.max(0, Math.floor(cx - 2)); x <= Math.min(size - 1, cx + 2); x++) {
        const d = Math.hypot(cx - x - 0.5, cy - y - 0.5), i = y * size + x;
        if (d < reach && d < (found.get(i)?.d ?? Infinity)) found.set(i, { d, surface: !ford && surface > WATER_LEVEL ? surface : null });
      }
    }
  }
  return new Map([...found].filter(([, { surface }]) => surface !== null).map(([i, { surface }]) => [i, surface]));
}
