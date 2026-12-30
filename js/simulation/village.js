import { felt } from '../data/biomes.js';
import { VILLAGE_QUESTS } from '../data/quests.js';
import { SPECIES } from '../data/species.js';
import { FISH } from '../data/fish.js';
import { FOREST } from '../data/trees.js';
import { BUILDINGS, FOODS, GOODS, JOYS, nameFor, PEOPLE, VILLAGE, VILLAGE_ZONES } from '../data/village.js';
import { cellAt, distance, findPath, index, isLand, isOpenTo, isShore } from '../world/grid.js';
import { buildingById, claim, costOf, covers, doorOf, FRONT, homeOf, lacksFor, nearestTo, release, siteOf, whyNot } from '../world/site.js';
import { lakeAt, roomFor } from './fish.js';
import { die } from './needs.js';
import { isAdult } from './organism.js';
import { isTrail } from './trails.js';
import { createTree, isAlive, leavesPath } from './trees.js';
import { windOf } from './weather.js';
import { treeFor } from './zones.js';

// The people of a village, what they build, and what they take from the forest and give back to it.
// world.village only exists in Village mode. Everything comes from the living land: trees that are
// felled are gone, and so are the animals and the fish that are caught.
const clamp = (v, low = 0, high = 100) => Math.min(high, Math.max(low, v));
const round = (v) => Math.round(v * 100) / 100;

export const isGrown = ({ age }) => age >= PEOPLE.grown;
export const isDone = (b) => b.built >= 1;
export const slotsOf = (b) => (isDone(b) ? b.hands ?? BUILDINGS[b.kind].jobs ?? 0 : 0);
export const workersOf = ({ people }, b) => people.filter((one) => one.job === b.id);
export const housedIn = ({ people }, b) => people.filter((one) => one.home === b.id);
export const bedsFree = (village) => village.buildings.reduce((sum, b) => sum + (BUILDINGS[b.kind].homes && isDone(b) ? BUILDINGS[b.kind].homes - housedIn(village, b).length : 0), 0);
export const jobOf = (village, one) => { const b = one.job && buildingById(village, one.job); return b ? BUILDINGS[b.kind].job : isGrown(one) ? 'Helper' : 'Child'; };
export const foodIn = ({ goods }) => FOODS.reduce((sum, id) => sum + goods[id], 0);
export const varietyOf = ({ goods }) => FOODS.filter((id) => goods[id] >= 1).length;

export function createVillage(world) {
  const goods = { ...Object.fromEntries(Object.keys(GOODS).map((id) => [id, 0])), ...VILLAGE.start };
  return { people: [], buildings: [], goods, total: {}, today: {}, yesterday: {}, happy: 60, joys: {}, quest: 0, news: [], traded: 0, trees: countTrees(world), sent: 0 };
}
const countTrees = (world) => world.cells.reduce((n, cell) => n + (isAlive(cell.tree) && cell.tree.growth >= 0.3 ? 1 : 0), 0);

export function addPerson(world, rng, { x, y, sex, age = PEOPLE.grown + rng.int(0, 60), home = null }) {
  const { village } = world, n = village.sent++;
  const one = { id: `v_${world.nextId++}`, name: nameFor(sex, n + rng.int(0, 2) * 7), sex, age, look: rng.int(0, 999), x, y, trail: [{ x, y }], path: [], aim: '', state: 'idle', home, job: null, task: null, load: null, hunger: 15 + rng.int(0, 20), thirst: 15 + rng.int(0, 20), happy: 60, wait: 0, homeless: 0, gloom: 0, inside: false, ate: [] };
  village.people.push(one);
  return one;
}

function tell(world, type, more = {}) {
  const { village, clock } = world;
  village.news.push({ day: clock.day, hour: clock.hour, type, ...more });
  if (village.news.length > 30) village.news.shift();
}

function gain(village, good, much, count = true) {
  village.goods[good] = round(village.goods[good] + much);
  village.today[good] = round((village.today[good] ?? 0) + much);
  if (count && much > 0) village.total[good] = round((village.total[good] ?? 0) + much);
}

// ---- What the player does. Each returns null, or why it did not work.

export function build(world, site) {
  const { village } = world, problem = whyNot(world, site);
  if (problem) return problem;
  const lacks = lacksFor(village, site.kind);
  if (lacks.length) return `You need ${lacks.join(' and ')}.`;
  for (const [good, n] of Object.entries(costOf(site.kind))) gain(village, good, -n);
  found(world, site, 0);
  return null;
}
// Puts a building there without asking.
export function found(world, site, done) {
  const { village } = world, b = { ...site, id: `b_${world.nextId++}`, built: done };
  if (BUILDINGS[b.kind].crop) Object.assign(b, { grown: 0, tended: 0.5, ripe: 0 });
  village.buildings.push(b);
  const wood = Math.floor(claim(world, b));
  if (wood) gain(village, 'wood', Math.min(wood, VILLAGE.most), false);
  return b;
}

