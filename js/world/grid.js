import { WATER_LEVEL } from '../config.js';
import { CLIMATE } from '../data/climate.js';
import { BOARD, PIECE } from '../data/levels.js';
import { FOREST } from '../data/trees.js';

export const index = (world, x, y) => y * world.size + x;
export const inBounds = (world, x, y) => x >= 0 && y >= 0 && x < world.size && y < world.size;
export const pieceAt = (x, y) => Math.floor(y / PIECE) * BOARD + Math.floor(x / PIECE);
// In levels the whole board exists from the start, but only owned pieces are land.
export const inside = (world, x, y) => inBounds(world, x, y) && (!world.levels || world.levels.owned.includes(pieceAt(x, y)));
export const cellAt = (world, x, y) => (inside(world, x, y) ? world.cells[index(world, x, y)] : null);
export const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

// Lake beds that have dried out count as land until the water returns.
export const isWet = (world, cell) => cell?.type === 'water' && cell.elevation < WATER_LEVEL + (world.water?.shore ?? 0);

// Ice that bears an animal. Running water does not freeze over.
export const isIce = (world, x, y) => Boolean(world.water?.frozen) && isWet(world, cellAt(world, x, y)) && streamNear(world, x, y) === null;

// Trees in saves from before version 8 have no size yet, and all block the way.
const blocksPath = (tree) => Boolean(tree) && (tree.growth ?? 1) >= FOREST.blocks;

export function isWalkable(world, x, y) {
  const cell = cellAt(world, x, y);
  return !!cell && (!isWet(world, cell) || isIce(world, x, y)) && cell.type !== 'rock' && !blocksPath(cell.tree);
}

const ORTHOGONAL = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const DIAGONAL = [[1, 1], [-1, 1], [-1, -1], [1, -1]];

// Whether an animal may be here at all. Flyers may also cross
// the gap between pieces of land.
export const canBeAt = (world, species, x, y) => (species.flies ? inBounds(world, x, y) : isWalkable(world, x, y));

// Where animals can walk and drink and where soil stays damp, worked out once
// because terrain rarely changes. Edits, new land and a moving shoreline must call
// terrainChanged.
const navigation = new WeakMap();
const water = new WeakMap();
export function terrainChanged(world) {
  navigation.delete(world.cells);
  water.delete(world.cells);
}

// Joined-up water. lakeOf gives the lake at each cell, or -1.
export function lakesOf(world) {
  let found = water.get(world.cells);
  if (found) return found;
  const lakeOf = new Int32Array(world.cells.length).fill(-1);
  const lakes = [];
  const wetAt = (x, y) => isWet(world, cellAt(world, x, y));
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

function navigationFor(world) {
  let nav = navigation.get(world.cells);
  if (nav) return nav;
  nav = world.cells.map((_, i) => {
    const x = i % world.size, y = Math.floor(i / world.size);
    const open = (dx, dy) => isWalkable(world, x + dx, y + dy);
    // No squeezing diagonally between two blocked cells.
    const steps = [
      ...ORTHOGONAL.filter(([dx, dy]) => open(dx, dy)),
      ...DIAGONAL.filter(([dx, dy]) => open(dx, dy) && open(dx, 0) && open(0, dy)),
    ];
    return {
      x,
      y,
      land: inside(world, x, y),
      next: steps.map(([dx, dy]) => index(world, x + dx, y + dy)),
      // Water blocks walking, so animals drink from a land cell beside it.
      shore: open(0, 0) && [...ORTHOGONAL, ...DIAGONAL].some(([dx, dy]) => isWet(world, cellAt(world, x + dx, y + dy))),
    };
  });
  for (const node of nav) node.damp = nearWater(world, node.x, node.y);
  navigation.set(world.cells, nav);
  return nav;
}

function nearWater(world, x, y) {
  const reach = CLIMATE.dampRadius;
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      if (Math.hypot(dx, dy) <= reach && cellAt(world, x + dx, y + dy)?.type === 'water') return true;
    }
  }
  return false;
}

export const isLand = (world, i) => navigationFor(world)[i].land;
export const isDamp = (world, i) => navigationFor(world)[i].damp;
export const isShore = (world, x, y) => navigationFor(world)[index(world, x, y)].shore;

export function walkableNeighbours(world, x, y) {
  const nav = navigationFor(world);
  return nav[index(world, x, y)].next.map((i) => ({ x: nav[i].x, y: nav[i].y }));
}

// Breadth-first search to the nearest cell accepted by isGoal. Returns the steps
// to take (empty when already there), or null when nothing is reachable.
export function findPath(world, start, isGoal, maxDistance = Infinity) {
  const nav = navigationFor(world);
  const first = index(world, start.x, start.y);
  const from = new Int32Array(nav.length).fill(-1);
  const steps = new Int32Array(nav.length);
  const queue = [first];
  from[first] = first;
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i];
    if (isGoal(nav[here].x, nav[here].y)) {
      const path = [];
      for (let at = here; at !== first; at = from[at]) path.push({ x: nav[at].x, y: nav[at].y });
      return path.reverse();
    }
    if (steps[here] >= maxDistance) continue;
    for (const key of nav[here].next) {
      if (from[key] !== -1) continue;
      from[key] = here;
      steps[key] = steps[here] + 1;
      queue.push(key);
    }
  }
  return null;
}

// The middle of the land and how far it reaches, in cells.
export function landBounds(world) {
  if (!world.levels) return { x: world.size / 2, y: world.size / 2, radius: Math.hypot(world.size, world.size) / 2 };
  const cols = world.levels.owned.map((p) => p % BOARD), rows = world.levels.owned.map((p) => Math.floor(p / BOARD));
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
