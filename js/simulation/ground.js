import { WATER_LEVEL } from '../config.js';
import { EROSION, GROUND } from '../data/ground.js';
import { cellAt, groundOf, inside, isWet, terrainChanged } from '../world/grid.js';
import { courseOf, rainedOn } from './runoff.js';

const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));

// world.ground has three lists with a number for each square: deep, the water far down, from 0 to
// 1; earth, the soil left, where 1 is what nature put there; and worn, how far the land has sunk
// or risen for it. They are apart from the squares, which every other rule reads all the time.
// Worlds from before they existed start with what suits each square.
const startOf = (cell) => clamp(0.25 + cell.moisture * 0.4, 0.2, 0.7);
export const createGround = ({ cells }) => ({ deep: cells.map((cell) => Math.round(startOf(cell) * 1e4) / 1e4), earth: cells.map(() => 1), worn: cells.map(() => 0) });
export const isValidGround = ({ ground, cells }) => ground === undefined || ['deep', 'earth', 'worn'].every((part) => Array.isArray(ground?.[part]) && ground[part].length === cells.length && ground[part].every(Number.isFinite));
export const deepOf = (world, i) => (world.ground ? world.ground.deep[i] : startOf(world.cells[i]));
export const earthOf = (world, i) => (world.ground ? world.ground.earth[i] : 1);
// Share of its natural fertility that a square keeps. More soil than usual does not add any.
export const richness = (world, i) => { const earth = earthOf(world, i); return earth >= 1 ? 1 : EROSION.poorest + (1 - EROSION.poorest) * earth; };
export const flowOf = (world) => world.water.flow ?? 1;
export const mudOf = (world) => world.water.mud ?? 0;

// How firmly trees hold every square, with their own roots and those beside it.
function rootsOf({ cells, size }) {
  const roots = new Float32Array(cells.length);
  for (let i = 0; i < cells.length; i++) {
    const { tree } = cells[i];
    if (!tree || !tree.growth) continue;
    const grip = tree.growth * (tree.dead ? EROSION.dead * tree.wood : 1), x = i % size;
    roots[i] += grip * EROSION.tree;
    for (let dy = -size; dy <= size; dy += size) for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || x + dx < 0 || x + dx >= size) continue;
      const j = i + dy + dx;
      if (j >= 0 && j < cells.length) roots[j] += grip * EROSION.beside;
    }
  }
  return roots;
}
// How well plants cover and hold a square, from 0 to 1.
const heldBy = (cell, roots) => (cell.grassMax < EROSION.stony ? 1 : clamp((cell.grass / Math.max(0.3, cell.grassMax) * EROSION.grass + roots + Math.min(0.25, cell.litter * EROSION.leaves)) / EROSION.enough));
export function holdAt(world, x, y) {
  const cell = cellAt(world, x, y);
  let roots = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const tree = cellAt(world, x + dx, y + dy)?.tree;
    if (tree?.growth) roots += tree.growth * (tree.dead ? EROSION.dead * tree.wood : 1) * (dx || dy ? EROSION.beside : EROSION.tree);
  }
  return heldBy(cell, roots);
}

// Every hour, after the rain has run off.
// It can stop at every yield and go on later, as an hour of the world can (see engine.js).
export function* updateGround(world) {
  const { water, clock } = world;
  if (world.ground?.earth.length !== world.cells.length) world.ground = createGround(world);
  const course = rainedOn(world);
  const [quick, washed] = course ? wash(world, course) : [0, 0];
  yield;
  if (clock.tick % GROUND.every === 0) seep(world, courseOf(world));
  yield;
  const wanted = clamp((water.base ?? 1) * GROUND.base + (1 - GROUND.base) + quick * GROUND.swells, GROUND.lowest, GROUND.highest);
  const flow = flowOf(world);
  water.flow = flow + (wanted - flow) * (wanted > flow ? GROUND.rising : GROUND.falling);
  const stirred = Math.max(0, water.flow - 1.1) * EROSION.stirs * (1 - mudOf(world));
  water.mud = clamp(mudOf(world) * (1 - EROSION.clears) + washed * EROSION.mud + stirred);
  if (water.mud < 0.0005) water.mud = 0;
  if (clock.tick % 24 === 4) wearBanks(world);
  if (clock.tick % (24 * EROSION.reshapes) === 3) reshape(world);
}

