import { INSTINCTS } from '../data/instincts.js';
import { SPECIES } from '../data/species.js';
import { WALKER } from '../data/walker.js';
import { distance } from '../world/grid.js';
import { flee } from './hunting.js';
import { isInside, takeCover } from './nests.js';
import { natureOf } from './traits.js';

// Puts a person in the world, or takes them out again. pace: 0 standing, 1 walking, 2 running.
// Nobody is ever saved with a world, so the property hides from whatever copies it.
export function setWalker(world, walker) {
  if (walker) Object.defineProperty(world, 'walker', { value: walker, configurable: true, writable: true, enumerable: false });
  else delete world.walker;
}

const needy = (animal) => Math.max(animal.hunger, animal.thirst) >= INSTINCTS.needy;

// How close the person may come before this animal runs. Need makes animals brave.
export function scaredFrom(world, animal) {
  if (needy(animal)) return 0;
  const asleep = animal.state === 'sleep' || animal.state === 'rest';
  const bold = (SPECIES[animal.speciesId].body ?? 1) >= WALKER.boldFrom ? WALKER.bold : 0;
  return Math.max(1, WALKER.scares[world.walker.pace] + natureOf(animal).alarm - bold - (asleep ? 2 : 0));
}

// Returns true when the animal spent its hour on the person.
export function heedWalker(ctx, animal) {
  const { world } = ctx, { walker } = world;
  if (!walker || isInside(world, animal)) return false;
  const far = distance(walker, animal), scared = scaredFrom(world, animal);
  if (far <= scared) {
    if (!takeCover(ctx, animal, walker)) flee(ctx, animal, walker);
    return true;
  }
  // Someone who stands still is soon forgotten, so they can watch.
  if (!scared || !walker.pace || far > scared + WALKER.watches || ['sleep', 'rest', 'hide', 'drink', 'eat_snow'].includes(animal.state)) return false;
  animal.state = 'alert';
  animal.path = [];
  return true;
}
