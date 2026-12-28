import { HEARTS, OPENS, RANGES, RESEARCH, STRAIN, TROUBLE, TROUBLES, troubleEvery, troubleNeeds } from '../data/care.js';
import { FULL_SIZE, START_SIZE } from '../data/levels.js';
import { createRng } from '../core/rng.js';
import { landSize } from '../world/grid.js';
import { earn } from './levels.js';
import { die } from './needs.js';
import { countPopulation } from './organism.js';
import { forceWeather, seasonOf } from './weather.js';

// How many of a kind this land carries well: [least, most].
export function rangeOf(world, id) {
  const { least, small, large } = RANGES[id];
  const grown = (landSize(world.levels) ** 2 - START_SIZE ** 2) / (FULL_SIZE ** 2 - START_SIZE ** 2);
  return [least, Math.round(small + (large - small) * Math.sqrt(grown))];
}

// 'few', 'many' or 'well'.
export function stateOf(world, id, count) {
  const [least, most] = rangeOf(world, id);
  return count < least ? 'few' : count > most ? 'many' : 'well';
}

const say = (world, type, id = null) => { world.levels.care.news = { type, id, day: world.clock.day }; };

function loseHeart(world, type, id) {
  const { levels } = world, { care } = levels;
  care.hearts -= 1;
  say(world, type, id);
  if (care.hearts > 0) return;
  // The land goes on as it is, but the goal starts again.
  levels.progress = 0;
  care.hearts = HEARTS;
  care.points = Math.floor(care.points / 2);
  care.trouble = null;
  care.next = world.clock.day + TROUBLE.FIRST;
  say(world, 'lost', id);
}

// A share of a kind dies, but a pair is always left.
function strike(ctx, id, share, cause) {
  const kin = ctx.world.organisms.filter((o) => o.alive && o.speciesId === id);
  const dying = Math.min(Math.round(kin.length * share), kin.length - 2);
  for (let i = 0; i < dying; i++) die(ctx, kin.splice(ctx.rng.int(0, kin.length - 1), 1)[0], cause);
}

function watchNumbers(ctx) {
  const { world } = ctx, { levels } = world, { care } = levels;
  const counts = countPopulation(world);
  for (const id of [...care.homes]) {
    if (!counts[id]) {
      care.homes = care.homes.filter((home) => home !== id);
      delete care.strain[id];
      if (!care.lost.includes(id)) care.lost.push(id);
      if (!levels.ready) loseHeart(world, 'gone', id);
      continue;
    }
    const state = stateOf(world, id, counts[id]);
    care.strain[id] = state === 'well' ? 0 : (care.strain[id] ?? 0) + 1;
    if (state !== 'many' || care.strain[id] < STRAIN.SICK) continue;
    care.strain[id] = 0;
    strike(ctx, id, STRAIN.DIE, 'sick');
    // The first level only shows how it works.
    if (levels.number > 1 && !levels.ready) loseHeart(world, 'sick', id);
    else say(world, 'sick', id);
  }
}

function watchTrouble(ctx) {
  const { world, rng } = ctx, { levels, clock } = world, { care } = levels;
  if (care.calm && clock.day >= care.calm) {
    care.calm = 0;
    forceWeather(world, null);
  }
  if (levels.number < TROUBLE.FROM_LEVEL || levels.ready) return;
  if (!care.trouble) {
    if (clock.day < care.next) return;
    const day = clock.day + TROUBLE.WARNING, season = seasonOf(day, world).id;
    const types = Object.keys(TROUBLES).filter((type) => TROUBLES[type].seasons.includes(season) && OPENS[TROUBLES[type].work] <= levels.number);
    if (!types.length) return;
    const type = types[rng.int(0, types.length - 1)];
    care.trouble = { type, day, done: 0, need: troubleNeeds(type, levels.number) };
    return;
  }
  if (clock.day < care.trouble.day) return;
  const { type, done, need } = care.trouble, { weather, lasts, hurts, share, cause } = TROUBLES[type];
  care.trouble = null;
  care.next = clock.day + troubleEvery(levels.number);
  if (weather) {
    forceWeather(world, weather);
    care.calm = clock.day + lasts;
  }
  if (done >= need) {
    earn(world, TROUBLE.REWARD);
    say(world, 'passed', type);
    return;
  }
  for (const id of hurts) if (care.homes.includes(id)) strike(ctx, id, share, cause);
  loseHeart(world, 'hurt', type);
}

function watchResearch(world) {
  const { levels: { care }, clock } = world;
  if (!care.research || clock.day < care.research.day) return;
  const { id } = care.research;
  care.lost = care.lost.filter((other) => other !== id);
  care.research = null;
  say(world, 'found', id);
}

// Starts to study a kind that has died out. Returns null, or why nothing happened.
export function startResearch(world, id) {
  const { care } = world.levels;
  if (!care.lost.includes(id)) return 'There is nothing to research here.';
  if (care.research) return 'One kind can be researched at a time.';
  if (care.points < RESEARCH.COST) return `Research costs ${RESEARCH.COST} points. You have ${care.points}.`;
  care.points -= RESEARCH.COST;
  care.research = { id, day: world.clock.day + RESEARCH.DAYS };
  return null;
}

// Once a day: whether every kind is within its range, and what trouble is on the way.
export function manage(ctx) {
  if (!ctx.world.levels?.care || ctx.world.clock.hour !== 0) return;
  watchResearch(ctx.world);
  watchNumbers(ctx);
  watchTrouble(ctx);
}

// Sends some of a kind to another forest. Returns null, or why nothing happened.
export function moveAway(world, id) {
  const { care } = world.levels, { away } = RANGES[id];
  const kin = world.organisms.filter((o) => o.alive && o.speciesId === id);
  if (care.points < STRAIN.MOVE_COST) return `This costs ${STRAIN.MOVE_COST} points. You have ${care.points}.`;
  if (kin.length - away < rangeOf(world, id)[0]) return 'That would leave too few of them.';
  const rng = createRng(world.rngState);
  const leaving = new Set();
  for (let i = 0; i < away; i++) {
    // As many of each sex as possible.
    const left = kin.filter((o) => !leaving.has(o)), sex = left.filter((o) => (o.sex === 'male') === (i % 2 === 0));
    const from = sex.length ? sex : left;
    leaving.add(from[rng.int(0, from.length - 1)]);
  }
  world.rngState = rng.state;
  world.organisms = world.organisms.filter((o) => !leaving.has(o));
  care.points -= STRAIN.MOVE_COST;
  if (stateOf(world, id, kin.length - away) === 'well') care.strain[id] = 0;
  return null;
}