export function takeDown(world, id) {
  const { village } = world, b = buildingById(village, id);
  if (!b || BUILDINGS[b.kind].first) return 'This is where the village began. It stays.';
  for (const [good, n] of Object.entries(costOf(b.kind))) gain(village, good, Math.floor(n * (isDone(b) ? VILLAGE.returns : 1)), false);
  for (const one of village.people) {
    if (one.home === id) one.home = null;
    if (one.job === id || one.task === id) Object.assign(one, { job: one.job === id ? null : one.job, task: null, path: [], aim: '' });
    if (covers(b, one.x, one.y) || one.inside === id) Object.assign(one, { inside: false, path: [] });
  }
  village.buildings = village.buildings.filter((other) => other !== b);
  release(world, b);
  return null;
}

export function setHands(world, id, n) {
  const b = buildingById(world.village, id), most = b && BUILDINGS[b.kind].jobs;
  if (!most) return 'Nobody works here.';
  b.hands = clamp(n, 0, most);
  workersOf(world.village, b).slice(b.hands).forEach(dismiss);
  return null;
}
function dismiss(one) { Object.assign(one, { job: null, path: [], aim: '', wait: 0 }); }

export const stallsOpen = (village) => village.buildings.filter((b) => b.kind === 'market' && isDone(b) && workersOf(village, b).length);
export const tradeLeft = (village) => Math.max(0, stallsOpen(village).length * VILLAGE.trades - village.traded);
export const priceOf = (good, buying) => GOODS[good].price * (buying ? VILLAGE.dearer : 1);
// much: how many, below zero to sell.
export function trade(world, good, much) {
  const { village } = world, n = Math.min(Math.abs(much), tradeLeft(village));
  if (!stallsOpen(village).length) return 'You need a Market Stall with a trader.';
  if (!n) return 'The stalls have traded enough for today.';
  if (much < 0) {
    const sold = Math.min(n, Math.floor(village.goods[good]));
    if (!sold) return `There is no ${GOODS[good].name.toLowerCase()} to sell.`;
    gain(village, good, -sold);
    gain(village, 'gold', sold * priceOf(good, false));
    village.traded += sold;
    return null;
  }
  const bought = Math.min(n, Math.floor(village.goods.gold / priceOf(good, true)));
  if (!bought) return 'There is not enough gold.';
  gain(village, good, bought, false);
  gain(village, 'gold', -bought * priceOf(good, true));
  village.traded += bought;
  return null;
}

// What quests count.
export function countVillage(world) {
  const { village } = world;
  return { ...village, finished: village.buildings.filter(isDone), housed: village.people.filter((one) => one.home).length, variety: varietyOf(village) };
}
export function questsOf(world) {
  const counts = countVillage(world), { quest } = world.village;
  return VILLAGE_QUESTS.map(({ now, ...one }, k) => ({ ...one, now: k < quest ? one.need : Math.min(one.need, now(counts)), done: k < quest, open: k === quest }));
}
// Trees that stand, compared with the forest that was there in the beginning.
export const forestShare = (world) => (world.village.trees ? countTrees(world) / world.village.trees : 1);

// ---- What people do.

// Walks towards the nearest square that suits. True once there, false on the way, null when there
// is no way.
function walkTo(world, one, aim, suits, reach = 70) {
  if (suits(one.x, one.y)) { one.path = []; one.aim = aim; return true; }
  const goal = one.path.at(-1);
  if (one.aim !== aim || !goal || !suits(goal.x, goal.y)) {
    one.aim = aim;
    one.path = findPath(world, one, suits, reach, true) ?? [];
    if (!one.path.length) return null;
  }
  one.inside = false;
  for (let k = isGrown(one) ? PEOPLE.walks : PEOPLE.trots; k > 0 && one.path.length; k--) {
    const next = one.path[0];
    if (!isOpenTo(world, next.x, next.y)) { one.path = []; return false; }
    one.path.shift();
    one.x = next.x;
    one.y = next.y;
    one.trail.push({ x: next.x, y: next.y });
  }
  return !one.path.length && suits(one.x, one.y);
}
// To the door of a building, or beside it when something is in the way.
const toDoor = (world, one, b, aim) => {
  const door = isOpenTo(world, doorOf(b).x, doorOf(b).y) ? doorOf(b) : nearestTo(world, b);
  return walkTo(world, one, aim, (x, y) => x === door.x && y === door.y);
};
// Around something that people stand about, such as a well.
const beside = (b, far = 1) => (x, y) => !covers(b, x, y) && x >= b.x - far && y >= b.y - far && x < b.x + b.w + far && y < b.y + b.d + far;

const nearestOf = (list, one) => list.reduce((best, b) => { const far = Math.max(Math.abs(b.x + b.w / 2 - one.x), Math.abs(b.y + b.d / 2 - one.y)); return !best || far < best.far ? { b, far } : best; }, null);
const doneOf = ({ buildings }, kind) => buildings.filter((b) => b.kind === kind && isDone(b));

