import { WATER_LEVEL } from '../config.js';
import { CLIMATE } from '../data/climate.js';
import { BOARD, PIECE, START_SIZE, STEP } from '../data/levels.js';
import { SPECIES } from '../data/species.js';
import { FOREST } from '../data/trees.js';

export const index = (world, x, y) => y * world.size + x;
export const inBounds = (world, x, y) => x >= 0 && y >= 0 && x < world.size && y < world.size;
export const pieceAt = (x, y) => Math.floor(y / PIECE) * BOARD + Math.floor(x / PIECE);
export const landSize = (levels) => START_SIZE + levels.grown.length * STEP;
const isOwned = (levels, x, y) => {
  if (levels.owned) return levels.owned.includes(pieceAt(x, y));
  const size = landSize(levels);
  return x >= levels.x && y >= levels.y && x < levels.x + size && y < levels.y + size;
};
// In levels the whole map exists from the start, but only what the player owns is land.
export const inside = (world, x, y) => inBounds(world, x, y) && (!world.levels || isOwned(world.levels, x, y));
export const cellAt = (world, x, y) => (inside(world, x, y) ? world.cells[index(world, x, y)] : null);
export const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

// Lake beds that have dried out count as land until the water returns.
// A river has a height of its own all the way down.
export const isWet = (world, cell) => cell?.type === 'water' && cell.elevation < (cell.river ?? WATER_LEVEL + (world.water?.shore ?? 0));
export const isRiver = (cell) => cell?.river !== undefined;

// Ice that bears an animal. Running water does not freeze over.
export const isIce = (world, x, y) => Boolean(world.water?.frozen) && isWet(world, cellAt(world, x, y)) && !isRiver(cellAt(world, x, y)) && streamNear(world, x, y) === null;

// Trees in saves from before version 8 have no size yet, and all block the way.
const blocksPath = (tree) => Boolean(tree) && (tree.growth ?? 1) >= FOREST.blocks;

// What stands on a square of a village: a house, a field with a fence around it, or a bridge.
export const BUILT = { solid: 1, fenced: 2, bridge: 3 };
// climbs: for animals that can cross rock.
export function isWalkable(world, x, y, climbs = false) {
  const cell = cellAt(world, x, y);
  if (cell?.built) return cell.built === BUILT.bridge;
  return !!cell && (!isWet(world, cell) || isIce(world, x, y)) && (climbs || cell.type !== 'rock') && !blocksPath(cell.tree);
}

const ORTHOGONAL = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const DIAGONAL = [[1, 1], [-1, 1], [-1, -1], [1, -1]];

// Whether an animal may be here at all. Flyers may also cross
// the gap between pieces of land.
export const canBeAt = (world, species, x, y) => (species.flies ? inBounds(world, x, y) : isWalkable(world, x, y, species.climbs));

// Where animals can walk and drink and where soil stays damp, worked out once
// because terrain rarely changes. Edits, new land and a moving shoreline must call
// terrainChanged.
const navigation = new WeakMap();
const climbing = new WeakMap();
const treading = new WeakMap();
const water = new WeakMap();
const ground = new WeakMap();
export function terrainChanged(world) {
  forestChanged(world);
  water.delete(world.cells);
  ground.delete(world.cells);
}

// Trees change far more often, and only get in the way of walkers.
export function forestChanged(world) {
  navigation.delete(world.cells);
  climbing.delete(world.cells);
  treading.delete(world.cells);
}

// Joined-up water. lakeOf gives the lake at each cell, or -1.
export function lakesOf(world) {
  let found = water.get(world.cells);
  if (found) return found;
  const lakeOf = new Int32Array(world.cells.length).fill(-1);
  const lakes = [];
  // Fish keep to the lakes. A river is too fast and shallow for them.
  const wetAt = (x, y) => { const cell = cellAt(world, x, y); return isWet(world, cell) && !isRiver(cell); };
  world.cells.forEach((_, start) => {
    if (lakeOf[start] !== -1 || !wetAt(start % world.size, Math.floor(start / world.size))) return;
    const lake = { id: lakes.length, cells: [start], flows: false };
    lakeOf[start] = lake.id;
    for (let k = 0; k < lake.cells.length; k++) {
      const x = lake.cells[k] % world.size, y = Math.floor(lake.cells[k] / world.size);
      lake.flows ||= streamNear(world, x, y) !== null;
      for (const [dx, dy] of ORTHOGONAL) {
        const i = index(world, x + dx, y + dy);
        if (!wetAt(x + dx, y + dy) || lakeOf[i] !== -1) continue;
        lakeOf[i] = lake.id;
        lake.cells.push(i);
      }
    }
    lakes.push(lake);
  });
  found = { lakes, lakeOf };
  water.set(world.cells, found);
  return found;
}

