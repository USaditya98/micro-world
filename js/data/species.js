import { addNatives, inNiches, NATIVE_ANIMALS } from './natives.js';

// Balancing values, not biology. Rates are per tick (one simulated hour), ages
// and durations are in hours, and distances are in cells. body is the nutrients
// that a grown animal returns to the soil.
const DAY = 24;

export const SPECIES = {
  rabbit: {
    id: 'rabbit',
    name: 'Rabbit',
    plural: 'Rabbits',
    diet: { grass: true, prey: [] },
    startCount: 30,
    maxPopulation: 140,
    body: 0.25,

    lifespan: 40 * DAY,
    maturity: 5 * DAY,

    speed: 2,
    fleeSpeed: 3,
    perception: 40,
    threatRadius: 4,

    hungerRate: 2.5,
    hungryAt: 40,
    fullAt: 8,
    biteSize: 0.14,
    hungerPerGrass: 170,
    thirstRate: 1.8,
    thirstyAt: 45,

    energyPerStep: 1.1,
    energyRest: 9,
    tiredAt: 25,
    restedAt: 85,

    mateRadius: 12,
    // No breeding with this many of the same species within the radius.
    crowdRadius: 5,
    crowdLimit: 10,
    // Average grass needed on the land around a pair before they breed.
    pastureRadius: 3,
    pasture: 0.36,
    gestation: 3 * DAY,
    litter: [2, 5],
    breedingRest: 4 * DAY,
  },
  deer: {
    id: 'deer',
    name: 'Deer',
    plural: 'Deer',
    herds: true,
    diet: { grass: true, prey: [] },
    startCount: 9,
    maxPopulation: 26,
    body: 1.2,

    lifespan: 90 * DAY,
    maturity: 12 * DAY,

    speed: 2,
    fleeSpeed: 4,
    perception: 40,
    threatRadius: 5,

    hungerRate: 2.2,
    hungryAt: 40,
    fullAt: 8,
    biteSize: 0.24,
    hungerPerGrass: 90,
    thirstRate: 1.6,
    thirstyAt: 45,

    energyPerStep: 0.8,
    energyRest: 8,
    tiredAt: 25,
    restedAt: 85,

    mateRadius: 40,
    crowdRadius: 7,
    crowdLimit: 4,
    pastureRadius: 4,
    pasture: 0.3,
    gestation: 8 * DAY,
    litter: [1, 2],
    breedingRest: 12 * DAY,
  },
  fox: {
    id: 'fox',
    name: 'Fox',
    plural: 'Foxes',
    // Foxes take fawns, but a grown deer is too big for them.
    diet: { grass: false, prey: ['rabbit', 'squirrel', 'duck'], young: ['deer'] },
    startCount: 6,
    maxPopulation: 10,
    body: 0.6,

    lifespan: 60 * DAY,
    maturity: 10 * DAY,

    speed: 2,
    huntSpeed: 4,
    perception: 7,
    threatRadius: 0,

    hungerRate: 0.6,
    hungryAt: 45,
    fullAt: 8,
    catchChance: 0.3,
    hungerPerPrey: 75,
    thirstRate: 1.4,
    thirstyAt: 45,

    energyPerStep: 0.7,
    energyRest: 7,
    tiredAt: 25,
    restedAt: 90,

    mateRadius: 40,
    crowdRadius: 8,
    crowdLimit: 4,
    // Breeds only while there is at least this much prey for each predator.
    preyPerPredator: 18,
    gestation: 6 * DAY,
    litter: [1, 3],
    breedingRest: 15 * DAY,
  },
  owl: {
    id: 'owl',
    name: 'Owl',
    plural: 'Owls',
    diet: { grass: false, prey: ['rabbit'] },
    startCount: 5,
    maxPopulation: 8,
    body: 0.25,
    // Crosses water and trees, sleeps in a tree by day and hunts by night.
    flies: true,
    nocturnal: true,

    lifespan: 80 * DAY,
    maturity: 12 * DAY,

    speed: 3,
    huntSpeed: 5,
    perception: 9,
    threatRadius: 0,

    hungerRate: 0.4,
    hungryAt: 45,
    fullAt: 8,
    catchChance: 0.25,
    hungerPerPrey: 75,
    // Owls get their water from what they eat.
    thirstRate: 0,
    thirstyAt: 100,

    energyPerStep: 0.4,
    energyRest: 8,
    tiredAt: 25,
    restedAt: 90,

    mateRadius: 40,
    crowdRadius: 8,
    crowdLimit: 2,
    preyPerPredator: 14,
    gestation: 7 * DAY,
    litter: [1, 2],
    breedingRest: 18 * DAY,
  },
  squirrel: {
    id: 'squirrel',
    name: 'Squirrel',
    plural: 'Squirrels',
    // Nuts and cones from grown trees.
    diet: { nuts: true, prey: [] },
    startCount: 12,
    maxPopulation: 45,
    body: 0.15,
    // Up a trunk, only birds can reach it.
    escapesUp: true,
    startsNear: 'trees',

    lifespan: 50 * DAY,
    maturity: 7 * DAY,

    speed: 2,
    fleeSpeed: 4,
    perception: 24,
    threatRadius: 4,

    hungerRate: 2,
    hungryAt: 40,
    fullAt: 8,
    biteSize: 0.16,
    hungerPerNut: 130,
    thirstRate: 1.3,
    thirstyAt: 45,

    energyPerStep: 0.8,
    energyRest: 9,
    tiredAt: 25,
    restedAt: 85,

    mateRadius: 24,
    crowdRadius: 6,
    crowdLimit: 5,
    gestation: 5 * DAY,
    litter: [2, 4],
    breedingRest: 9 * DAY,
  },
  duck: {
    id: 'duck',
    name: 'Duck',
    plural: 'Ducks',
    // Waterweed, and grass when the water is frozen or bare.
    diet: { weed: true, prey: [] },
    startCount: 8,
    maxPopulation: 32,
    body: 0.25,
    // Flies, but lives on the water, where hunters on foot cannot follow.
    flies: true,
    swims: true,
    startsNear: 'water',

    lifespan: 65 * DAY,
    maturity: 9 * DAY,

    speed: 3,
    fleeSpeed: 5,
    perception: 30,
    threatRadius: 4,

    hungerRate: 1.8,
    hungryAt: 40,
    fullAt: 8,
    biteSize: 0.1,
    hungerPerWeed: 240,
    hungerPerGrass: 130,
    thirstRate: 0,
    thirstyAt: 100,

    energyPerStep: 0.5,
    energyRest: 9,
    tiredAt: 25,
    restedAt: 85,

    mateRadius: 40,
    crowdRadius: 5,
    crowdLimit: 5,
    gestation: 6 * DAY,
    litter: [3, 5],
    breedingRest: 16 * DAY,
  },
  goat: {
    id: 'goat',
    name: 'Mountain goat',
    plural: 'Goats',
    diet: { grass: true, prey: [] },
    startCount: 6,
    maxPopulation: 24,
    body: 0.9,
    // Walks over rock and cliffs that stop everything else.
    climbs: true,
    herds: true,
    startsNear: 'heights',

    lifespan: 85 * DAY,
    maturity: 11 * DAY,

    speed: 2,
    fleeSpeed: 4,
    perception: 40,
    threatRadius: 5,

    hungerRate: 1.7,
    hungryAt: 40,
    fullAt: 8,
    biteSize: 0.2,
    hungerPerGrass: 110,
    thirstRate: 1.3,
    thirstyAt: 45,

    energyPerStep: 0.7,
    energyRest: 8,
    tiredAt: 25,
    restedAt: 85,

    mateRadius: 40,
    crowdRadius: 7,
    crowdLimit: 5,
    pastureRadius: 4,
    pasture: 0.16,
    gestation: 8 * DAY,
    litter: [1, 2],
    breedingRest: 13 * DAY,
  },
  wolf: {
    id: 'wolf',
    name: 'Wolf',
    plural: 'Wolves',
    diet: { grass: false, prey: ['deer', 'goat', 'rabbit'] },
    startCount: 4,
    maxPopulation: 7,
    body: 1,

    lifespan: 75 * DAY,
    maturity: 12 * DAY,

    speed: 2,
    huntSpeed: 4,
    perception: 9,
    threatRadius: 0,

    hungerRate: 0.45,
    hungryAt: 50,
    fullAt: 8,
    catchChance: 0.2,
    hungerPerPrey: 85,
    thirstRate: 1.3,
    thirstyAt: 45,

    energyPerStep: 0.6,
    energyRest: 7,
    tiredAt: 25,
    restedAt: 90,

    mateRadius: 60,
    crowdRadius: 8,
    crowdLimit: 4,
    preyPerPredator: 20,
    gestation: 7 * DAY,
    litter: [2, 3],
    breedingRest: 20 * DAY,
  },
};