function eat(world, one) {
  const { village } = world;
  if (foodIn(village) < 1) return false;
  const stalls = [...stallsOpen(village), homeOf(village)].filter(Boolean), { b } = nearestOf(stalls, one) ?? {};
  if (!b) return false;
  const there = walkTo(world, one, `eat:${b.id}`, beside(b));
  if (there === null) return false;
  one.state = there ? 'eat' : 'walk';
  if (!there) return true;
  // Whatever they had least lately, among what there is.
  const food = FOODS.filter((id) => village.goods[id] >= 1).sort((p, q) => one.ate.lastIndexOf(p) - one.ate.lastIndexOf(q) || village.goods[q] - village.goods[p])[0];
  gain(village, food, isGrown(one) ? -1 : -0.5);
  if (b.kind === 'market') gain(village, 'gold', 1);
  one.ate = [...one.ate, food].slice(-5);
  one.hunger = 0;
  return true;
}
function drink(world, one) {
  const wells = doneOf(world.village, 'well'), found = nearestOf(wells, one);
  const well = found && found.far < 45 ? found.b : null, there = walkTo(world, one, well ? `drink:${well.id}` : 'drink', well ? beside(well) : (x, y) => isShore(world, x, y));
  if (there === null) return false;
  one.state = there ? 'draw' : 'walk';
  if (there) one.thirst = 0;
  return true;
}
function sleep(world, one) {
  const home = one.home && buildingById(world.village, one.home);
  if (home) {
    if (one.inside === home.id) { one.state = 'sleep'; return; }
    const there = toDoor(world, one, home, 'home');
    one.state = there ? 'sleep' : 'walk';
    if (there) one.inside = home.id;
    return;
  }
  const fire = homeOf(world.village), there = fire ? walkTo(world, one, 'fire', beside(fire)) : true;
  one.state = there === false ? 'walk' : 'lie';
}

function buildAt(world, one, b) {
  const there = walkTo(world, one, `build:${b.id}`, b.kind === 'bridge' ? (x, y) => beside(b)(x, y) && world.cells[index(world, x, y)].type !== 'water' : beside(b));
  if (there === null) { one.task = null; return false; }
  one.state = there ? 'build' : 'walk';
  if (!there) return true;
  b.built = Math.min(1, b.built + 1 / BUILDINGS[b.kind].work);
  if (b.built > 0.999) { b.built = 1; tell(world, 'built', { kind: b.kind, id: b.id }); }
  if (isDone(b)) one.task = null;
  return true;
}

// Brings what they carry to where it is kept: wood and stone to the camp, food to the nearest store.
function deliver(world, one, b) {
  const { good, much } = one.load, food = GOODS[good].food, { village } = world;
  const to = food ? nearestOf([...stallsOpen(village), homeOf(village)].filter(Boolean), one).b : b;
  const there = food ? walkTo(world, one, `bring:${to.id}`, beside(to)) : toDoor(world, one, to, `bring:${to.id}`);
  one.state = there ? 'unload' : 'carry';
  if (there === false) return;
  gain(village, good, much);
  one.load = null;
}

const zoned = (world, kind) => world.cells.some((cell) => cell.zone === kind);
const ORTHOGONAL = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const middle = (b) => ({ x: Math.floor(b.x + b.w / 2), y: Math.floor(b.y + b.d / 2) });

// Whether a tree may be felled: grown, close enough, and not kept by a zone.
function felling(world, b) {
  const only = zoned(world, 'cut'), from = middle(b), { from: far } = BUILDINGS[b.kind];
  return (x, y) => {
    const cell = cellAt(world, x, y);
    return Boolean(isAlive(cell?.tree) && cell.tree.growth >= FOREST.mature * 0.85 && (only ? cell.zone === 'cut' : cell.zone !== 'keep' && cell.zone !== 'wood' && Math.max(Math.abs(x - from.x), Math.abs(y - from.y)) <= far));
  };
}
const besideOne = (suits) => (x, y) => ORTHOGONAL.some(([dx, dy]) => suits(x + dx, y + dy));