// Whether running water, which never freezes over, is this close.
export function isRunningNear(world, x, y, reach) {
  if (streamNear(world, x, y, reach) !== null) return true;
  const r = Math.floor(reach);
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (isRiver(cellAt(world, x + dx, y + dy))) return true;
  return false;
}

// The direction a stream runs past a cell, or null away from any stream. The
// course never changes, so each place is only worked out once.
const flows = new WeakMap();
export function streamNear(world, x, y, reach = 1.8) {
  const { stream } = world;
  if (!stream?.length) return null;
  if (!flows.has(stream)) flows.set(stream, new Map());
  const known = flows.get(stream);
  const key = `${x},${y},${reach}`;
  if (!known.has(key)) known.set(key, flowBeside(stream, x + 0.5, y + 0.5, reach));
  return known.get(key);
}

function flowBeside(course, x, y, reach) {
  let near = reach, at = -1;
  course.forEach(([cx, cy], k) => {
    const d = Math.hypot(cx - x, cy - y);
    if (d < near) { near = d; at = k; }
  });
  if (at < 0) return null;
  const a = course[Math.max(0, at - 1)], b = course[Math.min(course.length - 1, at + 1)];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return { x: (b[0] - a[0]) / length, y: (b[1] - a[1]) / length };
}

// What is land and what stays damp, whatever grows on it: 1 or 0 for every square.
export function groundOf(world) {
  let found = ground.get(world.cells);
  if (found) return found;
  const { cells, size } = world;
  const land = new Uint8Array(cells.length);
  for (let i = 0; i < cells.length; i++) land[i] = inside(world, i % size, Math.floor(i / size)) ? 1 : 0;
  found = { land, damp: dampFrom(world, land) };
  ground.set(cells, found);
  return found;
}

// people: villagers, who may go through the gates of fields and pens.
function navigationFor(world, climbs = false, people = false) {
  const known = people ? treading : climbs ? climbing : navigation;
  let nav = known.get(world.cells);
  if (nav) return nav;
  const { cells, size } = world;
  const { land } = groundOf(world);
  const frozen = Boolean(world.water?.frozen);
  const open = new Uint8Array(cells.length), wet = new Uint8Array(cells.length);
  for (let i = 0; i < cells.length; i++) {
    if (!land[i]) continue;
    const cell = cells[i];
    wet[i] = isWet(world, cell) ? 1 : 0;
    if (cell.built) {
      open[i] = cell.built === BUILT.bridge || (people && cell.built === BUILT.fenced) ? 1 : 0;
      continue;
    }
    if (wet[i] && !(frozen && isIce(world, i % size, Math.floor(i / size)))) continue;
    open[i] = (climbs || cell.type !== 'rock') && !blocksPath(cell.tree) ? 1 : 0;
  }
  // The ways on from each square are only worked out once something walks there.
  nav = { open, wet, next: new Array(cells.length).fill(null) };
  known.set(cells, nav);
  return nav;
}

function waysFrom({ size }, { open, next }, i) {
  if (next[i]) return next[i];
  const x = i % size, y = (i - x) / size;
  const at = (dx, dy) => (x + dx < 0 || y + dy < 0 || x + dx >= size || y + dy >= size ? 0 : open[i + dy * size + dx]);
  const ways = [];
  for (const [dx, dy] of ORTHOGONAL) if (at(dx, dy)) ways.push(i + dy * size + dx);
  // No squeezing diagonally between two blocked cells.
  for (const [dx, dy] of DIAGONAL) if (at(dx, dy) && at(dx, 0) && at(0, dy)) ways.push(i + dy * size + dx);
  next[i] = ways;
  return ways;
}

const DAMP = [];
for (let dy = -CLIMATE.dampRadius; dy <= CLIMATE.dampRadius; dy++) {
  for (let dx = -CLIMATE.dampRadius; dx <= CLIMATE.dampRadius; dx++) if (Math.hypot(dx, dy) <= CLIMATE.dampRadius) DAMP.push([dx, dy]);
}

// Everything within reach of water.
function dampFrom({ cells, size }, land) {
  const damp = new Uint8Array(cells.length);
  for (let i = 0; i < cells.length; i++) {
    if (cells[i].type !== 'water' || !land[i]) continue;
    const cx = i % size, cy = (i - cx) / size;
    for (const [dx, dy] of DAMP) {
      const x = cx + dx, y = cy + dy;
      if (x >= 0 && y >= 0 && x < size && y < size) damp[y * size + x] = 1;
    }
  }
  return damp;
}

export const isLand = (world, i) => groundOf(world).land[i] === 1;
export const isDamp = (world, i) => groundOf(world).damp[i] === 1;
// Water blocks walking, so animals drink from a land cell beside it.
export function isShore(world, x, y) {
  const { open, wet } = navigationFor(world);
  const { size } = world;
  if (!open[index(world, x, y)]) return false;
  const beside = ([dx, dy]) => inBounds(world, x + dx, y + dy) && wet[(y + dy) * size + x + dx] === 1;
  return ORTHOGONAL.some(beside) || DIAGONAL.some(beside);
}

