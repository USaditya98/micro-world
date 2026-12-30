import { SAVE_VERSION, SMALL_WORLD, WATER_LEVEL, WORLD_SIZE } from '../config.js';
import { createRng } from '../core/rng.js';
import { biomeOf } from '../data/biomes.js';
import { landOf } from '../data/land.js';
import { EXPANSIONS, FULL_SIZE, START_SIZE, STEP } from '../data/levels.js';
import { WATER } from '../data/water.js';
import { recordPopulation } from '../simulation/engine.js';
import { createLevels, settle } from '../simulation/levels.js';
import { stockFish } from '../simulation/fish.js';
import { populate } from '../simulation/organism.js';
import { createWater } from '../simulation/water.js';
import { createWeather } from '../simulation/weather.js';
import { settleInsects } from '../simulation/insects.js';
import { createForest, grassRoom, grownTree } from '../simulation/trees.js';
import { isShore, mainland } from './grid.js';
import { naturalGrass } from './ground.js';
import { carveRiver, fromSide, mountainSide, raiseMountains, riverCells } from './mountains.js';
import { carveStream } from './streams.js';
import { foundVillage } from './settle.js';

const MAX_ATTEMPTS = 60;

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

// Rounds off hills, hollows and shores: every corner moves towards those around it.
function soften(raw, size) {
  const n = size + 1, before = [...raw];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let sum = 0, weight = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (x + dx < 0 || y + dy < 0 || x + dx >= n || y + dy >= n) continue;
      const w = (2 - Math.abs(dx)) * (2 - Math.abs(dy));
      sum += before[(y + dy) * n + x + dx] * w;
      weight += w;
    }
    raw[y * n + x] = sum / weight;
  }
}

const quantile = (values, q) => [...values].sort((a, b) => a - b)[Math.floor(q * (values.length - 1))];

