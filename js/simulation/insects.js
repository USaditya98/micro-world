import { felt } from '../data/biomes.js';
import { SEASONS, WEATHER } from '../data/climate.js';
import { bloomsOf, EVERY, FLOWERS, FRUIT_SET, GROUPS, INSECT_LIFE, PATCH, VISITED } from '../data/insects.js';
import { groundOf } from '../world/grid.js';
import { daylight } from './grass.js';
import { seasonAt } from './calendar.js';
import { isAlive, moistureAt, sunlightAt } from './trees.js';

// cell.flowers is how thickly wildflowers grow on a square, whether they are open or not.
// world.insects holds a list for each group, with one number for every patch, and visits, which
// is how well the flowers there have been pollinated lately.

const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const IDS = Object.keys(GROUPS);
const across = (world) => Math.ceil(world.size / PATCH);
export const patchAt = (world, x, y) => Math.floor(y / PATCH) * across(world) + Math.floor(x / PATCH);
const patchOf = (world, i) => patchAt(world, i % world.size, Math.floor(i / world.size));

// Share of the flowers that is open on this day. One season runs into the next.
export function bloomNow(world) {
  const { clock, weather } = world, blooms = bloomsOf(world);
  const { count, index, into } = seasonAt(clock, clock.day, clock.hour);
  // A new world starts in flower.
  const now = blooms[SEASONS[index].id], before = count <= 0 ? now : blooms[SEASONS[(index + SEASONS.length - 1) % SEASONS.length].id];
  return (before + (now - before) * clamp(into / 4)) * clamp(weather.water / 0.35, 0.2) * (1 - clamp(weather.snow * 1.5));
}
export const flowersAt = (world, x, y) => (world.cells[y * world.size + x]?.flowers ?? 0) * bloomNow(world);

// How busy a group is this hour, from 0 to 1. It rests at night, in the rain and in the cold.
export function busyNow(world, id) {
  const { weather, clock } = world;
  return clamp((felt(world) - GROUPS[id].warmth) / 5) * clamp(1 - weather.rain * 3) * clamp(daylight(clock.hour) * 3);
}

export const insectsAt = (world, x, y, id = 'crawlers') => world.insects?.[id][patchAt(world, x, y)] ?? 0;
// An animal picks its meal from the insects around it.
export function pickInsects(world, x, y) {
  if (!world.insects) return;
  const at = patchAt(world, x, y);
  for (const id of ['crawlers', 'butterflies']) world.insects[id][at] = Math.max(0, world.insects[id][at] - INSECT_LIFE.meal * (id === 'crawlers' ? 1 : 0.3));
}

// How much of its fruit and seed a tree sets, next to the usual.
export function fruitSet(world, i, kind) {
  if (!world.insects || !VISITED.has(kind)) return 1;
  return FRUIT_SET.least + (FRUIT_SET.most - FRUIT_SET.least) * clamp(world.insects.visits[patchOf(world, i)] * 1.35);
}

// What each patch has to offer: open flowers with blossom on trees, and cover on the ground.
function larder(world) {
  const { cells } = world, { land } = groundOf(world), many = across(world) ** 2;
  const nectar = new Float32Array(many), cover = new Float32Array(many), ground = new Float32Array(many);
  const open = bloomNow(world);
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (!land[i] || cell.type === 'water' || cell.type === 'rock') continue;
    const at = patchOf(world, i);
    ground[at] += 1;
    nectar[at] += (cell.flowers ?? 0) * open + (isAlive(cell.tree) && VISITED.has(cell.tree.kind) ? cell.tree.growth * open * 0.9 : 0);
    cover[at] += cell.grass * 0.55 + Math.min(0.5, cell.litter * 2.5) + (isAlive(cell.tree) ? 0.25 * cell.tree.growth : 0);
  }
  return { nectar, cover, ground };
}

