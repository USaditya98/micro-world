import { addNatives, inNiches, NATIVE_FISH } from './natives.js';

// Fish are kept apart from land animals. Ages and durations are in hours.
// Waterweed feeds minnows and carp, and perch hunt minnows.
const DAY = 24;

export const FISH = {
  minnow: {
    id: 'minnow', name: 'Minnow', plural: 'Minnows',
    schools: true,
    // Water cells needed by each fish, and the smallest lake it lives in.
    space: 4, smallestLake: 8,
    lifespan: 45 * DAY, maturity: 7 * DAY, body: 0.03,
    speed: 2, fleeSpeed: 4,
    hungerRate: 1.8, hungerPerAlgae: 260, bite: 0.09,
    oxygen: 38, warmest: 31,
    brood: [4, 8], breedingRest: 5 * DAY,
  },
  carp: {
    id: 'carp', name: 'Carp', plural: 'Carp',
    space: 16, smallestLake: 20,
    lifespan: 120 * DAY, maturity: 16 * DAY, body: 0.25,
    speed: 1,
    hungerRate: 1.1, hungerPerAlgae: 130, bite: 0.14,
    // Carp put up with stale, warm water better than the others.
    oxygen: 24, warmest: 34,
    brood: [2, 4], breedingRest: 14 * DAY,
  },
  perch: {
    id: 'perch', name: 'Perch', plural: 'Perch',
    prey: 'minnow',
    // Breeds only while there are at least this many minnows for each perch.
    preyPerPredator: 8,
    space: 24, smallestLake: 36,
    lifespan: 90 * DAY, maturity: 14 * DAY, body: 0.15,
    speed: 2, huntSpeed: 4, sight: 7,
    hungerRate: 0.45, hungerPerPrey: 60, catchChance: 0.35,
    oxygen: 42, warmest: 31,
    brood: [2, 4], breedingRest: 12 * DAY,
  },
};

addNatives(FISH, NATIVE_FISH);
for (const group of Object.values(NATIVE_FISH)) for (const id of Object.keys(group)) if (FISH[id].prey) [FISH[id].prey] = inNiches(group, [FISH[id].prey]);

export const FISH_BODY = {
  hungryAt: 40,
  starveDamage: 2,
  // Health lost for each point of oxygen that is missing.
  gasping: 0.2,
  heatDamage: 2,
  healRate: 1.5,
  // Below this, fish slow down and need far less food.
  sluggishBelow: 8,
  sluggishHunger: 0.4,
  // How well thick weed hides prey, from 0 to 1.
  weedCover: 0.75,
  // Dead matter each fish adds to the water.
  waste: 0.0003,
  breedingTemperature: [9, 25],
  breedingChance: 0.4,
  // Even a small lake has room for a family.
  smallestFamily: 4,
  // Daily chance that a mate swims in from beyond the map to join a lone fish.
  arrivalChance: 0.12,
  // How long a dead fish floats before it breaks up.
  floats: 30,
};
