import { createRng } from '../core/rng.js';

const HALF_WIDTH = 1.35;
const FORD_EVERY = 9;
const FORD_LENGTH = 3;

// Cuts a winding stream from a low spot near the middle to the edge of the map.
// Raw heights are changed before water is filled in. Shallow fords every few
// steps let animals cross, so a stream never splits the land in two.
// Returns the course as points, in the direction the water runs.
export function carveStream(raw, shore, size) {
  // Its own random numbers, so the rest of the land stays as it was.
  const rng = createRng(Math.floor(Math.abs(raw[0] * 1e9)) + size);
  const corners = size + 1;
  const range = Math.max(...raw) - shore;
  let start = null;
  for (let y = Math.floor(size * 0.3); y <= size * 0.7; y++) {
    for (let x = Math.floor(size * 0.3); x <= size * 0.7; x++) {
      if (!start || raw[y * corners + x] < raw[start.y * corners + start.x]) start = { x, y };
    }
  }
  const along = size * (0.2 + rng.next() * 0.6);
  const end = [{ x: 0, y: along }, { x: size, y: along }, { x: along, y: 0 }, { x: along, y: size }][rng.int(0, 3)];
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const side = { x: -(end.y - start.y) / length, y: (end.x - start.x) / length };
  const bend = (2 + rng.next() * 1.5) * (rng.next() < 0.5 ? -1 : 1);
  const turns = Math.max(1, length / 14);
  const course = [];
  for (let s = 0; s <= length; s += 0.5) {
    const t = s / length;
    const sway = Math.sin(t * Math.PI * turns) * bend * Math.min(1, s / 4);
    course.push([start.x + (end.x - start.x) * t + side.x * sway, start.y + (end.y - start.y) * t + side.y * sway]);
  }

  // No fords where the course runs through a lake.
  const inLake = course.map(([x, y]) => raw[Math.min(size, Math.round(y)) * corners + Math.min(size, Math.round(x))] < shore);

  const box = [0, 1].map((a) => [Math.min(...course.map((p) => p[a])) - 9, Math.max(...course.map((p) => p[a])) + 9]);
  for (let y = 0; y < corners; y++) {
    for (let x = 0; x < corners; x++) {
      if (x < box[0][0] || x > box[0][1] || y < box[1][0] || y > box[1][1]) continue;
      let near = Infinity, at = 0;
      course.forEach(([cx, cy], k) => { const d = Math.hypot(cx - x, cy - y); if (d < near) { near = d; at = k; } });
      if (near > 9) continue;
      const i = y * corners + x;
      const step = (at / 2) % FORD_EVERY;
      const ford = !inLake[at] && step < FORD_LENGTH;
      const bed = near < HALF_WIDTH ? (ford ? 0.018 : -0.1 * (1 - (near / HALF_WIDTH) ** 2 * 0.4)) : 0.018 + (near - HALF_WIDTH) * 0.075;
      const height = shore + bed * range;
      // Fords also fill in, so that they are never too deep to cross.
      if (ford && near < HALF_WIDTH + 0.5) raw[i] = Math.max(height, Math.min(raw[i], height));
      else raw[i] = Math.min(raw[i], height);
    }
  }
  return course.filter((_, k) => k % 2 === 0).map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
}