// Builds the ground. shape may adjust the raw heights before water is filled in.
// Large worlds also get mountains, a river and open grassland.
function createLand(rng, size, shape, large = false, LAND = landOf()) {
  // Hills keep the same width however large the map is.
  const detail = (perWorld) => Math.round((perWorld * size) / SMALL_WORLD);
  const broad = createNoise(rng, detail(4));
  const medium = createNoise(rng, detail(9));
  const fine = createNoise(rng, detail(20));
  const damp = createNoise(rng, detail(6));
  const rich = createNoise(rng, detail(8));
  // Trees stand in groves with open meadows between them. This has chances of its own, and so
  // leaves all others as they are.
  const groves = large ? createNoise(createRng((rng.state ^ 0x5bd1e995) >>> 0), detail(7)) : null;
  const grove = (u, v) => (groves ? 0.1 + 1.7 * smooth(clamp01((groves(u, v) - 0.36) / 0.3)) : 1);

  // Heights live on tile corners, giving smooth slopes. Shifting by a quantile
  // guarantees every seed has a similar share of water.
  const raw = [];
  for (let y = 0; y <= size; y++) {
    for (let x = 0; x <= size; x++) {
      const u = x / size, v = y / size;
      raw.push(broad(u, v) * 0.68 + medium(u, v) * 0.25 + fine(u, v) * 0.07);
    }
  }
  if (large) soften(raw, size);
  const shore = quantile(raw, LAND.lakes);
  shape?.(raw, shore);
  const stream = carveStream(raw, shore, size);
  const top = Math.max(...raw);
  const heights = raw.map((h) => {
    const t = (h - shore) / (top - shore);
    return t < 0 ? Math.max(0, WATER_LEVEL + t * 2.6) : WATER_LEVEL + t ** 1.25 * 2.9 * LAND.relief;
  });

  let river = [], side = 0;
  if (large) {
    side = mountainSide(stream, size);
    const noise = { broad: createNoise(rng, 5), ridge: createNoise(rng, 6), fine: createNoise(rng, 14) };
    raiseMountains(heights, size, side, noise, LAND);
    river = carveRiver(heights, size, side, noise, LAND);
  }
  // How open the ground is: the grassland lies across from the mountains.
  const plain = large ? createNoise(rng, 5) : null;
  const openness = (x, y) => (plain ? clamp01((fromSide(side, size, x, y) / size - 0.42) * 3.2 + (plain(x / size, y / size) - 0.5) * 2.6 + (LAND.grassland - 1)) : 0);

  const beside = riverCells(river, size);
  const cells = [], open_ = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const c = [0, 1, size + 1, size + 2].map((o) => heights[y * (size + 1) + x + o]);
      const elevation = (c[0] + c[1] + c[2] + c[3]) / 4;
      const u = (x + 0.5) / size, v = (y + 0.5) / size;
      const moisture = clamp01(damp(u, v) * 0.8 + 0.45 + LAND.moisture - (Math.min(elevation, 2.6) - WATER_LEVEL) * 0.16);
      const open = openness(x, y);
      const fertility = clamp01(0.3 + LAND.fertility + rich(u, v) * 0.8 + open * 0.15 - Math.max(0, elevation - LAND.treesThin) * 0.07);
      const running = beside.get(y * size + x) ?? null;
      let type = 'soil';
      if (elevation < WATER_LEVEL || (running !== null && elevation < running)) type = 'water';
      else if (Math.min(...c) < WATER_LEVEL + 0.08) type = 'sand';
      else if (large && Math.max(...c) - Math.min(...c) > LAND.cliff) type = 'rock';
      // Dunes: bare sand wherever the soil is poorest and water is far.
      else if (LAND.dunes && fertility < LAND.dunes + 0.2 && elevation > WATER_LEVEL + 0.22 && !beside.has(y * size + x)) type = 'sand';
      else if (elevation > 2.3 && rng.next() < (large ? 0.08 : 0.22)) type = 'rock';
      cells.push({ type, elevation, moisture, fertility, nutrients: fertility, litter: 0, fungi: 0, algae: 0, puddle: 0, soak: 0, grass: 0, grassMax: 0, tree: null });
      const cell = cells.at(-1);
      if (type === 'water' && elevation >= WATER_LEVEL - 0.05 && running !== null) cell.river = running;
      open_.push(open);
    }
  }

  cells.forEach((cell, i) => {
    const roll = rng.next();
    if (cell.type === 'water') cell.algae = 0.35 + roll * 0.5;
    if (cell.type !== 'soil') return;
    const high = clamp01((LAND.treeLine - cell.elevation) / (LAND.treeLine - LAND.treesThin));
    const density = moistureToForest(cell.moisture) * high * (1 - open_[i] * (1 - LAND.grasslandTrees)) * LAND.trees * grove((i % size + 0.5) / size, (Math.floor(i / size) + 0.5) / size);
    if (roll < density) {
      cell.tree = grownTree(rng, LAND.woods ? nativeFor(LAND.woods, cell, rng.next(), LAND.woodsFrom) : kindFor(cell, rng.next(), large));
    }
    cell.grassMax = naturalGrass(cell);
    cell.grass = grassRoom(cell) * (0.45 + rng.next() * 0.55);
  });
  return { heights, cells, stream, river, side };
}

function createWorld(seed, name, size, rng, { heights, cells, stream, river }, levels, biome = null) {
  const world = {
    version: SAVE_VERSION,
    name,
    seed,
    size,
    rngState: 0,
    speed: 1,
    levels,
    clock: { tick: 0, day: 1, hour: 8 },
    weather: createWeather(),
    water: createWater(),
    forest: createForest(),
    puddled: false,
    stream,
    river,
    heights,
    cells,
    organisms: [],
    nests: [],
    fish: [],
    events: [],
    history: [],
    nextId: 1,
  };
  if (biome) {
    world.biome = biome;
    const { temperature } = biomeOf(world).seasons[0];
    world.weather.temperature = temperature;
    world.water.temperature = Math.max(WATER.coldest, temperature - 2);
  }

  return world;
}

