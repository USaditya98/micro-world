import { SAVE_VERSION, WATER_LEVEL, WORLD_SIZE } from '../config.js';
import { createRng } from '../core/rng.js';
import { index, isWalkable, walkableNeighbours } from './grid.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => t * t * (3 - 2 * t);

function createNoise(rng, cells) {
  const n = cells + 2;
  const lattice = Array.from({ length: n * n }, () => rng.next());
  return (u, v) => {
    const px = u * cells, py = v * cells;
    const x = Math.floor(px), y = Math.floor(py);
    const fx = smooth(px - x), fy = smooth(py - y);
    const at = (i, j) => lattice[j * n + i];
    return (at(x, y) * (1 - fx) + at(x + 1, y) * fx) * (1 - fy)
      + (at(x, y + 1) * (1 - fx) + at(x + 1, y + 1) * fx) * fy;
  };
}

const quantile = (values, q) => [...values].sort((a, b) => a - b)[Math.floor(q * (values.length - 1))];

export function generateWorld(seed, name = 'My Forest') {
  const size = WORLD_SIZE;
  const rng = createRng(seed);
  const broad = createNoise(rng, 4);
  const medium = createNoise(rng, 9);
  const fine = createNoise(rng, 20);
  const damp = createNoise(rng, 6);
  const rich = createNoise(rng, 8);

  // Heights live on tile corners, giving smooth slopes. Shifting by a quantile
  // guarantees every seed has a similar share of water.
  const raw = [];
  for (let y = 0; y <= size; y++) {
    for (let x = 0; x <= size; x++) {
      const u = x / size, v = y / size;
      raw.push(broad(u, v) * 0.68 + medium(u, v) * 0.25 + fine(u, v) * 0.07);
    }
  }
  const shore = quantile(raw, 0.15);
  const top = Math.max(...raw);
  const heights = raw.map((h) => {
    const t = (h - shore) / (top - shore);
    return t < 0 ? Math.max(0, WATER_LEVEL + t * 2.6) : WATER_LEVEL + t ** 1.25 * 2.9;
  });

  const cells = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const c = [0, 1, size + 1, size + 2].map((o) => heights[y * (size + 1) + x + o]);
      const elevation = (c[0] + c[1] + c[2] + c[3]) / 4;
      const u = (x + 0.5) / size, v = (y + 0.5) / size;
      const moisture = clamp01(damp(u, v) * 0.8 + 0.45 - (elevation - WATER_LEVEL) * 0.16);
      const fertility = clamp01(0.3 + rich(u, v) * 0.8);
      let type = 'soil';
      if (elevation < WATER_LEVEL) type = 'water';
      else if (Math.min(...c) < WATER_LEVEL + 0.08) type = 'sand';
      else if (elevation > 2.3 && rng.next() < 0.22) type = 'rock';
      cells.push({ type, elevation, moisture, fertility, grass: 0, grassMax: 0, tree: null });
    }
  }

  for (const cell of cells) {
    const roll = rng.next();
    if (cell.type !== 'soil') continue;
    const density = moistureToForest(cell.moisture);
    if (roll < density) {
      cell.tree = { kind: cell.elevation > 1.5 || rng.next() < 0.3 ? 'pine' : 'oak', scale: 0.75 + rng.next() * 0.55, turn: rng.next() * Math.PI * 2 };
    }
    // Poor soil stays bare; grass is a plant on soil, not a terrain type.
    cell.grassMax = cell.fertility > 0.5 ? clamp01(0.35 + cell.fertility * cell.moisture) : 0;
    if (cell.tree) cell.grassMax *= 0.4;
    cell.grass = cell.grassMax * (0.45 + rng.next() * 0.55);
  }

  const world = {
    version: SAVE_VERSION,
    name,
    seed,
    size,
    rngState: 0,
    speed: 1,
    clock: { tick: 0, day: 1, hour: 8 },
    heights,
    cells,
    organisms: [],
    events: [],
    nextId: 1,
  };

  const home = chooseSpawn(world);
  world.organisms.push({
    id: `organism_${world.nextId++}`,
    speciesId: 'rabbit',
    x: home.x,
    y: home.y,
    age: 0,
    health: 100,
    energy: 90,
    hunger: 30,
    state: 'idle',
    wait: 1,
    path: [],
    trail: [{ x: home.x, y: home.y }],
    alive: true,
  });
  world.rngState = rng.state;
  return world;
}

const moistureToForest = (moisture) => 0.05 + moisture * 0.17;

// The rabbit starts on the largest connected piece of land, near the middle.
function chooseSpawn(world) {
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
  const mid = world.size / 2;
  const distance = (p) => Math.hypot(p.x - mid, p.y - mid);
  return largest.reduce((best, p) => (distance(p) < distance(best) ? p : best));
}