// Rain that sinks in feeds the groundwater, and what runs off takes loose soil along. Returns how
// much water, and how much soil, reached the streams and lakes.
function wash(world, { to, steep, ran, sunk }) {
  const { cells, ground: { deep, earth } } = world;
  const roots = rootsOf(world);
  let quick = 0, washed = 0;
  for (let i = 0; i < cells.length; i++) {
    if (!sunk[i] && !ran[i]) continue;
    const cell = cells[i], held = heldBy(cell, roots[i]);
    if (sunk[i] && cell.type !== 'rock') {
      deep[i] += sunk[i] * (GROUND.takes + GROUND.opened * held) * (1 - deep[i]);
    }
    if (!ran[i]) continue;
    if (isWet(world, cells[to[i]])) quick += ran[i];
    if (cell.type !== 'soil' || ran[i] < EROSION.from || held >= 1) continue;
    const slope = clamp((steep[i] - EROSION.gentle) / (EROSION.steep - EROSION.gentle));
    const lost = Math.min(earth[i] - EROSION.least, ran[i] * slope * (1 - held) ** 2 * EROSION.rate * earth[i]);
    if (lost < 0.00001) continue;
    const food = cell.nutrients * (lost / earth[i]);
    earth[i] -= lost;
    cell.nutrients -= food;
    washed += carry(world, to, steep, i, lost, food);
  }
  return [quick / Math.sqrt(cells.length) * 10, washed];
}

// Takes soil, and the nutrients in it, downhill. Some settles on the way, and the rest ends up in
// the water, where it feeds the weed.
function carry(world, to, steep, from, soil, food) {
  const { cells, ground: { earth } } = world;
  const settle = (i, amount) => { earth[i] = Math.min(EROSION.most, earth[i] + amount); };
  for (let i = to[from], n = 0; i >= 0 && n < 30; i = to[i], n++) {
    const cell = cells[i];
    if (isWet(world, cell)) {
      settle(i, soil * 0.5);
      cell.algae = Math.min(1, cell.algae + food * 0.2);
      cell.litter += food * 0.8;
      return soil;
    }
    if (cell.type === 'rock') continue;
    const flat = 1 - clamp(steep[i] / EROSION.steep);
    const share = to[i] < 0 || n === 29 ? 1 : EROSION.settles[1] + (EROSION.settles[0] - EROSION.settles[1]) * flat;
    settle(i, soil * share);
    cell.nutrients = Math.min(1.3, cell.nutrients + food * share);
    soil *= 1 - share;
    food *= 1 - share;
  }
  return 0;
}

// Groundwater creeps downhill and comes out into the streams. New soil forms.
function seep(world, { to, steep }) {
  const { cells, weather, ground: { deep, earth } } = world;
  const { land } = groundOf(world);
  const gained = new Float32Array(cells.length);
  let roots = null;
  const dry = clamp(1 - weather.water / GROUND.dryBelow);
  let sum = 0, count = 0;
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (!land[i] || isWet(world, cell)) continue;
    const below = cells[to[i]], out = to[i] < 0 || isWet(world, below);
    const moves = deep[i] * (out ? GROUND.leaves : GROUND.creeps[0] + GROUND.creeps[1] * clamp(steep[i] * 3));
    if (!out) gained[to[i]] += moves;
    let left = deep[i] - moves - deep[i] * GROUND.lost;
    if (dry && cell.tree && !cell.tree.dead) left -= cell.tree.growth * GROUND.drinks * dry;
    deep[i] = Math.max(0, left);
    if (earth[i] === 1) continue;
    earth[i] += (1 - earth[i]) * EROSION.forms * (0.3 + heldBy(cell, (roots ??= rootsOf(world))[i]));
    if (Math.abs(1 - earth[i]) < 0.002) earth[i] = 1;
  }
  for (let i = 0; i < cells.length; i++) {
    // Shorter numbers keep saved worlds small.
    deep[i] = Math.round(Math.min(1, deep[i] + gained[i]) * 1e4) / 1e4;
    if (earth[i] !== 1) earth[i] = Math.round(earth[i] * 1e5) / 1e5;
    if (land[i] && !isWet(world, cells[i])) { sum += deep[i]; count += 1; }
  }
  world.water.base = count ? sum / count / GROUND.usual : 1;
}

// The river runs faster around the outside of a bend, and slower on the inside.
function wearBanks(world) {
  const force = Math.max(0, flowOf(world) - 0.8) * EROSION.bank;
  if (!force || !world.river?.length) return;
  for (let k = 2; k < world.river.length - 2; k++) {
    const [x, y, , ford] = world.river[k];
    if (ford) continue;
    const [ax, ay] = world.river[k - 2], [bx, by] = world.river[k + 2];
    const inX = x - ax, inY = y - ay, outX = bx - x, outY = by - y;
    const long = Math.hypot(inX, inY) * Math.hypot(outX, outY);
    const turn = long ? (inX * outY - inY * outX) / long : 0;
    if (Math.abs(turn) < EROSION.bend) continue;
    // Pointing away from the middle of the bend.
    const side = Math.sign(turn), wide = Math.hypot(bx - ax, by - ay) || 1;
    const nx = (side * (by - ay)) / wide, ny = (-side * (bx - ax)) / wide;
    for (const [way, change] of [[1, -1], [-1, 1]]) {
      const cx = Math.floor(x + nx * way * 2), cy = Math.floor(y + ny * way * 2), cell = cellAt(world, cx, cy);
      if (!cell || !inside(world, cx, cy) || isWet(world, cell) || cell.type === 'rock') continue;
      const held = change < 0 ? 1 - 0.8 * holdAt(world, cx, cy) : 1;
      const { earth } = world.ground, i = cy * world.size + cx;
      earth[i] = clamp(earth[i] + change * force * Math.min(1, Math.abs(turn) * 2) * held, EROSION.least, EROSION.most);
    }
  }
}