// biome is one of biomes.js, or null for the forest.
export function generateWorld(seed, name = 'My Forest', size = WORLD_SIZE, biome = null) {
  const rng = createRng(seed);
  const land = landOf({ biome });
  // Small worlds are only for show, and need less room for their mountains.
  if (biome && size <= SMALL_WORLD) land.reach = Math.min(land.reach, 13);
  let world;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    world = createWorld(seed, name, size, rng, createLand(rng, size, null, size > SMALL_WORLD || Boolean(biome), land), null, biome);
    if (size <= SMALL_WORLD || isRoomy(world)) break;
  }
  populate(world, rng, mainland(world));
  stockFish(world, rng);
  settleInsects(world);
  recordPopulation(world);
  world.rngState = rng.state;
  return world;
}

// Free Play starts with land, grass and water only. The player brings in everything else.
export function generateEmpty(seed) {
  const world = generateWorld(seed);
  Object.assign(world, { organisms: [], fish: [], nests: [], history: [] });
  for (const cell of world.cells) cell.tree = null;
  settleInsects(world, { bare: true });
  recordPopulation(world);
  return world;
}

// A forest with a few people in it, for Village mode.
export function generateVillage(seed) {
  const world = generateWorld(seed, 'My Village');
  foundVillage(world);
  return world;
}

// Most of the ground must be joined up, with a river running down to a lake.
function isRoomy(world) {
  const land = mainland(world);
  return world.river.length > 30 && land.length > world.cells.length * 0.58 && land.some(({ x, y }) => isShore(world, x, y));
}

// A world for levels. The whole map is made at once, so hills, lakes and the river run
// straight across every join, but only the middle is open at first.
export function generateLevels(seed, name = 'My Forest') {
  const size = FULL_SIZE;
  const rng = createRng(seed);
  let land;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    land = createLand(rng, size, digPonds, true);
    if (isPlayable(land.cells, size)) break;
  }
  const world = createWorld(seed, name, size, rng, land, createLevels());
  world.rngState = rng.state;
  const { x, y } = world.levels;
  settle(world, [[x, y, START_SIZE, START_SIZE]]);
  settleInsects(world);
  recordPopulation(world);
  return world;
}

// Animals need to drink, so no part of the map this wide goes without water.
const POND = 20;
function digPonds(raw, shore) {
  const corners = FULL_SIZE + 1;
  const margin = 5;
  for (let top = 0; top < FULL_SIZE; top += POND) for (let left = 0; left < FULL_SIZE; left += POND) {
    let wet = 0, lowest = null;
    for (let y = top; y <= top + POND; y++) {
      for (let x = left; x <= left + POND; x++) {
        const h = raw[y * corners + x];
        if (h < shore) wet += 1;
        const central = Math.min(x - left, left + POND - x, y - top, top + POND - y) >= margin;
        if (central && (!lowest || h < lowest.h)) lowest = { x, y, h };
      }
    }
    if (wet >= POND ** 2 * 0.06) continue;
    const depth = lowest.h - shore + 0.08;
    for (let y = top; y <= top + POND; y++) {
      for (let x = left; x <= left + POND; x++) {
        const d = Math.hypot(x - lowest.x, y - lowest.y) / margin;
        if (d < 1) raw[y * corners + x] -= depth * (1 - d * d) ** 2;
      }
    }
  }
}

