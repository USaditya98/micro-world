import { CLIMATE } from '../data/climate.js';
import { BODY, SPECIES } from '../data/species.js';

export const clamp = (v) => Math.min(100, Math.max(0, v));

export function die(ctx, animal, cause) {
  animal.alive = false;
  animal.state = 'dead';
  animal.cause = cause;
  animal.path = [];
  ctx.record('death', animal, { cause });
}

export function updateNeeds(ctx, animal) {
  const species = SPECIES[animal.speciesId];
  const effort = animal.state === 'rest' ? 0.5 : 1;
  const heat = ctx.world.weather.temperature > CLIMATE.hotAbove ? CLIMATE.hotThirst : 1;
  animal.age += 1;
  if (animal.breedingRest > 0) animal.breedingRest -= 1;
  animal.hunger = clamp(animal.hunger + species.hungerRate * effort);
  animal.thirst = clamp(animal.thirst + species.thirstRate * effort * heat);

  if (animal.hunger >= 100) animal.health = clamp(animal.health - BODY.starveDamage);
  if (animal.thirst >= 100) animal.health = clamp(animal.health - BODY.thirstDamage);
  if (animal.hunger < 70 && animal.thirst < 70) animal.health = clamp(animal.health + BODY.healRate);

  if (animal.health <= 0) die(ctx, animal, animal.thirst >= 100 ? 'thirst' : 'hunger');
  else if (animal.age >= animal.lifespan) die(ctx, animal, 'age');
}