// What each job does in an hour of work. Returns false when there is nothing to do.
const JOBS = {
  lumber(ctx, one, b) {
    const { world } = ctx, suits = felling(world, b);
    const there = walkTo(world, one, 'tree', besideOne(suits), 60);
    if (there === null) return false;
    if (!there) { one.state = 'walk'; one.wait = 0; return true; }
    one.state = 'chop';
    // The strokes of the axe are heard far off.
    world.noise = { x: one.x, y: one.y, tick: world.clock.tick };
    if (++one.wait < VILLAGE.fells) return true;
    one.wait = 0;
    const [dx, dy] = ORTHOGONAL.find(([i, j]) => suits(one.x + i, one.y + j)), cell = cellAt(world, one.x + dx, one.y + dy);
    one.load = { good: 'wood', much: Math.max(2, Math.round(cell.tree.growth * cell.tree.build * VILLAGE.logs)) };
    // Twigs and bark stay behind, and the stump rots away.
    cell.litter += cell.tree.growth * 0.12;
    ctx.report('treeDeath:axe');
    cell.tree = null;
    world.forestChanged = true;
    world.village.total.felled = (world.village.total.felled ?? 0) + 1;
    one.aim = '';
    return true;
  },
  forester(ctx, one, b) {
    const { world, rng } = ctx, only = zoned(world, 'wood'), from = middle(b), { from: far } = BUILDINGS.forester;
    const suits = (x, y) => {
      const cell = cellAt(world, x, y);
      if (cell?.type !== 'soil' || cell.tree || cell.built || cell.fertility < 0.35 || isTrail(world, index(world, x, y))) return false;
      if (only ? cell.zone !== 'wood' : cell.zone === 'home' || Math.max(Math.abs(x - from.x), Math.abs(y - from.y)) > far) return false;
      // Young trees need room, and lanes between houses stay free.
      let near = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const next = cellAt(world, x + i, y + j); if (next?.built) return false; if (next?.tree) near += 1; }
      return near < 3 && leavesPath(world, x, y);
    };
    const there = walkTo(world, one, 'plant', suits, 60);
    if (there === null) return false;
    one.state = there ? 'plant' : 'walk';
    if (!there) return true;
    const kind = treeFor(world, one.x, one.y, rng), cell = cellAt(world, one.x, one.y);
    if (!kind) { cell.fertility = Math.min(cell.fertility, 0.34); return true; }
    cell.tree = createTree(rng, kind, 0.02, 0.16);
    world.village.total.planted = (world.village.total.planted ?? 0) + 1;
    ctx.report(`planted:${kind}`);
    return true;
  },
  quarry(ctx, one, b) {
    const { world } = ctx, from = middle(b), { from: far } = BUILDINGS.quarry;
    const there = walkTo(world, one, 'rock', besideOne((x, y) => cellAt(world, x, y)?.type === 'rock' && Math.max(Math.abs(x - from.x), Math.abs(y - from.y)) <= far), 40);
    if (there === null) return false;
    one.state = there ? 'mine' : 'walk';
    if (!there) { one.wait = 0; return true; }
    if (++one.wait >= VILLAGE.breaks) { one.wait = 0; one.load = { good: 'stone', much: VILLAGE.stones }; }
    return true;
  },
  hunter(ctx, one, b) {
    const { world, rng } = ctx, from = middle(b), { from: far } = BUILDINGS.hunter;
    const prey = ctx.quarryOfPeople ??= gameOf(ctx);
    let best = null, least = Infinity;
    for (const animal of prey) {
      if (!animal.alive || distance(animal, from) > far || cellAt(world, animal.x, animal.y)?.zone === 'keep') continue;
      const away = distance(animal, one) - (one.aim === `hunt:${animal.id}` ? 4 : 0);
      if (away < least) { best = animal; least = away; }
    }
    if (!best) return false;
    const there = walkTo(world, one, `hunt:${best.id}`, (x, y) => distance({ x, y }, best) <= VILLAGE.bow, 40);
    if (there === null) return false;
    one.state = there ? 'aim' : 'creep';
    if (!there || rng.next() >= VILLAGE.hits) return true;
    const { body } = SPECIES[best.speciesId];
    die(ctx, best, 'hunter');
    ctx.population[best.speciesId] -= 1;
    world.organisms = world.organisms.filter((o) => o !== best);
    one.load = { good: 'meat', much: Math.max(1, Math.round(body * VILLAGE.meat)) };
    return true;
  },
  fisher(ctx, one, b) {
    const { world, rng } = ctx, near = middle(b), far = BUILDINGS.fisher.from, open = ctx.catches ??= catchesOf(world);
    if (!open.size) return false;
    const lakeBy = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const lake = lakeAt(world, x + i, y + j); if (open.has(lake)) return lake; } return null; };
    const there = walkTo(world, one, 'water', (x, y) => Math.max(Math.abs(x - near.x), Math.abs(y - near.y)) <= far && isShore(world, x, y) && lakeBy(x, y) !== null, 40);
    if (there === null) return false;
    one.state = there ? 'fish' : 'walk';
    if (!there) { one.wait = 0; return true; }
    if (++one.wait < VILLAGE.fishes) return true;
    one.wait = 0;
    const lake = lakeBy(one.x, one.y), list = open.get(lake), [fish] = list.splice(rng.int(0, list.length - 1), 1);
    world.fish = world.fish.filter((o) => o !== fish);
    // The last one that may be caught here this hour.
    if (!list.length) open.delete(lake);
    ctx.report(`fishDeath:fisher`);
    one.load = { good: 'fish', much: VILLAGE.fish };
    return true;
  },
  garden: farm,
  wheat: farm,
  windmill: (ctx, one, b) => grind(ctx, one, b, 0.35 + 1.1 * windOf(ctx.world.weather)),
  watermill: (ctx, one, b) => grind(ctx, one, b, ctx.world.water.frozen ? 0.2 : Math.min(1.4, 0.4 + 0.7 * (ctx.world.water.flow ?? 1))),
  sheep({ world, rng }, one, b) {
    const there = roam(world, one, b, rng);
    if (there === null) return false;
    one.state = there ? 'tend' : 'walk';
    if (!there) return true;
    b.cheese = (b.cheese ?? 0) + 1;
    b.wool = (b.wool ?? 0) + 1;
    if (b.wool >= VILLAGE.wool) { b.wool = 0; if (world.village.goods.wool < VILLAGE.most) gain(world.village, 'wool', 1); }
    if (b.cheese < VILLAGE.cheese * 3) return true;
    b.cheese = 0;
    one.load = { good: 'cheese', much: 3 };
    return true;
  },
  market({ world }, one, b) {
    const there = toDoor(world, one, b, 'stall');
    one.state = there ? 'sell' : 'walk';
    return there !== null;
  },
  church({ world }, one, b) {
    const there = toDoor(world, one, b, 'church');
    if (there) one.inside = b.id;
    one.state = there ? 'pray' : 'walk';
    return there !== null;
  },
};
const GIVES = { lumber: 'wood', quarry: 'stone', hunter: 'meat', fisher: 'fish', garden: 'vegetables', wheat: 'wheat', windmill: 'bread', watermill: 'bread', sheep: 'cheese' };
export const givesOf = (kind) => GIVES[kind] ?? null;
// Whether there is so much of what a place makes that its workers may rest.
export const isFull = (village, b) => GIVES[b.kind] !== undefined && village.goods[GIVES[b.kind]] >= VILLAGE.most;