// Where a villager may go.
export const isOpenTo = (world, x, y) => inBounds(world, x, y) && navigationFor(world, false, true).open[index(world, x, y)] === 1;

export function walkableNeighbours(world, x, y, climbs) {
  return waysFrom(world, navigationFor(world, climbs), index(world, x, y)).map((i) => ({ x: i % world.size, y: Math.floor(i / world.size) }));
}

// Used again for every search, because clearing them for a wide map takes longer than
// most searches do. A square counts as visited when it carries the number of this search.
let visited = new Int32Array(0), from = visited, steps = visited, queue = visited, ease = new Float32Array(0);
let search = 0;

// Breadth-first search to the nearest cell accepted by isGoal. Of routes that are equally long it
// takes the most trodden one, which is how trails form. Returns the steps
// to take (empty when already there), or null when nothing is reachable. start may
// be an animal, whose own way of walking then counts.
export function findPath(world, start, isGoal, maxDistance = Infinity, people = false) {
  const nav = navigationFor(world, SPECIES[start.speciesId]?.climbs, people);
  const { size } = world;
  const first = index(world, start.x, start.y);
  if (visited.length < world.cells.length) [visited, from, steps, queue] = [0, 0, 0, 0].map(() => new Int32Array(world.cells.length));
  if (ease.length < world.cells.length) ease = new Float32Array(world.cells.length);
  const worn = world.trails?.worn;
  search = search > 2e9 ? 1 : search + 1;
  if (search === 1) visited.fill(0);
  let count = 0;
  queue[count++] = first;
  visited[first] = search;
  steps[first] = 0;
  ease[first] = 0;
  for (let i = 0; i < count; i++) {
    const here = queue[i];
    if (isGoal(here % size, Math.floor(here / size))) {
      const path = [];
      for (let at = here; at !== first; at = from[at]) path.push({ x: at % size, y: Math.floor(at / size) });
      return path.reverse();
    }
    if (steps[here] >= maxDistance) continue;
    for (const key of waysFrom(world, nav, here)) {
      if (visited[key] === search) {
        // How trodden the way to here was. All squares one step back are known by now.
        if (worn && steps[key] === steps[here] + 1 && ease[here] > ease[from[key]]) { from[key] = here; ease[key] = ease[here] + worn[key]; }
        continue;
      }
      visited[key] = search;
      from[key] = here;
      steps[key] = steps[here] + 1;
      ease[key] = worn ? ease[here] + worn[key] : 0;
      queue[count++] = key;
    }
  }
  return null;
}

// The middle of the land and how far it reaches, in cells.
export function landBounds(world) {
  if (!world.levels) return { x: world.size / 2, y: world.size / 2, radius: Math.hypot(world.size, world.size) / 2 };
  const { levels } = world;
  if (!levels.owned) {
    const half = landSize(levels) / 2;
    return { x: levels.x + half, y: levels.y + half, radius: Math.hypot(half, half) };
  }
  const cols = levels.owned.map((p) => p % BOARD), rows = levels.owned.map((p) => Math.floor(p / BOARD));
  const left = Math.min(...cols), right = Math.max(...cols) + 1, top = Math.min(...rows), bottom = Math.max(...rows) + 1;
  return {
    x: ((left + right) / 2) * PIECE,
    y: ((top + bottom) / 2) * PIECE,
    radius: (Math.hypot(right - left, bottom - top) / 2) * PIECE,
  };
}

// The largest connected piece of land, where every animal can reach every other.
export function mainland(world) {
  const seen = new Set();
  let largest = [];
  for (let y = 0; y < world.size; y++) {
    for (let x = 0; x < world.size; x++) {
      if (seen.has(index(world, x, y)) || !isWalkable(world, x, y)) continue;
      const region = [{ x, y }];
      seen.add(index(world, x, y));
      for (let i = 0; i < region.length; i++) {
        for (const n of walkableNeighbours(world, region[i].x, region[i].y)) {
          const key = index(world, n.x, n.y);
          if (!seen.has(key)) { seen.add(key); region.push(n); }
        }
      }
      if (region.length > largest.length) largest = region;
    }
  }
  return largest;
}

export function nearestWalkable(world, { x, y }) {
  let best = null, bestDistance = Infinity;
  for (let j = 0; j < world.size; j++) {
    for (let i = 0; i < world.size; i++) {
      const d = Math.hypot(i - x, j - y);
      if (d < bestDistance && isWalkable(world, i, j)) { best = { x: i, y: j }; bestDistance = d; }
    }
  }
  return best;
}
