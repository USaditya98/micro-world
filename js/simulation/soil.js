import { felt } from '../data/biomes.js';
import { CLIMATE } from '../data/climate.js';
import { SOIL } from '../data/soil.js';
import { SPECIES } from '../data/species.js';
import { cellAt, groundOf, isLand } from '../world/grid.js';
import { richness } from './ground.js';

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

// Nutrients held in an animal's body. The young are smaller.
export function bodyOf({ speciesId, age }) {
  const { body, maturity } = SPECIES[speciesId];
  return body * (0.3 + 0.7 * Math.min(1, age / maturity));
}

// Droppings return most of the food an animal has just used up.
export function dropWaste(world, animal, hungerUsed) {
  const { diet, hungerPerGrass, hungerPerPrey, hungerPerNut, hungerPerWeed } = SPECIES[animal.speciesId];
  const eaten = diet.prey.length
    ? (hungerUsed / hungerPerPrey) * SPECIES.rabbit.body * (1 - SOIL.leftovers)
    : (hungerUsed / ((diet.insects && !diet.nuts ? null : hungerPerNut) ?? hungerPerWeed ?? hungerPerGrass)) * SOIL.uptake;
  const cell = cellAt(world, animal.x, animal.y);
  if (cell) cell.litter += eaten * SOIL.droppings;
}

// How fast things rot: slow when cold or dry, never quite stopping.
function rotting(world, damp) {
  const { water } = world.weather;
  const warmth = clamp(felt(world) / 18, 0.25, 1.2);
  return warmth * clamp(0.25 + 0.75 * (damp ? Math.max(water, CLIMATE.dampWater) : water), 0.25, 1);
}

// Bodies crumble into dead matter on the ground, and disappear once little is left.
export function decomposeBodies(world) {
  for (const animal of world.organisms) {
    if (animal.alive) continue;
    animal.deadFor += 1;
    const cell = cellAt(world, animal.x, animal.y);
    const lost = animal.remains * SOIL.rot * rotting(world, false) * (1 + (cell?.fungi ?? 0));
    animal.remains -= lost;
    if (cell) cell.litter += lost;
    if (animal.remains > bodyOf(animal) * SOIL.bodyGone) continue;
    if (cell) cell.litter += animal.remains;
    animal.remains = 0;
  }
  world.organisms = world.organisms.filter((o) => o.alive || o.remains > 0);
}

// Decomposers grow on dead matter and turn it into nutrients.
export function updateSoil(world) {
  const { cells, size } = world;
  const pace = [rotting(world, false), rotting(world, true)], earth = world.ground?.earth;

  const { land, damp } = groundOf(world);
  for (let i = 0; i < cells.length; i++) {
    if (!land[i]) continue;
    const cell = cells[i];
    cell.nutrients += (cell.fertility * (!earth || earth[i] >= 1 ? 1 : richness(world, i)) - cell.nutrients) * SOIL.weathering;
    if (cell.litter < 0.0005 && cell.fungi < 0.001) continue;

    const speed = pace[damp[i]];
    const thriving = Math.min(1, cell.litter / SOIL.fungiFood);
    cell.fungi += (thriving - cell.fungi) * SOIL.fungiGrowth * speed;
    const freed = cell.litter * SOIL.decay * speed * (1 + SOIL.fungiBoost * cell.fungi);
    cell.litter -= freed;
    // In water, half of it feeds the weed and the rest seeps into the banks.
    if (cell.type === 'water') cell.algae = Math.min(1, cell.algae + freed);
    share(cells, size, i, cell.type === 'water' ? freed / 2 : freed);
  }
}

// Reused, because this runs for most of the map every hour.
const near = [];

// Fungal threads carry nutrients to the soil next to them as well.
function share(cells, size, i, amount) {
  const x = i % size;
  let count = 0;
  const take = (n) => { if (cells[n]?.type === 'soil') near[count++] = cells[n]; };
  take(i);
  if (x > 0) take(i - 1);
  if (x < size - 1) take(i + 1);
  take(i - size);
  take(i + size);
  for (let k = 0; k < count; k++) near[k].nutrients = Math.min(SOIL.maxNutrients, near[k].nutrients + amount / count);
}

// The health of all the soil on the player's land, from 0 to 1.
export function averageNutrients(world) {
  let sum = 0, count = 0;
  world.cells.forEach((cell, i) => {
    if (cell.type !== 'soil' || !isLand(world, i)) return;
    sum += Math.min(1, cell.nutrients);
    count += 1;
  });
  return count ? sum / count : 0;
}