// Kinds of animals that may be hunted now: plant eaters that are not few.
function gameOf({ world, population }) {
  const open = new Set(Object.values(SPECIES).filter(({ id, diet, body, maxPopulation }) => !diet.prey.length && body >= 0.2 && (population[id] ?? 0) > Math.max(6, maxPopulation * VILLAGE.spares)).map(({ id }) => id));
  return world.organisms.filter((o) => o.alive && open.has(o.speciesId) && isAdult(o));
}
// The grown fish that may be caught in each lake: only as many as leave enough of their kind to breed.
export function catchesOf(world) {
  const lakes = new Map(), open = new Map();
  for (const fish of world.fish) {
    const lake = fish.alive && lakeAt(world, fish.x, fish.y);
    if (!lake) continue;
    if (!lakes.has(lake)) lakes.set(lake, {});
    (lakes.get(lake)[fish.speciesId] ??= []).push(fish);
  }
  for (const [lake, kinds] of lakes) {
    const list = Object.entries(kinds).flatMap(([id, all]) => all.filter((fish) => fish.age >= FISH[id].maturity).slice(0, Math.max(0, Math.floor(all.length - Math.max(2, roomFor(lake, FISH[id]) * VILLAGE.leaves)))));
    if (list.length) open.set(lake, list);
  }
  return open;
}

// Somewhere inside a field or a pen, another place every hour.
function roam(world, one, b, rng) {
  const known = one.aim.startsWith(`in:${b.id}`) && one.path.length;
  if (known) { const [, , x, y] = one.aim.split(':').map(Number); return walkTo(world, one, one.aim, (i, j) => i === x && j === y); }
  const to = { x: b.x + rng.int(0, b.w - 1), y: b.y + rng.int(0, b.d - 1) };
  return walkTo(world, one, `in:${b.id}:${to.x}:${to.y}`, (i, j) => i === to.x && j === to.y);
}
function farm({ world, rng }, one, b) {
  const crop = BUILDINGS[b.kind].crop, { yields } = VILLAGE.crops[crop];
  // In the cold there is nothing to do.
  if (!b.ripe && felt(world) < 3) return false;
  const there = roam(world, one, b, rng);
  if (there === null) return false;
  one.state = there ? (b.ripe ? 'reap' : 'hoe') : 'walk';
  if (!there) return true;
  if (!b.ripe) { b.tended = Math.min(1, b.tended + 0.12); return true; }
  const much = Math.min(VILLAGE.reaps, b.ripe);
  b.ripe = round(b.ripe - much);
  b.grown = b.ripe / yields;
  one.load = { good: crop, much };
  return true;
}
// Crops grow by themselves, in warm and damp weather, and faster when they are looked after.
function growCrops(world) {
  const { weather, village } = world, warm = clamp((felt(world) - 4) / 12, 0, 1), wet = 0.55 + 0.45 * Math.min(1, weather.water ?? 1);
  for (const b of village.buildings) {
    const crop = BUILDINGS[b.kind].crop;
    if (!crop || !isDone(b)) continue;
    b.tended = round(Math.max(0, b.tended - 0.012));
    if (b.ripe) continue;
    b.grown = Math.min(1, b.grown + (warm * wet * (0.35 + 0.65 * b.tended)) / (VILLAGE.crops[crop].days * 24));
    if (b.grown >= 1) b.ripe = VILLAGE.crops[crop].yields;
  }
}
function grind({ world }, one, b, power) {
  const { village } = world;
  if (village.goods.wheat < 1) return false;
  const there = toDoor(world, one, b, `mill:${b.id}`);
  one.state = there ? 'mill' : 'walk';
  if (there === null) return false;
  if (!there) return true;
  one.inside = b.id;
  const wheat = Math.min(village.goods.wheat, VILLAGE.grinds * power);
  gain(village, 'wheat', -wheat);
  gain(village, 'bread', wheat * VILLAGE.bakes);
  return true;
}