// Small patches of land at the shore offer less than full ones do.
const wealth = (sum, ground, least) => (ground ? sum / Math.max(ground, least) : 0);
const roomFor = (id, nectar, cover) => (id === 'bees' ? clamp(nectar * 4) : id === 'butterflies' ? clamp(nectar * 3.4) * clamp(cover * 3) : clamp(cover * 1.9));

// Flowers grow in drifts, each thickest in its middle. Where those are depends on the world.
const drifts = new WeakMap();
function driftAt(world, i) {
  let list = drifts.get(world);
  if (!list) drifts.set(world, list = new Float64Array(world.cells.length).fill(-1));
  if (list[i] >= 0) return list[i];
  const hash = (n) => { const s = Math.sin(n * 91.7 + (world.seed ?? 0) * 0.37) * 43758.5453; return s - Math.floor(s); };
  const x = (i % world.size) / 4.3, y = Math.floor(i / world.size) / 4.3, cx = Math.floor(x), cy = Math.floor(y), fx = x - cx, fy = y - cy;
  const at = (a, b) => hash((cx + a) * 57 + (cy + b) * 131), smooth = (t) => t * t * (3 - 2 * t);
  const top = at(0, 0) + (at(1, 0) - at(0, 0)) * smooth(fx), low = at(0, 1) + (at(1, 1) - at(0, 1)) * smooth(fx);
  return (list[i] = clamp((top + (low - top) * smooth(fy) - 0.44) * 2.6) * (0.75 + 0.25 * hash(i)));
}

// Flowers and insects of a land that has been left alone for years. It takes nothing from the
// world's own luck, so that everything else stays as it was.
export function settleInsects(world, { bare = false } = {}) {
  const many = across(world) ** 2;
  world.insects = { ...Object.fromEntries(IDS.map((id) => [id, new Array(many).fill(0)])), visits: new Array(many).fill(0) };
  const { cells } = world, { land } = groundOf(world);
  cells.forEach((cell, i) => {
    delete cell.flowers;
    if (!bare && land[i]) plantFlowers(world, i);
  });
  if (bare) return;
  const { nectar, cover, ground } = larder(world);
  for (let at = 0; at < many; at++) {
    for (const id of IDS) world.insects[id][at] = roomFor(id, wealth(nectar[at], ground[at], 8), wealth(cover[at], ground[at], 8)) * 0.8;
    world.insects.visits[at] = sipped(world.insects, at);
  }
}

function plantFlowers(world, i) {
  const room = world.cells[i].grassMax ? roomHere(world, i) : 0;
  if (room > 0.05) world.cells[i].flowers = room * 0.75;
}
// Land that has just joined comes with its flowers. Insects follow by themselves.
export function flowerNewLand(world, isNew) {
  const { land } = groundOf(world);
  world.cells.forEach((cell, i) => { if (land[i] && isNew(i % world.size, Math.floor(i / world.size))) plantFlowers(world, i); });
}

const sipped = (insects, at) => clamp(IDS.reduce((sum, id) => sum + insects[id][at] * GROUPS[id].sips, 0));

// How well flowers would do on a square, from 0 to 1.
function suits(world, i) {
  const x = i % world.size, y = Math.floor(i / world.size), cell = world.cells[i];
  return clamp((sunlightAt(world, x, y) - 0.25) / (FLOWERS.light - 0.25)) * clamp(moistureAt(world, x, y) / FLOWERS.water) * clamp(cell.nutrients / 0.4) * clamp(cell.grassMax * 2);
}

// cell.sown marks a meadow that the player made, which can grow anywhere.
const roomHere = (world, i) => suits(world, i) * (world.cells[i].sown ? 0.9 : 0.04 + 0.96 * driftAt(world, i));

