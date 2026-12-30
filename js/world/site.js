import { WATER_LEVEL } from '../config.js';
import { BUILDINGS, GOODS, VILLAGE } from '../data/village.js';
import { BUILT, cellAt, distance, findPath, inBounds, index, isOpenTo, isRiver, isWet, lakesOf, nearestWalkable, streamNear, terrainChanged } from './grid.js';
import { naturalGrass } from './ground.js';

// Where the buildings of a village stand: whether there is room, and the ground they need.
// Which way the front looks for each quarter turn, and how steep the ground may be across the site.
export const FRONT = [[0, 1], [-1, 0], [0, -1], [1, 0]];
const STEEP = 0.62, LONGEST = 9, LEAST_LAKE = 14;
// Where someone in the middle of the hut can still throw a line into the water.
const REACH = { lake: 3, river: 2, rock: 9 };

export const homeOf = (village) => village.buildings.find(({ kind }) => kind === 'hearth');
export const buildingById = (village, id) => village.buildings.find((b) => b.id === id) ?? null;
export const covers = (b, x, y) => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.d;
export const buildingAt = ({ village }, x, y) => village?.buildings.find((b) => covers(b, x, y)) ?? null;
export const cellsOf = function* cellsOf({ x, y, w, d }, ring = 0) {
  for (let j = y - ring; j < y + d + ring; j++) for (let i = x - ring; i < x + w + ring; i++) if (!ring || i < x || j < y || i >= x + w || j >= y + d) yield { x: i, y: j };
};
// The square in front of the door.
export function doorOf({ x, y, w, d, turn }) {
  return [{ x: x + Math.floor(w / 2), y: y + d }, { x: x - 1, y: y + Math.floor(d / 2) }, { x: x + Math.floor((w - 1) / 2), y: y - 1 }, { x: x + w, y: y + Math.floor(d / 2) }][turn];
}

// The ground that a kind of building takes when someone points at a square. Bridges find both banks.
export function siteOf(world, kind, cx, cy, turn = 0) {
  const { wide, deep } = BUILDINGS[kind];
  if (kind === 'bridge') return crossing(world, cx, cy, turn);
  const [w, d] = turn % 2 ? [deep, wide] : [wide, deep];
  return { kind, x: cx - Math.floor(w / 2), y: cy - Math.floor(d / 2), w, d, turn };
}
function crossing(world, cx, cy, turn) {
  const along = turn % 2 ? [1, 0] : [0, 1], side = turn % 2 ? [0, 1] : [1, 0];
  const at = (k, s) => cellAt(world, cx + along[0] * k + side[0] * s, cy + along[1] * k + side[1] * s);
  const wet = (k) => [0, 1].some((s) => at(k, s)?.type === 'water');
  let from = 0, to = 0;
  if (wet(0)) {
    while (from > -LONGEST && wet(from - 1)) from -= 1;
    while (to < LONGEST && wet(to + 1)) to += 1;
  }
  const long = to - from + 1;
  return { kind: 'bridge', x: cx + along[0] * from, y: cy + along[1] * from, w: turn % 2 ? long : 2, d: turn % 2 ? 2 : long, turn: turn % 2 };
}

export const costOf = (kind) => BUILDINGS[kind].cost;
export const inWords = (cost) => Object.entries(cost).map(([id, n]) => `${n} ${id === 'gold' ? 'Gold' : GOODS[id].name}`).join(' · ');
export function lacksFor({ goods }, kind) {
  return Object.entries(costOf(kind)).filter(([id, n]) => (goods[id] ?? 0) < n).map(([id, n]) => `${Math.ceil(n - (goods[id] ?? 0))} more ${id}`);
}

