import { createRng } from '../core/rng.js';
import { CARE, HEARTS, landCost, STRAIN, TROUBLE, TROUBLES } from '../data/care.js';
import { BOARD, CORNERS, FULL_SIZE, LEVELS, OLD_LEVELS, PIECE, START_SIZE, STEP } from '../data/levels.js';
import { SPECIES } from '../data/species.js';
import { mainland, terrainChanged } from '../world/grid.js';
import { stockFish } from './fish.js';
import { flowerNewLand } from './insects.js';
import { countPopulation, createAnimal, placesFor } from './organism.js';
import { seasonOf } from './weather.js';

// Worlds made since the player looks after the land have care: the points left, homes (the
// kinds brought in so far) and done (how often each work was done during this level).
// hearts are lost when trouble finds the land unprepared. strain counts the days that each kind
// has been too few or too many. lost kinds have died out, and research brings one back. trouble is on its way, or else due on the day next.
export const createCare = (homes = ['rabbit'], day = 1) => ({ points: CARE.START, homes, done: {}, hearts: HEARTS, strain: {}, trouble: null, next: day + TROUBLE.FIRST, calm: 0, news: null, lost: [], research: null });

// world.levels is null in free play. progress counts hours, or births.
// x and y are the corner of the land, and grown lists the ways it has been extended.
export const createLevels = () => ({ number: 1, x: (FULL_SIZE - START_SIZE) / 2, y: (FULL_SIZE - START_SIZE) / 2, grown: [], progress: 0, ready: false, care: createCare() });

// Levels begun before care points carry on with them, with the animals they have.
export function beginCare(world) {
  const { levels } = world;
  if (!levels || levels.owned || levels.care?.strain) return;
  const homes = LEVELS.slice(0, levels.number).map((level) => level.unlocks).filter((id) => id && world.organisms.some((o) => o.alive && o.speciesId === id));
  levels.care = { ...createCare(homes, world.clock.day), ...levels.care, homes };
}

export const goalOf = (world) => LEVELS[world.levels.number - 1].goal;
export const lastLevel = (world) => (world.levels.owned ? OLD_LEVELS : LEVELS.length);
export const isLastLevel = (world) => world.levels.number === lastLevel(world);
export const levelOf = (speciesId) => LEVELS.findIndex((level) => level.unlocks === speciesId) + 1;
export const isUnlocked = (world, speciesId) => !world.levels || levelOf(speciesId) <= world.levels.number;
// Whether a kind belongs here now: unlocked, and where it costs points, brought in.
export const isHome = (world, speciesId) => (world.levels?.care ? world.levels.care.homes.includes(speciesId) : isUnlocked(world, speciesId));
export const goalTarget = (goal) => (goal.births ? goal.count : goal.days * 24);

// What is left to do by hand in this level.
export const worksLeft = ({ levels }, goal) => (levels.care ? Object.entries(goal.works ?? {}).map(([id, count]) => [id, count - (levels.care.done[id] ?? 0)]).filter(([, left]) => left > 0) : []);

export const earn = ({ levels: { care } }, points) => { care.points = Math.min(CARE.MOST, care.points + points); };

function checkGoal(world) {
  const { levels } = world;
  const goal = goalOf(world);
  if (levels.ready || levels.progress < goalTarget(goal) || worksLeft(world, goal).length) return;
  levels.ready = true;
  if (levels.care) earn(world, CARE.GOAL);
}

// The kinds that hold up a goal, by being too few or too many for some days.
export const holding = ({ levels: { care } }, goal) => (care ? (goal.births ? [goal.births] : Object.keys(goal.keep)).filter((id) => (care.strain[id] ?? 0) >= STRAIN.PAUSE) : []);
const held = (world, goal) => holding(world, goal).length > 0 && world.levels.progress < goalTarget(goal);

export function addWork(world, id) {
  const { done } = world.levels.care;
  done[id] = (done[id] ?? 0) + 1;
  const { trouble } = world.levels.care;
  if (trouble && TROUBLES[trouble.type].work === id) trouble.done += 1;
  checkGoal(world);
}

export function updateLevels(world, born, daily) {
  const { levels } = world;
  if (!levels) return;
  if (levels.care && world.clock.hour === 0) earn(world, daily(world));
  if (levels.ready) return;
  const goal = goalOf(world);
  if (held(world, goal)) return;
  if (goal.births) {
    // Strays arrive as adults, so they do not count as births.
    levels.progress += born.filter((o) => o.speciesId === goal.births && o.age === 0).length;
  } else {
    const counts = countPopulation(world);
    const kept = Object.entries(goal.keep).every(([id, least]) => counts[id] >= least);
    // A goal once held stays held while the works are finished.
    if (levels.progress === goalTarget(goal)) return checkGoal(world);
    if (!kept) levels.progress = 0;
    else if (!goal.season || seasonOf(world.clock.day, world).id === goal.season) levels.progress += 1;
  }
  levels.progress = Math.min(levels.progress, goalTarget(goal));
  return checkGoal(world);
}

// Adding animals by hand is allowed, but the ecosystem must then hold by itself.
export function restartGoal(world, speciesId) {
  const { levels } = world;
  if (levels && !levels.ready && goalOf(world).keep?.[speciesId]) levels.progress = 0;
}

// Where the land could grow now. id: what addLand needs. outline: corners of the area
// that glows. rects: [x, y, width, height] of everything that would be added.
export function availableSpots(world) {
  const { levels } = world;
  if (!levels?.ready || isLastLevel(world)) return [];
  return levels.owned ? piecesBeside(levels.owned) : cornersOf(world);
}

