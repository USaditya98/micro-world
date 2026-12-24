import { SAVE_VERSION, SMALL_WORLD, WATER_LEVEL, WORLD_SIZE } from '../config.js';
import { createRng } from '../core/rng.js';
import { biomeOf } from '../data/biomes.js';
import { landOf } from '../data/land.js';
import { BOARD, PIECE, START_PIECE } from '../data/levels.js';
import { WATER } from '../data/water.js';
import { recordPopulation } from '../simulation/engine.js';
import { createLevels, settle } from '../simulation/levels.js';
import { stockFish } from '../simulation/fish.js';
import { populate } from '../simulation/organism.js';
import { createWater } from '../simulation/water.js';
import { createWeather } from '../simulation/weather.js';
import { createForest, grassRoom, grownTree } from '../simulation/trees.js';
import { isShore, mainland, pieceAt } from './grid.js';
import { naturalGrass } from './ground.js';
import { carveRiver, fromSide, mountainSide, raiseMountains, riverCells } from './mountains.js';
import { carveStream } from './streams.js';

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

  // Heights live on tile corners, giving smooth slopes. Shifting by a quantile
  // guarantees every seed has a similar share of water.
  const raw = [];
  for (let y = 0; y <= size; y++) {
    for (let x = 0; x <= size; x++) {
      const u = x / size, v = y / size;
      raw.push(broad(u, v) * 0.68 + medium(u, v) * 0.25 + fine(u, v) * 0.07);
    }
  }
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
    const density = moistureToForest(cell.moisture) * high * (1 - open_[i] * (1 - LAND.grasslandTrees)) * LAND.trees;
    if (roll < density) {
      cell.tree = grownTree(rng, LAND.woods ? nativeFor(LAND.woods, cell, rng.next()) : kindFor(cell, rng.next(), large));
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
  recordPopulation(world);
  world.rngState = rng.state;
  return world;
}

// Most of the ground must be joined up, with a river running down to a lake.
function isRoomy(world) {
  const land = mainland(world);
  return world.river.length > 30 && land.length > world.cells.length * 0.58 && land.some(({ x, y }) => isShore(world, x, y));
}

// A world for levels. All nine pieces are made together, so hills and lakes run
// straight across the joins, but only the middle one is open at first.
export function generateLevels(seed, name = 'My Forest') {
  const size = PIECE * BOARD;
  const rng = createRng(seed);
  let land;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    land = createLand(rng, size, digPonds, true);
    if (isPlayable(land.cells, size, land.side)) break;
  }
  const world = createWorld(seed, name, size, rng, land, createLevels());
  world.rngState = rng.state;
  settle(world, START_PIECE);
  recordPopulation(world);
  return world;
}

const PIECES = Array.from({ length: BOARD ** 2 }, (_, i) => i);

// Animals need to drink, so every piece gets water of its own.
function digPonds(raw, shore) {
  const corners = PIECE * BOARD + 1;
  const margin = 5;
  for (const piece of PIECES) {
    const left = (piece % BOARD) * PIECE, top = Math.floor(piece / BOARD) * PIECE;
    let wet = 0, lowest = null;
    for (let y = top; y <= top + PIECE; y++) {
      for (let x = left; x <= left + PIECE; x++) {
        const h = raw[y * corners + x];
        if (h < shore) wet += 1;
        const central = Math.min(x - left, left + PIECE - x, y - top, top + PIECE - y) >= margin;
        if (central && (!lowest || h < lowest.h)) lowest = { x, y, h };
      }
    }
    if (wet >= PIECE ** 2 * 0.06) continue;
    const depth = lowest.h - shore + 0.08;
    for (let y = top; y <= top + PIECE; y++) {
      for (let x = left; x <= left + PIECE; x++) {
        // Fades to nothing at the join, so neighbouring pieces still line up.
        const d = Math.hypot(x - lowest.x, y - lowest.y) / margin;
        if (d < 1) raw[y * corners + x] -= depth * (1 - d * d) ** 2;
      }
    }
  }
}

// Every piece needs plenty of joined-up land with a shore, and a way for animals
// to walk into each of its neighbours, whichever side the player picks.
function isPlayable(cells, size, side) {
  const open = (i) => (cells[i].type === 'soil' || cells[i].type === 'sand') && !cells[i].tree;
  const largest = (pieces) => {
    const seen = new Set();
    let best = [];
    cells.forEach((_, start) => {
      const allowed = (i) => open(i) && pieces.includes(pieceAt(i % size, Math.floor(i / size)));
      if (seen.has(start) || !allowed(start)) return;
      const region = [start];
      seen.add(start);
      for (let k = 0; k < region.length; k++) {
        const i = region[k], x = i % size;
        for (const n of [x > 0 ? i - 1 : -1, x < size - 1 ? i + 1 : -1, i - size, i + size]) {
          if (n < 0 || n >= cells.length || seen.has(n) || !allowed(n)) continue;
          seen.add(n);
          region.push(n);
        }
      }
      if (region.length > best.length) best = region;
    });
    return best;
  };
  const alone = PIECES.map((piece) => largest([piece]));
  // Cliffs take up much of the pieces in the mountains.
  const middle = (piece) => fromSide(side, size, (piece % BOARD + 0.5) * PIECE, (Math.floor(piece / BOARD) + 0.5) * PIECE);
  if (alone.some((region, piece) => region.length < PIECE ** 2 * (middle(piece) < PIECE ? 0.28 : 0.5))) return false;
  const hasShore = (region) => region.some((i) => [i - 1, i + 1, i - size, i + size].some((n) => cells[n]?.type === 'water'));
  if (!alone.every(hasShore)) return false;
  return PIECES.every((a) => [a % BOARD < BOARD - 1 ? a + 1 : -1, a + BOARD].every((b) => {
    if (b < 0 || b >= PIECES.length) return true;
    return largest([a, b]).length >= alone[a].length + alone[b].length;
  }));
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

// Which native grows at a place: on the heights, beside water, on the best soil, or
// anywhere else.
function nativeFor(woods, { elevation, moisture, fertility }, roll) {
  const shares = Object.entries(elevation > 2.6 ? woods.high : elevation < WATER_LEVEL + 0.5 && moisture > 0.55 ? woods.wet : fertility > 0.6 ? woods.rich : woods.other);
  for (const [kind, share] of shares) if ((roll -= share) < 0) return kind;
  return shares[0][0];
}

const moistureToForest = (moisture) => 0.05 + moisture * 0.17;
