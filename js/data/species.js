// Balancing values, not biology. Rates are per tick (one simulated hour), ages
// and durations are in hours, and distances are in cells.
const DAY = 24;

export const SPECIES = {
  rabbit: {
    id: 'rabbit',
    name: 'Rabbit',
    plural: 'Rabbits',
    diet: { grass: true, prey: [] },
    startCount: 30,
    maxPopulation: 140,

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
    crowdLimit: 5,
    // Average grass needed on the land around a pair before they breed.
    pastureRadius: 3,
    pasture: 0.3,
    gestation: 3 * DAY,
    litter: [2, 4],
    breedingRest: 4 * DAY,
  },
  fox: {
    id: 'fox',
    name: 'Fox',
    plural: 'Foxes',
    diet: { grass: false, prey: ['rabbit'] },
    startCount: 4,
    maxPopulation: 10,

    lifespan: 60 * DAY,
    maturity: 10 * DAY,

    speed: 2,
    huntSpeed: 4,
    perception: 7,
    threatRadius: 0,

    hungerRate: 0.8,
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
    crowdLimit: 3,
    // Breeds only while there is at least this much prey for each predator.
    preyPerPredator: 13,
    gestation: 6 * DAY,
    litter: [1, 3],
    breedingRest: 15 * DAY,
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
  growth: 0.06,
  // A grazed cell keeps its roots, so it can always recover.
  roots: 0.04,
  edibleAt: 0.3,
  // Rabbits in grass this tall are only noticed from half as far away.
  coverAt: 0.45,
};
