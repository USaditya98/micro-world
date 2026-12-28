import { OLD_FROM, TRAITS } from '../data/traits.js';

// A number from 0 to 1 that belongs to one animal, and never changes.
export function ownNumber(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  // Mixed once more, or animals born one after another would be alike.
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

// The trait comes from the animal's id, so saves from before there were traits have them too.
const NONE = {};
const known = new Map();
export function traitOf({ id }) {
  let trait = known.get(id);
  if (trait) return trait;
  let roll = ownNumber(id);
  trait = Object.values(TRAITS).find(({ chance }) => { roll -= chance; return roll < 0; }) ?? NONE;
  if (known.size > 4000) known.clear();
  known.set(id, trait);
  return trait;
}

// Swift animals take one more step in some hours.
export const stepsFor = (animal, speed) => speed + ((traitOf(animal).extraStep ?? 0) > ownNumber(`${animal.id}${animal.age}`) ? 1 : 0);

// 0 until an animal is old, then up to 1 at the end of its life.
export const oldness = ({ age, lifespan }) => Math.min(1, Math.max(0, (age / lifespan - OLD_FROM) / (1 - OLD_FROM)));
