import { felt } from '../data/biomes.js';
import { CLIMATE } from '../data/climate.js';
import { SOIL } from '../data/soil.js';
import { BODY, SPECIES } from '../data/species.js';
import { HEREDITY } from '../data/traits.js';
import { LIFE } from '../data/nests.js';
import { natureOf } from './traits.js';
import { exposure } from './nests.js';
import { isAdult } from './organism.js';
import { bodyOf, dropWaste } from './soil.js';

export const clamp = (v) => Math.min(100, Math.max(0, v));

export function die(ctx, animal, cause) {
  animal.alive = false;
  animal.state = 'dead';
  animal.cause = cause;
  animal.remains = bodyOf(animal) * (cause in SPECIES ? SOIL.leftovers : 1);
  animal.path = [];
  ctx.record('death', animal, { cause });
}

export function updateNeeds(ctx, animal) {
  const species = SPECIES[animal.speciesId];
  const effort = animal.state === 'rest' || animal.state === 'sleep' ? 0.5 : 1;
  const nature = natureOf(animal);
  const { temperature } = ctx.world.weather;
  const heat = (felt(ctx.world) > CLIMATE.hotAbove ? CLIMATE.hotThirst : 1) * (temperature > HEREDITY.hot ? nature.hotThirst : 1);
  const appetite = (1 + (nature.size - 0.5) * 2 * HEREDITY.appetite) * (temperature < HEREDITY.cold ? nature.coldHunger : 1);
  animal.age += 1;
  if (animal.breedingRest > 0) animal.breedingRest -= 1;
  const before = animal.hunger;
  animal.hunger = clamp(animal.hunger + species.hungerRate * effort * appetite);
  dropWaste(ctx.world, animal, animal.hunger - before);
  animal.thirst = clamp(animal.thirst + species.thirstRate * effort * heat);

  const { harm } = nature;
  if (animal.hunger >= 100) animal.health = clamp(animal.health - BODY.starveDamage * harm);
  if (animal.thirst >= 100) animal.health = clamp(animal.health - BODY.thirstDamage * harm);
  const weather = exposure(ctx.world, animal);
  if (weather) animal.health = clamp(animal.health - Math.abs(weather) * LIFE.harm * harm * (weather > 0 ? nature.heat : nature.cold) * (isAdult(animal) ? 1 : 2));
  if (animal.health > 0 && animal.hunger < 70 && animal.thirst < 70) animal.health = clamp(animal.health + BODY.healRate);

  if (animal.health <= 0) die(ctx, animal, animal.thirst >= 100 ? 'thirst' : animal.hunger >= 100 ? 'hunger' : weather > 0 ? 'hot' : 'cold');
  else if (animal.age >= animal.lifespan) die(ctx, animal, 'age');
}
