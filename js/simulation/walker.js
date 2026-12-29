import { INSTINCTS } from '../data/instincts.js';
import { MOTHERS, temperOf } from '../data/tempers.js';
import { SPECIES } from '../data/species.js';
import { WALKER } from '../data/walker.js';
import { distance } from '../world/grid.js';
import { flee } from './hunting.js';
import { runFrom } from './movement.js';
import { isInside, takeCover } from './nests.js';
import { isAdult } from './organism.js';
import { scentAt, smells } from '../core/field.js';
import { natureOf, stepsFor } from './traits.js';

// Puts a person in the world, or takes them out again. pace: 0 standing, 1 walking, 2 running,
// 3 crouching, 4 driving. drives: whether they sit in a car.
// Nobody is ever saved with a world, so the property hides from whatever copies it.
export function setWalker(world, walker) {
  if (walker) Object.defineProperty(world, 'walker', { value: walker, configurable: true, writable: true, enumerable: false });
  else delete world.walker;
}

// The young have not learned to stand their ground.
const SHY = { closer: 0 };
const temper = (animal) => (isAdult(animal) ? temperOf(animal.speciesId) : SHY);
const needy = (animal) => Math.max(animal.hunger, animal.thirst) >= INSTINCTS.needy;

// How close the person may come before this animal runs. Need makes animals brave.
export function scaredFrom(world, animal) {
  // Nobody, however hungry, stays where a car is.
  const least = world.walker.drives ? WALKER.carRoom : 1;
  if (needy(animal)) return world.walker.drives ? least : 0;
  const asleep = animal.state === 'sleep' || animal.state === 'rest';
  // Downwind of someone, those with a good nose know about them sooner.
  const scent = !asleep && smells(animal.speciesId) && scentAt(world, world.walker, animal) > 0.35 ? 1 : 0;
  return Math.max(least, WALKER.scares[world.walker.pace] + natureOf(animal).alarm + scent - temper(animal).closer - (asleep ? 2 : 0));
}

export const hasYoung = (world, animal) => animal.sex === 'female' && world.organisms.some((o) => o.alive && o.mother === animal.id && distance(o, animal) <= MOTHERS.within);
const BUSY = ['sleep', 'hide', 'drink', 'eat_snow'];

// What the animal does about the person: 'flee', 'leave', 'warn', 'stare', 'alert', or null for nothing.
export function reactionTo(world, animal) {
  const { walker } = world;
  if (!walker) return null;
  const far = distance(walker, animal);
  if (far > WALKER.minds || isInside(world, animal)) return null;
  const scared = scaredFrom(world, animal), { steady, giant, warns, from, stares, calm, closer } = temper(animal);
  if (far <= scared) return steady && (walker.pace !== 2 || (giant && !walker.drives)) ? 'leave' : 'flee';
  if (!scared || BUSY.includes(animal.state)) return null;
  // Someone who stands still is soon forgotten, so they can watch. Those that warned or stared calm down hour by hour.
  if (!walker.pace) return { warn: stares ? 'stare' : 'alert', stare: 'alert' }[animal.state] ?? null;
  const low = walker.pace === 3;
  if (warns && far <= scared + (low ? 1 : from) + (hasYoung(world, animal) ? MOTHERS.from : 0)) return 'warn';
  if (animal.state === 'rest' || far > scared + (calm ? 1 : closer + (low ? WALKER.watchesLow : WALKER.watches))) return null;
  return stares ? 'stare' : 'alert';
}

// Looking up, staring and warning take no time, so they do not wait for the next hour.
const HEEDS = { alert: 1, stare: 1, warn: 2 }, TAKEN = new Set(['flee', 'leave', 'hide', 'protect', 'startled']);
export function noticeWalker(world) {
  for (const animal of world.organisms) {
    if (!animal.alive || TAKEN.has(animal.state)) continue;
    const next = reactionTo(world, animal);
    if (!((HEEDS[next] ?? 0) > (HEEDS[animal.state] ?? 0))) continue;
    animal.state = next;
    animal.path = [];
  }
}

// Returns true when the animal spent its hour on the person.
export function heedWalker(ctx, animal) {
  const { world } = ctx, { walker } = world, reaction = reactionTo(world, animal);
  if (!reaction) return false;
  if (reaction === 'flee') {
    if (!takeCover(ctx, animal, walker)) flee(ctx, animal, walker);
    return true;
  }
  animal.state = reaction;
  animal.path = [];
  if (reaction !== 'leave') return true;
  const { x, y } = animal;
  runFrom(world, animal, walker, stepsFor(animal, SPECIES[animal.speciesId].speed));
  // With nowhere to go, it stands its ground.
  if (animal.x === x && animal.y === y) animal.state = temper(animal).warns ? 'warn' : 'alert';
  return true;
}