// The land must start with room and water, and whichever way the player extends it,
// animals must be able to walk from the old land into the new.
export function isPlayable(cells, size) {
  const open = Uint8Array.from(cells, (cell) => (cell.type === 'soil' || cell.type === 'sand' ? 1 : 0));
  const seen = new Int32Array(cells.length);
  const queue = new Int32Array(cells.length);
  let mark = 0;
  // The largest joined-up area within a square of the map: how much of it there is,
  // and any one place in it.
  const largest = (left, top, wide) => {
    const from = ++mark;
    let best = { count: 0, at: -1, mark: 0 };
    for (let y = top; y < top + wide; y++) {
      for (let x = left; x < left + wide; x++) {
        const start = y * size + x;
        if (!open[start] || seen[start] >= from) continue;
        mark += 1;
        let count = 0;
        queue[count++] = start;
        seen[start] = mark;
        const visit = (n) => { if (open[n] && seen[n] < from) { seen[n] = mark; queue[count++] = n; } };
        for (let k = 0; k < count; k++) {
          const i = queue[k], cx = i % size, cy = (i - cx) / size;
          if (cx > left) visit(i - 1);
          if (cx < left + wide - 1) visit(i + 1);
          if (cy > top) visit(i - size);
          if (cy < top + wide - 1) visit(i + size);
        }
        if (count > best.count) best = { count, at: start, mark };
      }
    }
    return best;
  };
  const first = (size - START_SIZE) / 2;
  const start = largest(first, first, START_SIZE);
  if (start.count < START_SIZE ** 2 * 0.55) return false;
  const besideWater = (i) => [i - 1, i + 1, i - size, i + size].some((n) => cells[n]?.type === 'water');
  let shores = 0;
  for (let y = first + 1; y < first + START_SIZE - 1; y++) for (let x = first + 1; x < first + START_SIZE - 1; x++) if (seen[y * size + x] === start.mark && besideWater(y * size + x)) shores += 1;
  if (shores < 4) return false;
  const half = EXPANSIONS / 2;
  const found = new Map([['0,0,0', start]]);
  for (let grown = 1; grown <= EXPANSIONS; grown++) {
    const wide = START_SIZE + grown * STEP;
    // How many of the expansions went left, and how many went up.
    for (let left = Math.max(0, grown - half); left <= Math.min(half, grown); left++) {
      for (let up = Math.max(0, grown - half); up <= Math.min(half, grown); up++) {
        const now = largest(first - left * STEP, first - up * STEP, wide);
        for (const [l, u] of [[left, up], [left - 1, up], [left, up - 1], [left - 1, up - 1]]) {
          const before = found.get(`${l},${u},${grown - 1}`);
          if (before && (seen[before.at] !== now.mark || now.count < before.count + (wide ** 2 - (wide - STEP) ** 2) * 0.25)) return false;
        }
        found.set(`${left},${up},${grown}`, now);
      }
    }
  }
  return true;
}

// Willows and alders line the water, pines and larches hold the heights, and oaks
// and maples want the best soil.
function kindFor({ elevation, moisture, fertility }, roll, large) {
  if (large && elevation > 2.6) return roll < 0.5 ? 'larch' : roll < 0.92 ? 'pine' : 'birch';
  if (large && elevation < WATER_LEVEL + 0.45 && moisture > 0.62) return roll < 0.42 ? 'willow' : roll < 0.84 ? 'alder' : 'birch';
  if (large && fertility > 0.6 && elevation < 1.7) return roll < 0.4 ? 'maple' : roll < 0.78 ? 'oak' : 'birch';
  if (elevation < WATER_LEVEL + 0.35 && moisture > 0.7) return roll < 0.55 ? 'willow' : roll < 0.8 ? 'birch' : 'oak';
  if (elevation > 1.5) return roll < 0.72 ? 'pine' : 'birch';
  if (fertility > 0.6) return roll < 0.6 ? 'oak' : roll < 0.8 ? 'birch' : 'pine';
  return roll < 0.45 ? 'birch' : roll < 0.75 ? 'pine' : 'oak';
}

// Which native grows at a place: on the heights, beside water, on the best soil, on soil
// that comes close to it, or anywhere else.
function nativeFor(woods, { elevation, moisture, fertility }, roll, { high = 2.6, rich = 0.6, semi = 0.5 } = {}) {
  const shares = Object.entries(elevation > high ? woods.high : elevation < WATER_LEVEL + 0.5 && moisture > 0.55 ? woods.wet : fertility > rich ? woods.rich : woods.semi && fertility > semi ? woods.semi : woods.other);
  for (const [kind, share] of shares) if ((roll -= share) < 0) return kind;
  return shares[0][0];
}

const moistureToForest = (moisture) => 0.05 + moisture * 0.17;