// Free time: by the fire, the well or the market, and children play.
function idle(world, one, rng) {
  const { village } = world;
  one.state = 'idle';
  if (one.path.length && one.aim === 'stroll') { const goal = one.path.at(-1); if (walkTo(world, one, 'stroll', (x, y) => x === goal.x && y === goal.y) === false) one.state = 'walk'; return; }
  if (one.wait > 0) { one.wait -= 1; one.state = isGrown(one) ? 'talk' : 'play'; return; }
  const places = [...stallsOpen(village), ...doneOf(village, 'well'), homeOf(village)].filter(Boolean), b = places[rng.int(0, places.length - 1)];
  if (!b) return;
  const far = 2, spot = { x: b.x - far + rng.int(0, b.w + far * 2 - 1), y: b.y - far + rng.int(0, b.d + far * 2 - 1) };
  one.wait = isGrown(one) ? rng.int(1, 3) : rng.int(0, 1);
  if (!isOpenTo(world, spot.x, spot.y) || covers(b, spot.x, spot.y)) return;
  if (walkTo(world, one, 'stroll', (x, y) => x === spot.x && y === spot.y) === false) one.state = 'walk';
}

function live(ctx, one) {
  const { world, rng } = ctx, { village, clock: { hour } } = world;
  one.hunger = clamp(one.hunger + PEOPLE.hunger);
  one.thirst = clamp(one.thirst + PEOPLE.thirst);
  // Babies stay at home, and eat with their mothers.
  if (one.age < PEOPLE.crawls) { Object.assign(one, { hunger: Math.min(one.hunger, 40), thirst: 0 }); if (one.home) { one.inside = one.home; one.state = 'sleep'; } return; }
  if (one.leaves) return depart(world, one);
  const late = (one.look % 3) - 1;
  if (hour >= PEOPLE.sleeps + (late > 0 ? 1 : 0) || hour < PEOPLE.wakes + (late < 0 ? 0 : late)) return sleep(world, one);
  if (one.inside) { const b = buildingById(village, one.inside); if (!b || !['mill', 'pray'].includes(one.state)) one.inside = false; }

  const works = hour >= PEOPLE.starts && hour < PEOPLE.ends && isGrown(one), job = one.job && buildingById(village, one.job);
  // Someone with full hands brings that home first.
  if (one.load) { if (job || homeOf(village)) return deliver(world, one, job ?? homeOf(village)); }
  if (one.hunger >= PEOPLE.wants && eat(world, one)) return undefined;
  if (one.thirst >= PEOPLE.wants && drink(world, one)) return undefined;
  if (works) {
    const site = one.task && buildingById(village, one.task);
    if (site && !isDone(site) && buildAt(world, one, site)) return undefined;
    if (job && isDone(job) && !isFull(village, job) && JOBS[job.kind]?.(ctx, one, job)) { job.idle = 0; return undefined; }
    if (job) job.idle = (job.idle ?? 0) + 1;
  }
  return idle(world, one, rng);
}

// Goes to the edge of the land, and is seen no more.
function depart(world, one) {
  const { size } = world, edge = (x, y) => x <= 1 || y <= 1 || x >= size - 2 || y >= size - 2;
  one.state = 'walk';
  one.home = null;
  if (walkTo(world, one, 'away', edge, 120) !== false) one.gone = true;
}

// Work and homes are given out anew every hour, the most needed first.
const FIRST = ['fisher', 'garden', 'hunter', 'lumber', 'wheat', 'windmill', 'watermill', 'quarry', 'market', 'sheep', 'forester', 'church'];
function assign(world) {
  const { village } = world, staying = village.people.filter((one) => !one.leaves);
  for (const one of staying) {
    if (one.home && !buildingById(village, one.home)) one.home = null;
    if (one.job && !buildingById(village, one.job)) dismiss(one);
  }
  // Families stay together: children live where their mother does.
  for (const b of village.buildings) {
    const { homes } = BUILDINGS[b.kind];
    if (!homes || !isDone(b)) continue;
    let free = homes - housedIn(village, b).length;
    for (const one of staying) if (free > 0 && !one.home) { one.home = b.id; free -= 1; }
  }
  const free = staying.filter((one) => isGrown(one) && !one.job);
  const places = village.buildings.filter((b) => slotsOf(b) > 0).sort((p, q) => FIRST.indexOf(p.kind) - FIRST.indexOf(q.kind));
  // One pair of hands for every place first, and then the others.
  for (let n = 1; n <= 2 && free.length; n++) for (const b of places) {
    if (!free.length || slotsOf(b) < n || workersOf(village, b).length >= n) continue;
    const at = middle(b);
    free.sort((p, q) => distance(p, at) - distance(q, at));
    const one = free.shift();
    Object.assign(one, { job: b.id, path: [], aim: '', wait: 0 });
  }
  // Whoever has no work builds. When everyone is busy, those nearby lend a hand.
  const sites = village.buildings.filter((b) => !isDone(b));
  for (const one of village.people) if (one.task && !sites.some(({ id }) => id === one.task)) one.task = null;
  for (const b of sites) {
    const at = middle(b);
    let need = PEOPLE.builders - village.people.filter((one) => one.task === b.id).length;
    const hands = staying.filter((one) => isGrown(one) && !one.task && !one.load).sort((p, q) => (p.job ? 100 : 0) + distance(p, at) - (q.job ? 100 : 0) - distance(q, at));
    for (const one of hands) { if (need <= 0) break; one.task = b.id; need -= 1; }
    if (sites.indexOf(b) > 1) break;
  }
}

