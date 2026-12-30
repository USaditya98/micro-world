import { kindOf } from '../data/species.js';
import { WIND } from '../data/trees.js';
import { WALKER } from '../data/walker.js';
import { isTrail } from '../simulation/trails.js';
import { isSnowing, isWet as isRainy, windOf, windSpeed } from '../simulation/weather.js';
import { cellAt, isIce, isRiver, isWet } from '../world/grid.js';

// What someone standing in the forest can tell about the place: the ground, the wind, the
// sounds and where they are. Nothing here changes the world.

// A square is about four metres wide, and a step of height as much.
export const METRES = 4;
// How high above the sea the lakes of each place lie, in metres.
const LAKES = { home: 136, ghats: 890, savanna: 1130, amazon: 82, himalaya: 2850, temperate: 310, australia: 420, tundra: 64, desert: 480 };
export const elevationOf = (world, h, water) => Math.round((LAKES[world.biome ?? 'home'] ?? 150) + (h - water) * METRES);

// Ground words: what it is, and how it is to walk on.
export function footingOf(world, x, y, deep = 0) {
  const cell = cellAt(world, Math.floor(x), Math.floor(y)), { weather } = world;
  if (!cell) return ['Open country', 'Good footing'];
  if (isIce(world, Math.floor(x), Math.floor(y))) return ['Ice', 'Slippery'];
  if (deep > WALKER.floats) return [isRiver(cell) ? 'Deep river' : 'Deep water', 'Only by swimming'];
  if (deep > 0.4) return [isRiver(cell) ? 'River' : 'Chest-deep water', 'Very slow going'];
  if (deep > 0.08) return [isRiver(cell) ? 'Stream' : 'Shallow water', 'Slow going'];
  if (weather.snow > 0.25) return [weather.snow > 0.7 ? 'Deep snow' : 'Snow', 'Leaves tracks'];
  const damp = Math.max(weather.wet ?? 0, cell.soak ?? 0);
  if (cell.type === 'rock') return damp > 0.35 ? ['Wet rock', 'Slippery'] : ['Rock', 'Firm footing'];
  if (cell.type === 'sand') return damp > 0.35 ? ['Wet sand', 'Leaves tracks'] : ['Sand', 'Soft footing'];
  if (cell.type === 'water') return ['Muddy bank', 'Soft footing'];
  if ((cell.puddle ?? 0) > 0.25 || (damp > 0.6 && !(cell.grass > 0.25))) return ['Mud', 'Slippery'];
  if (damp > 0.6 && !(cell.ash > 0.2)) return ['Wet grass', 'Slippery'];
  if (cell.ash > 0.2) return ['Burnt ground', 'Ash underfoot'];
  if (isTrail(world, Math.floor(y) * world.size + Math.floor(x))) return ['Animal trail', 'Firm footing'];
  if (cell.grass > 0.65) return ['Tall grass', 'Good footing'];
  if (cell.grass > 0.25) return ['Short grass', 'Good footing'];
  if (cell.litter > 0.12) return ['Leaf litter', 'Rustles'];
  return cell.water > 0.45 || damp > 0.15 ? ['Moist soil', 'Good footing'] : ['Dry soil', 'Good footing'];
}

// What a step sounds like there. The words are those of footingOf.
export function soundOfStep(world, x, y) {
  const cell = cellAt(world, Math.floor(x), Math.floor(y)), [ground] = footingOf(world, x, y);
  if (!cell) return 'grass';
  if (ground.includes('now')) return 'snow';
  if (ground === 'Ice' || ground.includes('ock')) return 'stone';
  if ((cell.puddle ?? 0) > 0.25) return 'puddle';
  if (ground.includes('Mud')) return 'mud';
  if (ground.includes('and')) return 'sand';
  // Wet leaves are soft.
  return cell.litter > 0.12 && world.weather.wet < 0.35 ? 'leaves' : 'grass';
}

