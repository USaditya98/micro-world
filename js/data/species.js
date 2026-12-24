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
    diet: { grass: true, prey: [] },
    startCount: 6,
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
    diet: { grass: false, prey: ['rabbit'], young: ['deer'] },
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
    preyPerPredator: 13,
    gestation: 6 * DAY,
    litter: [1, 3],
    breedingRest: 15 * DAY,
  },
  owl: {
    id: 'owl',
    name: 'Owl',
    plural: 'Owls',
    diet: { grass: false, prey: ['rabbit'] },
    startCount: 3,
    maxPopulation: 5,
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
};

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

export const GRASS = {
  id: 'grass',
  growth: 0.066,
  // A grazed cell keeps its roots, so it can always recover.
  roots: 0.04,
  edibleAt: 0.3,
  // Rabbits in grass this tall are only noticed from half as far away.
  coverAt: 0.4,
};