function cheer(world) {
  const { village } = world, share = forestShare(world), kinds = varietyOf(village), wells = doneOf(village, 'well'), churches = doneOf(village, 'church').filter((b) => workersOf(village, b).length), stalls = stallsOpen(village), cold = village.cold ? 0.4 : 0;
  const sums = {};
  let all = 0;
  for (const one of village.people) {
    const at = (one.home && buildingById(village, one.home)) || homeOf(village) || one, close = (list) => list.some((b) => distance(b, at) <= VILLAGE.near);
    const has = {
      home: one.home ? 1 - cold : 0,
      food: clamp(1 - (one.hunger - 60) / 35, 0, 1),
      water: clamp(1 - (one.thirst - 60) / 35, 0, 1) * (close(wells) ? 1 : 0.55),
      variety: clamp(new Set(one.ate).size / 3, kinds ? 0.2 : 0, 1),
      nature: clamp((share - 0.35) / 0.5, 0, 1),
      market: close(stalls) ? 1 : 0,
      church: close(churches) ? 1 : 0,
    };
    const joy = Object.entries(JOYS).reduce((sum, [id, much]) => sum + much * has[id], 0);
    for (const id of Object.keys(JOYS)) sums[id] = (sums[id] ?? 0) + has[id];
    one.happy = round(one.happy + (joy - one.happy) / 20);
    all += one.happy;
  }
  const n = village.people.length;
  village.happy = n ? round(all / n) : 0;
  village.joys = Object.fromEntries(Object.entries(sums).map(([id, sum]) => [id, round(sum / n)]));
}

// Once a day: birthdays, wood for the fires, newcomers, farewells, and homes that people build themselves.
function newDay(ctx) {
  const { world, rng } = ctx, { village } = world, { people, goods } = village;
  village.yesterday = village.today;
  village.today = {};
  village.traded = 0;
  const homes = village.buildings.filter((b) => BUILDINGS[b.kind].homes && isDone(b) && housedIn(village, b).length);
  const need = felt(world) < VILLAGE.cold ? homes.length * VILLAGE.burns : 0;
  village.cold = need > goods.wood;
  if (need) gain(village, 'wood', -Math.min(need, goods.wood));

  for (const one of people) {
    one.age += 1;
    if (one.age === PEOPLE.grown) tell(world, 'grown', { name: one.name });
    one.homeless = one.home ? 0 : one.homeless + 1;
    one.gloom = one.happy < PEOPLE.sad || one.hunger >= 100 ? one.gloom + 1 : 0;
    if (!one.leaves && isGrown(one) && (one.homeless > PEOPLE.patience || one.gloom > PEOPLE.gloom) && people.filter((o) => !o.leaves).length > 2) {
      Object.assign(one, { leaves: true, job: null, task: null, load: null, path: [], aim: '', inside: false });
      tell(world, 'left', { name: one.name, why: one.homeless > PEOPLE.patience ? 'home' : one.hunger >= 100 ? 'hunger' : 'sad' });
    }
  }
  const share = forestShare(world), stay = people.filter((one) => !one.leaves), homeless = stay.filter((one) => !one.home).length;
  village.open = village.happy >= VILLAGE.welcoming && share >= VILLAGE.forest && foodIn(village) >= stay.length;
  if (!village.open) return;
  for (const b of homes) {
    const family = housedIn(village, b), adults = family.filter(isGrown);
    if (family.length >= BUILDINGS[b.kind].homes || people.length >= PEOPLE.most || !['female', 'male'].every((sex) => adults.some((one) => one.sex === sex)) || rng.next() >= VILLAGE.births) continue;
    const child = addPerson(world, rng, { ...nearestTo(world, b), sex: rng.next() < 0.5 ? 'female' : 'male', age: 0, home: b.id });
    child.inside = b.id;
    tell(world, 'born', { name: child.name });
  }
  const beds = bedsFree(village), chance = beds > homeless ? 0.35 + 0.4 * ((village.happy - VILLAGE.welcoming) / 45) : homeless < 3 ? 0.3 : 0;
  if (people.length >= PEOPLE.most || rng.next() >= chance) return;
  const count = Math.min(PEOPLE.most - people.length, 1 + rng.int(0, Math.min(3, Math.max(1, beds - homeless)))), gate = gateOf(world, rng);
  if (!gate) return;
  const names = Array.from({ length: count }, (_, k) => { const one = addPerson(world, rng, { ...gate, sex: (k + rng.int(0, 1)) % 2 ? 'male' : 'female' }); one.state = 'walk'; return one.name; });
  gain(village, 'gold', count * 5);
  tell(world, 'came', { names });
}
// A place at the edge of the land from where the fire can be reached.
function gateOf(world, rng) {
  const { size } = world, fire = homeOf(world.village);
  for (let k = 0; k < 24; k++) {
    const along = 1 + rng.int(0, size - 3), at = [{ x: along, y: 1 }, { x: along, y: size - 2 }, { x: 1, y: along }, { x: size - 2, y: along }][rng.int(0, 3)];
    if (isOpenTo(world, at.x, at.y) && isLand(world, index(world, at.x, at.y)) && (!fire || findPath(world, at, beside(fire), 130, true))) return at;
  }
  return null;
}