const WOODS = { pine: 'Pine Woods', oak: 'Oak Grove', birch: 'Birch Grove', maple: 'Maple Grove', willow: 'Willow Bank', larch: 'Larch Woods', alder: 'Alder Grove' };
// A name for where they are, from what lies around.
export function placeName(world, px, py) {
  const cx = Math.floor(px), cy = Math.floor(py), trees = {};
  let open = 0, lake = Infinity, stream = Infinity, sand = 0, rock = 0, count = 0, grown = 0;
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
    const far = Math.hypot(dx, dy), cell = far <= 6 && cellAt(world, cx + dx, cy + dy);
    if (!cell) continue;
    if (isRiver(cell)) stream = Math.min(stream, far);
    else if (isWet(world, cell)) { lake = Math.min(lake, far); open += far < 1.5; }
    if (far > 4) continue;
    count += 1;
    sand += cell.type === 'sand';
    rock += cell.type === 'rock';
    if (cell.tree && !cell.tree.dead && cell.tree.growth > 0.3) { grown += 1; trees[cell.tree.kind] = (trees[cell.tree.kind] ?? 0) + 1; }
  }
  const woody = grown / Math.max(1, count);
  if (open >= 7) return 'Open Lake';
  if (stream <= 3.5) return woody > 0.12 ? 'Riverside Trail' : 'River Meadow';
  if (lake <= 5) return sand / count > 0.3 ? 'Lake Shore' : 'Lakeside Trail';
  if (rock / Math.max(1, count) > 0.3) return 'Rocky Ridge';
  if (sand / Math.max(1, count) > 0.4) return 'Sand Flats';
  if (woody < 0.06) return { desert: 'Desert Plain', tundra: 'Tundra Plain', savanna: 'Open Savanna' }[world.biome] ?? 'Open Meadow';
  const [[kind, many]] = Object.entries(trees).sort((a, b) => b[1] - a[1]);
  if (WOODS[kind] && many / grown > 0.5) return WOODS[kind];
  return woody > 0.2 ? 'Deep Forest Trail' : 'Forest Trail';
}

const NOSELESS = ['Birds', 'Reptiles', 'Amphibians'];
// How much of someone's scent the wind carries to a place: from -1, straight away from it, to 1.
export function scentAt(world, from, to) {
  const dx = to.x - from.x, dy = to.y - from.y, far = Math.hypot(dx, dy);
  return far && windOf(world.weather) >= 0.12 ? (dx * WIND.x + dy * WIND.y) / far : 0;
}
export const smells = (speciesId) => !NOSELESS.includes(kindOf(speciesId));

// Whether animals nearby could smell someone standing here.
export function windAt(world, me) {
  const { speed, name } = windSpeed(world);
  let near = null, best = 16;
  for (const o of world.organisms) {
    if (!o.alive || !smells(o.speciesId)) continue;
    const far = Math.hypot(o.x + 0.5 - me.x, o.y + 0.5 - me.y);
    if (far < best) { best = far; near = o; }
  }
  if (!near || windOf(world.weather) < 0.12) return { speed, says: name };
  const carried = scentAt(world, me, { x: near.x + 0.5, y: near.y + 0.5 });
  return { speed, says: carried > 0.35 ? 'Upwind: they can smell you' : carried < -0.35 ? 'Downwind of wildlife' : 'Crosswind', risky: carried > 0.35 };
}

// How loud it is, in decibels, and what can be heard most. Sounds add up as in nature, where
// twice the noise is three decibels more. water: distance of the nearest open water.
export function ambientAt(world, { water = 9, pace = 0, moving = false, call = null, engine = null, afloat = null }) {
  const { weather, clock } = world, night = clock.hour < 5 || clock.hour >= 20, raining = isRainy(weather.type), snowing = isSnowing(weather);
  const parts = [
    [18, night ? 'A quiet night' : 'A quiet forest'],
    [10 + windOf(weather) * 45, 'Wind in the trees'],
    [raining && !snowing ? 32 + weather.rain * 30 : 0, 'Rain on the leaves'],
    [water < 7 ? 38 - water * 3 : 0, 'Water nearby'],
    [!night && !raining && weather.temperature > 6 ? 27 : 0, 'Birdsong detected'],
    [night && !raining && weather.temperature > 12 ? 26 : 0, 'Crickets chirping'],
    [weather.type === 'storm' ? 68 : 0, 'Thunder close by'],
    [call ? 40 : 0, call],
    [engine === null ? (moving ? [0, 26, 42, 16][pace] : 0) : 0, afloat ?? (pace === 2 ? 'Your running steps' : 'Your own steps')],
    [engine > 0.1 ? 46 + Math.min(4, engine) * 4 : 0, 'Diesel engine'],
  ];
  const [, says] = parts.reduce((most, part) => (part[0] > most[0] ? part : most));
  return { loud: Math.round(10 * Math.log10(parts.reduce((sum, [level]) => sum + (level ? 10 ** (level / 10) : 0), 0))), says };
}

// What an unknown caller sounds like.
export const soundOf = (speciesId) => ({ Birds: 'Bird call', Amphibians: 'Croaking', Reptiles: 'Rustling' })[kindOf(speciesId)] ?? 'Animal call';
export const paceName = (pace, moving) => (pace === 2 ? 'Jogging (Loud)' : pace === 3 ? (moving ? 'Creeping (Silent)' : 'Still (Silent)') : moving ? 'Walking (Quiet)' : 'Standing (Silent)');
export const lengthName = (metres) => (metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`);