const isNear = (world, { x, y, w, d }, reach, suits) => {
  for (let j = y - reach; j < y + d + reach; j++) for (let i = x - reach; i < x + w + reach; i++) { const cell = cellAt(world, i, j); if (cell && suits(cell, i, j)) return true; }
  return false;
};
const NEEDS = {
  rock: [(world) => (cell) => cell.type === 'rock' && Boolean(world), 'A quarry needs rocks close by.'],
  lake: [(world) => { const { lakes, lakeOf } = lakesOf(world); return (_, i, j) => { const k = lakeOf[index(world, i, j)]; return k >= 0 && lakes[k].cells.length >= LEAST_LAKE; }; }, 'Fishers need a lake close by.'],
  river: [(world) => (cell, i, j) => isWet(world, cell) && (isRiver(cell) || streamNear(world, i, j) !== null), 'A watermill needs running water beside it.'],
};
export const cornersOf = (world, { x, y, w, d }) => {
  const wide = world.size + 1, list = [];
  for (let j = y; j <= y + d; j++) for (let i = x; i <= x + w; i++) list.push(j * wide + i);
  return list;
};

// Why a building cannot stand there, in words, or null when it can. quick: leaves out what takes long.
export function whyNot(world, site, quick = false) {
  const { village } = world, { kind, x, y, w, d } = site;
  if (kind === 'bridge') return whyNoBridge(world, site);
  for (const place of cellsOf(site)) {
    const cell = cellAt(world, place.x, place.y);
    if (!cell || place.x < 1 || place.y < 1 || place.x > world.size - 2 || place.y > world.size - 2) return 'Too close to the edge of the land.';
    if (cell.type === 'water') return 'This would stand in the water.';
    if (cell.built) return 'Something stands here already.';
    if (cell.type === 'rock' && kind !== 'quarry') return 'The ground is too rocky here.';
  }
  // A lane stays open between any two buildings.
  for (const place of cellsOf(site, 1)) if (cellAt(world, place.x, place.y)?.built === BUILT.solid || cellAt(world, place.x, place.y)?.built === BUILT.fenced) return 'Leave a lane to the next building.';
  if (village.buildings.some((b) => b.kind !== 'bridge' && covers(site, doorOf(b).x, doorOf(b).y))) return 'This would block a door.';
  const heights = cornersOf(world, site).map((k) => world.heights[k]);
  if (Math.max(...heights) - Math.min(...heights) > STEEP + 0.12 * Math.max(w, d)) return 'The ground is too steep here.';
  const { near } = BUILDINGS[kind];
  if (near && !isNear(world, { x, y, w, d }, REACH[near], NEEDS[near][0](world))) return NEEDS[near][1];
  const door = doorOf(site), front = cellAt(world, door.x, door.y);
  if (!front || isWet(world, front) || front.type === 'rock' || front.built) return 'The door needs open ground in front. Turn it with R.';
  if (quick) return null;
  const fire = homeOf(village);
  if (!fire) return null;
  const from = nearestTo(world, fire), way = from && findPath(world, from, (i, j) => distance({ x: i, y: j }, door) <= 1 && !covers(site, i, j), 90, true);
  return way ? null : 'Nobody can walk there from the village.';
}
function whyNoBridge(world, site) {
  const { x, y, w, d, turn } = site, long = turn ? w : d;
  if (![...cellsOf(site)].some((place) => cellAt(world, place.x, place.y)?.type === 'water')) return 'Point at the water that the bridge should cross.';
  if (long > LONGEST) return 'The water is too wide here.';
  const banks = turn ? [0, 1].flatMap((s) => [[x - 1, y + s], [x + w, y + s]]) : [0, 1].flatMap((s) => [[x + s, y - 1], [x + s, y + d]]);
  for (const place of cellsOf(site)) if (!cellAt(world, place.x, place.y) || cellAt(world, place.x, place.y).built) return 'Something stands here already.';
  if (!banks.every(([i, j]) => { const cell = cellAt(world, i, j); return cell && cell.type !== 'water' && cell.type !== 'rock' && (!cell.built); })) return 'Both ends need open ground. Turn it with R.';
  return null;
}

// Open ground beside a building, for someone who comes out of it.
export function nearestTo(world, b) {
  const door = doorOf(b);
  if (b.kind !== 'bridge' && isOpenTo(world, door.x, door.y)) return door;
  return [...cellsOf(b, 1)].find((place) => isOpenTo(world, place.x, place.y)) ?? nearestWalkable(world, { x: b.x + b.w / 2, y: b.y + b.d / 2 });
}

