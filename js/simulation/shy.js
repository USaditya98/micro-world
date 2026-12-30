import { INSTINCTS } from '../data/instincts.js';
import { distance } from '../world/grid.js';
import { flee } from './hunting.js';
import { isInside, takeCover } from './nests.js';

// Animals keep away from the people of a village. Someone at work frightens them from further off
// than a hunter who creeps up on them, and great need makes them brave.
const FROM = 3, CREEPS = 1;

export const outdoors = ({ village }) => village.people.filter((one) => !one.inside);

export function heedVillagers(ctx, animal) {
  const { world } = ctx;
  ctx.outdoors ??= outdoors(world);
  if (!ctx.outdoors.length || Math.max(animal.hunger, animal.thirst) >= INSTINCTS.needy) return false;
  let near = null, least = Infinity;
  for (const one of ctx.outdoors) {
    const far = distance(one, animal);
    if (far < least && far <= (one.state === 'creep' || one.state === 'aim' ? CREEPS : FROM)) { near = one; least = far; }
  }
  if (!near || isInside(world, animal)) return false;
  if (!takeCover(ctx, animal, near)) flee(ctx, animal, near);
  return true;
}