function piecesBeside(owned) {
  const found = new Set();
  for (const piece of owned) {
    const col = piece % BOARD, row = Math.floor(piece / BOARD);
    for (const [c, r] of [[col - 1, row], [col + 1, row], [col, row - 1], [col, row + 1]]) {
      const next = r * BOARD + c;
      if (c >= 0 && r >= 0 && c < BOARD && r < BOARD && !owned.includes(next)) found.add(next);
    }
  }
  return [...found].sort((a, b) => a - b).map((id) => {
    const x = (id % BOARD) * PIECE, y = Math.floor(id / BOARD) * PIECE;
    return { id, rects: [[x, y, PIECE, PIECE]], outline: [[x, y], [x + PIECE, y], [x + PIECE, y + PIECE], [x, y + PIECE]] };
  });
}

function cornersOf({ size, levels: { x, y, grown } }) {
  const now = START_SIZE + grown.length * STEP;
  const room = ([dx, dy]) => (dx < 0 ? x > 0 : x + now < size) && (dy < 0 ? y > 0 : y + now < size);
  const open = Object.entries(CORNERS).filter(([, way]) => room(way));
  return open.map(([id, [dx, dy]]) => {
    // Corners share the sides between them, unless only one of them has room.
    const across = open.some(([, way]) => way[0] === -dx && way[1] === dy) ? now / 2 : now;
    const down = open.some(([, way]) => way[1] === -dy && way[0] === dx) ? now / 2 : now;
    const cx = dx < 0 ? x : x + now, cy = dy < 0 ? y : y + now;
    return {
      id,
      rects: [
        [dx < 0 ? x - STEP : x, dy < 0 ? y - STEP : y + now, now + STEP, STEP],
        [dx < 0 ? x - STEP : x + now, y, STEP, now],
      ],
      outline: [[cx, cy], [cx, cy - dy * down], [cx + dx * STEP, cy - dy * down], [cx + dx * STEP, cy + dy * STEP], [cx - dx * across, cy + dy * STEP], [cx - dx * across, cy]],
    };
  });
}

const within = (rects, x, y) => rects.some(([left, top, width, height]) => x >= left && y >= top && x < left + width && y < top + height);

// What a player would find there, in a few words.
export function habitatOf(world, { rects }) {
  const { cells, size } = world;
  let all = 0, high = 0, lake = 0, river = 0, soil = 0, trees = 0;
  for (const [left, top, width, height] of rects) {
    for (let y = top; y < top + height; y++) {
      for (let x = left; x < left + width; x++) {
        const cell = cells[y * size + x];
        all += 1;
        if (cell.river !== undefined) river += 1;
        else if (cell.type === 'water') lake += 1;
        else if (cell.type === 'rock' || cell.elevation > 3.2) high += 1;
        else if (cell.type === 'soil') { soil += 1; if (cell.tree) trees += 1; }
      }
    }
  }
  const found = [high > all * 0.2 && 'mountains', river > 5 && 'river', lake > all * 0.16 && 'lakes', trees > soil * 0.085 && 'woods', trees < soil * 0.05 && 'open grassland'].filter(Boolean).slice(0, 2);
  const text = found.join(' and ') || 'meadows and trees';
  return text[0].toUpperCase() + text.slice(1);
}

// Joins new land to the old. Where the player looks after the land, that costs points and
// new animals wait to be brought in. In older worlds they move in by themselves.
export function addLand(world, id) {
  const spot = availableSpots(world).find((o) => o.id === id);
  if (!spot) return false;
  const { levels } = world;
  if (levels.care) {
    const cost = landCost(levels.grown.length);
    if (levels.care.points < cost) return false;
    levels.care.points -= cost;
    Object.assign(levels.care, { done: {}, hearts: HEARTS, trouble: null, next: world.clock.day + TROUBLE.FIRST, news: null });
  }
  if (levels.owned) levels.owned.push(id);
  else {
    levels.grown.push(id);
    if (CORNERS[id][0] < 0) levels.x -= STEP;
    if (CORNERS[id][1] < 0) levels.y -= STEP;
  }
  levels.number += 1;
  levels.progress = 0;
  levels.ready = false;
  terrainChanged(world);
  settle(world, spot.rects);
  flowerNewLand(world, (x, y) => within(spot.rects, x, y));
  return true;
}

// Brings in the species that this level unlocks, and fish for any new water.
export function settle(world, rects) {
  const { unlocks, arrivals } = LEVELS[world.levels.number - 1];
  const rng = createRng(world.rngState);
  if (unlocks && (!world.levels.care || world.levels.number === 1)) moveIn(world, rng, rects, unlocks, arrivals);
  stockFish(world, rng, (p) => within(rects, p.x, p.y));
  world.rngState = rng.state;
}

function moveIn(world, rng, rects, unlocks, arrivals) {
  const land = mainland(world);
  const fresh = land.filter((p) => within(rects, p.x, p.y));
  const places = placesFor(world, SPECIES[unlocks], fresh.length ? fresh : land);
  const { maturity, lifespan } = SPECIES[unlocks];
  for (let i = 0; i < arrivals; i++) {
    const age = maturity + rng.int(0, Math.floor(lifespan * 0.2));
    world.organisms.push(createAnimal(world, rng, unlocks, places[rng.int(0, places.length - 1)], { sex: i % 2 ? 'male' : 'female', age }));
  }
}