// Sinks the land where soil has gone and raises it where it lies now, by small steps. Water stays
// water and land stays land, so no path is ever closed.
export function reshape(world) {
  const { cells, size, heights, ground: { earth, worn } } = world, corners = size + 1;
  const change = (i) => (earth[i] - 1) * EROSION.depth - worn[i];
  if (!cells.some((_, i) => Math.abs(change(i)) > EROSION.step)) return false;
  const moves = new Float32Array(heights.length);
  cells.forEach((_, i) => {
    const by = change(i);
    if (Math.abs(by) < 0.004) return;
    const at = Math.floor(i / size) * corners + (i % size);
    for (const k of [at, at + 1, at + corners, at + corners + 1]) moves[k] += by / 4;
    worn[i] = Math.round((worn[i] + by) * 1e4) / 1e4;
  });
  let moved = false;
  for (let k = 0; k < moves.length; k++) {
    if (Math.abs(moves[k]) < 0.0005) continue;
    const x = k % corners, y = Math.floor(k / corners);
    const around = [[x, y], [x - 1, y], [x, y - 1], [x - 1, y - 1]].filter(([cx, cy]) => cx >= 0 && cy >= 0 && cx < size && cy < size).map(([cx, cy]) => cells[cy * size + cx]);
    if (!around.every((cell) => staysAsItIs(cell, moves[k] / 4))) continue;
    heights[k] = Math.max(0, heights[k] + moves[k]);
    for (const cell of around) cell.elevation += moves[k] / 4;
    moved = true;
  }
  if (!moved) return false;
  cells.forEach((cell, i) => {
    const at = Math.floor(i / size) * corners + (i % size);
    cell.elevation = (heights[at] + heights[at + 1] + heights[at + corners] + heights[at + corners + 1]) / 4;
  });
  world.shaped = (world.shaped ?? 0) + 1;
  terrainChanged(world);
  return true;
}
function staysAsItIs(cell, by) {
  const level = cell.river ?? WATER_LEVEL, high = cell.elevation - level;
  // Fords and shores are left alone.
  if (cell.type === 'water' || cell.river !== undefined) return high < -0.06 && high + by < -0.05;
  return high > 0.04 && high + by > 0.03;
}

// Where groundwater comes to the surface, with how strongly it runs, from 0 to 1.
const sources = new WeakMap();
export function springsOf(world) {
  const course = courseOf(world), { cells, size } = world;
  let places = sources.get(course);
  if (!places) {
    const { land, damp } = groundOf(world);
    const catchment = new Float32Array(cells.length).fill(1);
    const order = cells.map((_, i) => i).sort((a, b) => cells[b].elevation - cells[a].elevation);
    for (const i of order) if (course.to[i] >= 0) catchment[course.to[i]] += catchment[i];
    places = [];
    for (const i of order.filter((n) => land[n] && !damp[n] && cells[n].type === 'soil' && !isWet(world, cells[n]) && catchment[n] >= GROUND.catchment).sort((a, b) => catchment[b] - catchment[a] || a - b)) {
      const x = i % size, y = Math.floor(i / size);
      if (places.some((p) => Math.hypot(p.x - x, p.y - y) < GROUND.apart)) continue;
      const way = [i];
      while (way.length < GROUND.trickle && course.to[way.at(-1)] >= 0 && !isWet(world, cells[course.to[way.at(-1)]])) way.push(course.to[way.at(-1)]);
      if (way.length < GROUND.shortest) continue;
      places.push({ x, y, way });
      if (places.length === GROUND.springs) break;
    }
    sources.set(course, places);
  }
  return places.map((place) => ({ ...place, runs: clamp((deepOf(world, place.way[0]) - GROUND.runs[0]) / (GROUND.runs[1] - GROUND.runs[0])) }));
}

// The average over the player's land.
export function groundAverages(world) {
  const { land } = groundOf(world);
  let deep = 0, earth = 0, soil = 0, bare = 0, count = 0;
  world.cells.forEach((cell, i) => {
    if (!land[i] || isWet(world, cell)) return;
    deep += deepOf(world, i);
    count += 1;
    if (cell.type !== 'soil') return;
    earth += Math.min(1, earthOf(world, i));
    soil += 1;
    if (earthOf(world, i) < 0.75) bare += 1;
  });
  return { deep: count ? deep / count : 0, earth: soil ? earth / soil : 1, bare };
}
