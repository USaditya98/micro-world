// Ways across the land for feet and wheels. Nothing here draws, or changes the world.

// The easiest way between two squares. cost(x, y) says how hard a square is to cross, from 1,
// or 0 where there is no way through. Rather along a slope than up it, and never up a steep one.
export function findWay(size, a, b, { cost, height, steepest = 0.95 }) {
  const n = size * size, goal = b.y * size + b.x, first = a.y * size + a.x;
  const total = new Float32Array(n).fill(Infinity), came = new Int32Array(n).fill(-1), buckets = [[first]];
  total[first] = 0;
  const open = (x, y) => (x >= 0 && y >= 0 && x < size && y < size ? cost(x, y) : 0);
  for (let level = 0; level < buckets.length; level++) for (const at of buckets[level] ?? []) {
    if (total[at] < level - 0.5) continue;
    if (at === goal) {
      const path = [];
      for (let k = at; k >= 0; k = came[k]) path.push({ x: (k % size) + 0.5, y: Math.floor(k / size) + 0.5 });
      return path.reverse();
    }
    const x = at % size, y = Math.floor(at / size), h = height(x + 0.5, y + 0.5);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const hard = (dx || dy) && open(x + dx, y + dy);
      // Corners are not cut.
      if (!hard || (dx && dy && !(open(x + dx, y) && open(x, y + dy)))) continue;
      const far = Math.hypot(dx, dy), rise = Math.abs(height(x + dx + 0.5, y + dy + 0.5) - h);
      if (rise / far > steepest) continue;
      const to = at + dy * size + dx, next = total[at] + far * 4 * hard + rise * 26;
      if (next >= total[to]) continue;
      total[to] = next;
      came[to] = at;
      (buckets[Math.round(next)] ??= []).push(to);
    }
  }
  return null;
}

// Feet and wheels cut corners. loop: whether the end is also the beginning.
export function rounded(path, times, loop = false) {
  let points = path;
  for (let round = 0; round < times; round++) {
    const n = points.length;
    points = points.map((p, i) => {
      if (!loop && (i === 0 || i === n - 1)) return p;
      const a = points[(i + n - 1) % n], b = points[(i + 1) % n];
      return { x: (a.x + p.x * 2 + b.x) / 4, y: (a.y + p.y * 2 + b.y) / 4 };
    });
  }
  return points;
}

// Joins places by ways, each to the closest one that is already joined.
export function joinPlaces(size, places, rules) {
  const paths = [], joined = places.slice(0, 1), left = places.slice(1);
  while (left.length) {
    let best = null;
    for (const to of left) for (const from of joined) {
      const far = Math.hypot(to.x - from.x, to.y - from.y);
      if (!(far >= best?.far)) best = { to, from, far };
    }
    left.splice(left.indexOf(best.to), 1);
    const path = findWay(size, best.from, best.to, rules);
    if (!path) continue;
    joined.push(best.to);
    if (path.length > 2) paths.push(path);
  }
  return paths;
}

// A smooth closed curve through some points (Catmull-Rom), as evenly spaced dots.
export function curveThrough(points, apart = 0.25) {
  const n = points.length, fine = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[(i + k + n) % n]), steps = Math.max(2, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / apart) * 2);
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      const at = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3);
      fine.push({ x: at('x'), y: at('y') });
    }
  }
  const total = fine.reduce((sum, p, i) => sum + Math.hypot(fine[(i + 1) % fine.length].x - p.x, fine[(i + 1) % fine.length].y - p.y), 0);
  const count = Math.max(4, Math.round(total / apart)), step = total / count, dots = [];
  let i = 0, gone = 0, long = Math.hypot(fine[1].x - fine[0].x, fine[1].y - fine[0].y);
  for (let k = 0; k < count; k++) {
    const want = k * step;
    while (gone + long < want && i < fine.length - 1) {
      gone += long;
      i += 1;
      const next = fine[(i + 1) % fine.length];
      long = Math.hypot(next.x - fine[i].x, next.y - fine[i].y);
    }
    const next = fine[(i + 1) % fine.length], t = long ? Math.min(1, (want - gone) / long) : 0;
    dots.push({ x: fine[i].x + (next.x - fine[i].x) * t, y: fine[i].y + (next.y - fine[i].y) * t });
  }
  // at: a place so many squares along the curve, which goes round and round.
  const length = total;
  return {
    dots, length,
    at(far) {
      const k = ((((far % length) + length) % length) / length) * count, i0 = Math.floor(k) % count, t = k - Math.floor(k), p = dots[i0], q = dots[(i0 + 1) % count];
      return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
    },
  };
}