// Homes zones: whoever has no home builds one there, as soon as there is wood and stone for it.
export function placeForHome(world) {
  const { village } = world, spots = [];
  world.cells.forEach((cell, i) => { if (cell.zone === 'home') spots.push({ x: i % world.size, y: Math.floor(i / world.size) }); });
  if (!spots.length) return null;
  const centre = middle(homeOf(village) ?? village.buildings[0] ?? { x: spots[0].x, y: spots[0].y, w: 1, d: 1 }), found = [];
  for (const { x, y } of spots) {
    // The door looks towards the middle of the village.
    const dx = centre.x - x, dy = centre.y - y, turn = FRONT.reduce((best, [a, b], k) => (a * dx + b * dy > FRONT[best][0] * dx + FRONT[best][1] * dy ? k : best), 0);
    const site = siteOf(world, 'cottage', x, y, turn);
    if (!whyNot(world, site, true)) found.push({ site, far: Math.hypot(dx, dy) });
  }
  found.sort((p, q) => p.far - q.far);
  return found.slice(0, 5).find(({ site }) => !whyNot(world, site))?.site ?? null;
}
function settle(world) {
  const { village } = world, homeless = village.people.filter((one) => !one.home && !one.leaves).length;
  if (village.buildings.some((b) => b.kind === 'cottage' && !isDone(b)) || lacksFor(village, 'cottage').length) return;
  if (!homeless && !(village.open && !bedsFree(village) && village.people.length < PEOPLE.most)) return;
  const site = placeForHome(world);
  if (site && !build(world, site)) tell(world, 'plan', { kind: 'cottage' });
}

function followQuests(world) {
  const { village } = world, quest = VILLAGE_QUESTS[village.quest];
  if (!quest || quest.now(countVillage(world)) < quest.need) return;
  village.quest += 1;
  gain(village, 'gold', quest.gold);
  tell(world, 'quest', { id: quest.id, text: quest.text, gold: quest.gold });
}

// One hour of the village. It can stop at every yield and go on later.
export function* updateVillage(ctx) {
  const { world } = ctx, { village, clock } = world;
  for (const one of village.people) one.trail = [{ x: one.x, y: one.y }];
  if (clock.hour === 4) newDay(ctx);
  if (clock.hour === 6) settle(world);
  assign(world);
  growCrops(world);
  yield;
  let count = 0;
  for (const one of village.people) {
    if (++count % 5 === 0) yield;
    live(ctx, one);
  }
  if (village.people.some((one) => one.gone)) village.people = village.people.filter((one) => !one.gone);
  yield;
  cheer(world);
  followQuests(world);
}

const isNumber = (...values) => values.every(Number.isFinite);
// Whether the village in a saved world can be opened again.
export function isValidVillage(world) {
  const { village, cells, size } = world;
  if (village === undefined) return cells.every((cell) => cell.built === undefined);
  const ids = new Set(village.buildings.map(({ id }) => id));
  return ids.size === village.buildings.length && village.buildings.length > 0
    && village.buildings.every((b) => typeof b.id === 'string' && Object.hasOwn(BUILDINGS, b.kind) && [b.x, b.y, b.w, b.d].every(Number.isInteger) && b.x >= 0 && b.y >= 0 && b.w > 0 && b.d > 0 && b.x + b.w <= size && b.y + b.d <= size && [0, 1, 2, 3].includes(b.turn) && isNumber(b.built, b.grown ?? 0, b.tended ?? 0, b.ripe ?? 0, b.hands ?? 0, b.idle ?? 0, b.wool ?? 0, b.cheese ?? 0))
    && village.people.every((one) => typeof one.id === 'string' && typeof one.name === 'string' && ['female', 'male'].includes(one.sex) && isNumber(one.x, one.y, one.age, one.look, one.hunger, one.thirst, one.happy, one.wait, one.homeless, one.gloom) && cellAt(world, one.x, one.y) !== null
      && Array.isArray(one.trail) && one.trail.length > 0 && Array.isArray(one.path) && Array.isArray(one.ate) && typeof one.aim === 'string' && typeof one.state === 'string' && (one.load === null || (Object.hasOwn(GOODS, one.load.good) && isNumber(one.load.much))) && [one.home, one.job, one.task].every((id) => id === null || typeof id === 'string'))
    && Object.keys(GOODS).every((id) => isNumber(village.goods[id]) && village.goods[id] >= -0.01) && isNumber(village.goods.gold, village.happy, village.quest, village.traded, village.trees, village.sent)
    && [village.total, village.today, village.yesterday, village.joys].every((list) => Object.values(list).every(Number.isFinite)) && Array.isArray(village.news)
    && cells.every((cell) => cell.built === undefined || [1, 2, 3].includes(cell.built));
}
export const zoneNote = (kind) => VILLAGE_ZONES[kind]?.note ?? null;