function growFlowers(world, i) {
  const { cells, size } = world, cell = cells[i];
  if (!cell.grassMax) { delete cell.flowers; return; }
  const x = i % size;
  const now = cell.flowers ?? 0;
  const beside = Math.max(x > 0 ? cells[i - 1].flowers ?? 0 : 0, x < size - 1 ? cells[i + 1].flowers ?? 0 : 0, cells[i - size]?.flowers ?? 0, cells[i + size]?.flowers ?? 0);
  const room = roomHere(world, i), warm = world.forest.warmth;
  const visited = FLOWERS.alone + (1 - FLOWERS.alone) * world.insects.visits[patchOf(world, i)];
  let next = now - now * FLOWERS.fade;
  if (now < room) next += FLOWERS.spread * (now + beside * FLOWERS.next) * visited * warm * (1 - now / room) + (room > 0.2 ? FLOWERS.blownIn * warm : 0);
  else next -= (now - room) * 0.12;
  if (WEATHER[world.weather.type].beats) next -= now * FLOWERS.beaten;
  if (cell.grass < FLOWERS.grazedBelow) next -= now * FLOWERS.grazed;
  if (next > 0.01 || next > now) cell.flowers = clamp(next); else delete cell.flowers;
}

export function updateInsects(world) {
  const { clock, cells } = world, { land } = groundOf(world);
  // Worlds from before there were any.
  if (!world.insects) settleInsects(world);
  // Each square has its turn once a day.
  for (let i = clock.hour; i < cells.length; i += 24) if (land[i] && cells[i].type === 'soil') growFlowers(world, i);
  if (clock.hour % EVERY) return;
  const { insects, weather } = world, days = EVERY / 24, wide = across(world);
  const { nectar, cover, ground } = larder(world);
  const warmth = felt(world);
  for (const id of IDS) {
    const kind = GROUPS[id], before = insects[id];
    const awake = clamp((warmth - kind.warmth) / 5);
    insects[id] = before.map((here, at) => {
      if (!ground[at]) return 0;
      const room = roomFor(id, wealth(nectar[at], ground[at], 8), wealth(cover[at], ground[at], 8));
      const x = at % wide;
      const near = [x > 0 ? at - 1 : -1, x < wide - 1 ? at + 1 : -1, at - wide, at + wide].filter((n) => ground[n]);
      const around = near.length ? near.reduce((sum, n) => sum + before[n], 0) / near.length : here;
      let next = here + (around - here) * INSECT_LIFE.roams * awake * days;
      if (next < room) next += (next + kind.arrive) * (room - next) * kind.grow * awake * days * 2;
      // Most sleep through the cold, when there is nothing for them.
      else next -= (next - room) * kind.fall * (awake + (1 - awake) * INSECT_LIFE.asleep) * days;
      return clamp(next - (WEATHER[weather.type].beats ? next * 0.3 * days : 0));
    });
  }
  const dry = clamp(1 - weather.rain);
  const share = Math.min(1, days / INSECT_LIFE.settles);
  insects.visits = insects.visits.map((visits, at) => visits + (sipped(insects, at) * clamp((warmth - 7) / 5) * dry - visits) * share);
}

// Figures for the whole land: shares of what could live here, and how well it is pollinated.
export function insectCensus(world) {
  const { land } = groundOf(world), ground = new Float32Array(across(world) ** 2);
  let soil = 0, flowering = 0, thick = 0;
  world.cells.forEach((cell, i) => {
    if (!land[i] || cell.type !== 'soil') return;
    ground[patchOf(world, i)] += 1;
    soil += 1;
    if (cell.flowers > 0.1) flowering += 1;
    thick += cell.flowers ?? 0;
  });
  const mean = (list) => (soil && list ? list.reduce((sum, v, at) => sum + v * ground[at], 0) / soil : 0);
  return { flowering, share: soil ? flowering / soil : 0, thick: soil ? thick / soil : 0, open: bloomNow(world), visits: mean(world.insects?.visits), ...Object.fromEntries(IDS.map((id) => [id, mean(world.insects?.[id])])) };
}