// Levels the ground under a building, softly to all sides. Shores stay where they are.
function level(world, site) {
  const { heights, cells, size } = world, wide = size + 1;
  const free = (k, built) => {
    const i = k % wide, j = Math.floor(k / wide);
    return [[i, j], [i - 1, j], [i, j - 1], [i - 1, j - 1]].every(([a, b]) => !inBounds(world, a, b) || (cells[b * size + a].type !== 'water' && (built || !cells[b * size + a].built)));
  };
  const inside = cornersOf(world, site), mean = Math.max(WATER_LEVEL + 0.12, inside.reduce((sum, k) => sum + heights[k], 0) / inside.length);
  for (const k of inside) if (free(k, true)) heights[k] = mean;
  const known = new Set(inside);
  for (const k of cornersOf(world, { x: site.x - 1, y: site.y - 1, w: site.w + 2, d: site.d + 2 })) if (!known.has(k) && free(k, false)) heights[k] += (mean - heights[k]) * 0.45;
  for (const place of cellsOf({ x: site.x - 2, y: site.y - 2, w: site.w + 4, d: site.d + 4 })) {
    if (!inBounds(world, place.x, place.y)) continue;
    const at = place.y * wide + place.x;
    cells[place.y * size + place.x].elevation = (heights[at] + heights[at + 1] + heights[at + wide] + heights[at + wide + 1]) / 4;
  }
  world.shaped = (world.shaped ?? 0) + 1;
}

// Clears the ground and marks it as taken. Returns how much wood stood there.
export function claim(world, b) {
  const { solid, fenced, bridge } = BUILT, built = b.kind === 'bridge' ? bridge : BUILDINGS[b.kind].open ? fenced : solid;
  let wood = 0;
  for (const { x, y } of cellsOf(b)) {
    const cell = world.cells[index(world, x, y)];
    cell.built = built;
    if (b.kind === 'bridge') continue;
    if (cell.tree) wood += cell.tree.growth * VILLAGE.logs * (cell.tree.dead ? 0.5 : 1);
    if (cell.type === 'rock') cell.type = 'soil';
    Object.assign(cell, { tree: null, grass: 0, grassMax: 0, litter: 0 });
    delete cell.flowers;
    delete cell.sown;
    delete cell.zone;
  }
  if (b.kind !== 'bridge') {
    const door = doorOf(b), front = cellAt(world, door.x, door.y);
    if (front?.tree) { wood += front.tree.growth * VILLAGE.logs; front.tree = null; }
    level(world, b);
  }
  // Nests on the ground go, and whoever stood there steps aside.
  const lost = world.nests.filter((nest) => covers(b, nest.x, nest.y));
  if (lost.length && built !== bridge) {
    world.nests = world.nests.filter((nest) => !lost.includes(nest));
    for (const animal of world.organisms) if (lost.some(({ id }) => id === animal.nest)) animal.nest = null;
  }
  terrainChanged(world);
  if (built !== bridge) stepAside(world, b);
  return wood;
}
function stepAside(world, b) {
  for (const one of [...world.organisms.filter(({ x, y }) => covers(b, x, y)), ...(built(b) !== BUILT.fenced ? world.village.people.filter(({ x, y }) => covers(b, x, y)) : [])]) {
    const place = nearestWalkable(world, one);
    if (place) Object.assign(one, place, { path: [], trail: [{ ...place }] });
  }
}
const built = (b) => (b.kind === 'bridge' ? BUILT.bridge : BUILDINGS[b.kind].open ? BUILT.fenced : BUILT.solid);

export function release(world, b) {
  for (const { x, y } of cellsOf(b)) {
    const cell = world.cells[index(world, x, y)];
    delete cell.built;
    if (cell.type === 'soil') cell.grassMax = naturalGrass(cell);
  }
  terrainChanged(world);
  // Nobody may be left standing in the water.
  if (b.kind === 'bridge') stepAside(world, b);
}
