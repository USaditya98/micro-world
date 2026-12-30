import { RAIN } from '../data/rain.js';
import { groundOf, inside, isWet } from '../world/grid.js';
import { isSnowing } from './weather.js';

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

// Where water runs from each square: the lowest one beside it, or -1 in a dip.
// Worked out again only when the land changes shape.
const courses = new WeakMap();
export function courseOf(world) {
  const { cells, size } = world;
  const known = courses.get(cells);
  // Comparing the heights is far cheaper than finding every course again.
  const shape = cells.reduce((sum, cell, i) => sum + cell.elevation * (i % 97 + 1), world.levels?.number ?? 0);
  if (known?.shape === shape) return known;
  const to = new Int32Array(cells.length).fill(-1);
  const steep = new Float32Array(cells.length);
  cells.forEach((cell, i) => {
    const x = i % size, y = Math.floor(i / size);
    let lowest = cell.elevation - 0.004;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!inside(world, x + dx, y + dy)) continue;
      const j = (y + dy) * size + x + dx;
      if (cells[j].elevation < lowest) { lowest = cells[j].elevation; to[i] = j; }
    }
    if (to[i] >= 0) steep[i] = cell.elevation - lowest;
  });
  const found = { shape, to, steep, moved: new Float32Array(cells.length), ran: new Float32Array(cells.length), sunk: new Float32Array(cells.length), at: -1 };
  courses.set(cells, found);
  return found;
}

// Where water ran in this hour, or null when all was dry.
export function rainedOn(world) {
  const course = courses.get(world.cells);
  return course?.at === world.clock.tick ? course : null;
}

// Rain lands on every square. It sinks in, runs downhill, gathers in the dips,
// and dries up again once the rain is over.
export function updateRunoff(world) {
  const { cells, weather } = world;
  const rain = isSnowing(weather) ? 0 : weather.rain;
  const poured = rain * RAIN.pour;
  // Nothing to do on most days.
  if (poured < 0.002 && !world.puddled) return;
  const course = courseOf(world), { to, steep, moved, ran, sunk: taken } = course;
  // Kept for the groundwater and the soil, which come next.
  course.at = world.clock.tick;
  ran.fill(0);
  taken.fill(0);
  const warmth = clamp(weather.temperature / 15, 0.2, 2) * (rain > 0.05 ? 0.2 : 1);
  const { land } = groundOf(world);
  moved.fill(0);
  let left = false;
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (!land[i] || isWet(world, cell)) { cell.puddle = 0; continue; }
    if (poured === 0 && cell.puddle === 0 && cell.soak === 0) continue;
    let lying = cell.puddle + poured;
    // Ground that is already full takes in less.
    const sunk = Math.min(lying, RAIN.sinks[cell.type] * (1.2 - 0.6 * cell.soak));
    lying -= sunk;
    taken[i] = sunk;
    if (cell.type !== 'rock') cell.soak = Math.min(1, cell.soak + sunk * RAIN.soaksUp);
    cell.soak = Math.max(0, cell.soak - RAIN.drains * warmth - cell.soak * RAIN.drains);
    lying = Math.max(0, lying - RAIN.evaporation * warmth);
    const runs = to[i] >= 0 ? lying * Math.min(0.9, RAIN.runs[0] + steep[i] * RAIN.runs[1]) : 0;
    if (runs) { moved[to[i]] += runs; ran[i] = runs; }
    cell.puddle = Math.min(1, lying - runs);
    left ||= cell.puddle > 0 || cell.soak > 0;
  }
  for (let i = 0; i < cells.length; i++) if (moved[i] && !isWet(world, cells[i])) { cells[i].puddle = Math.min(1, cells[i].puddle + moved[i]); left = true; }
  world.puddled = left;
}

export const hasPuddle = (cell) => cell.puddle >= RAIN.puddle;
