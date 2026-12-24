import { CLIMATE } from '../data/climate.js';
import { BOARD, PIECE } from '../data/levels.js';

export const index = (world, x, y) => y * world.size + x;
export const inBounds = (world, x, y) => x >= 0 && y >= 0 && x < world.size && y < world.size;
export const pieceAt = (x, y) => Math.floor(y / PIECE) * BOARD + Math.floor(x / PIECE);
// In levels the whole board exists from the start, but only owned pieces are land.
export const inside = (world, x, y) => inBounds(world, x, y) && (!world.levels || world.levels.owned.includes(pieceAt(x, y)));
export const cellAt = (world, x, y) => (inside(world, x, y) ? world.cells[index(world, x, y)] : null);
export const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

export function isWalkable(world, x, y) {
  const cell = cellAt(world, x, y);
  return !!cell && cell.type !== 'water' && cell.type !== 'rock' && !cell.tree;
}

const ORTHOGONAL = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const DIAGONAL = [[1, 1], [-1, 1], [-1, -1], [1, -1]];

// Whether an animal may be here at all. Flyers may also cross
// the gap between pieces of land.
export const canBeAt = (world, species, x, y) => (species.flies ? inBounds(world, x, y) : isWalkable(world, x, y));

// Where animals can walk and drink and where soil stays damp, worked out once
// because terrain rarely changes. Edits and new land must call terrainChanged.
const navigation = new WeakMap();
export const terrainChanged = (world) => navigation.delete(world.cells);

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
      shore: open(0, 0) && [...ORTHOGONAL, ...DIAGONAL].some(([dx, dy]) => cellAt(world, x + dx, y + dy)?.type === 'water'),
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