addNatives(SPECIES, NATIVE_ANIMALS);
// Hunters take whatever fills the niches of their own prey.
for (const group of Object.values(NATIVE_ANIMALS)) {
  for (const [id, { like, prey, young, diet: own }] of Object.entries(group)) {
    const { diet } = SPECIES[like];
    const usual = own ? [] : inNiches(group, diet.prey), little = young ?? (own || prey ? null : diet.young && inNiches(group, diet.young));
    SPECIES[id].diet = { ...(own ?? diet), prey: prey ?? usual, young: undefined, ...(little && { young: little }) };
    if (!little) delete SPECIES[id].diet.young;
  }
}

// The species of the forest that this one lives like, or 'giant'.
export const nicheOf = (id) => SPECIES[id].niche ?? id;
// Names the colour that stands for it in counts and graphs.
export const markOf = (id) => SPECIES[id]?.mark ?? SPECIES[id]?.niche ?? id;

// The heading that a species stands under in long lists.
export const kindOf = (id) => SPECIES[id].kind ?? (SPECIES[id].flies ? 'Birds' : 'Mammals');

// Shared rules for every animal.
export const BODY = {
  starveDamage: 4,
  thirstDamage: 6,
  healRate: 1,
  drinkPerHour: 45,
  // Energy regained in an hour of grazing or drinking, and from a kill.
  pauseEnergy: 6,
  mealEnergy: 25,
  // Too cold to raise young below this temperature.
  breedingWarmth: 5,
  breedingHealth: 70,
  breedingEnergy: 60,
  breedingHunger: 40,
};

// Frogs, bears and some birds pick insects from grass, dead leaves and tree trunks.
export const INSECTS = {
  // Hunger that an hour of searching stills, and the fallen leaves that hide enough of them.
  meal: 22, litterAt: 0.06,
  // Too cold for insects below this.
  warmth: 3,
};

export const GRASS = {
  id: 'grass',
  growth: 0.066,
  // A grazed cell keeps its roots, so it can always recover.
  roots: 0.04,
  edibleAt: 0.3,
  // Rabbits in grass this tall are only noticed from half as far away.
  coverAt: 0.4,
};
