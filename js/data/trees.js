import { addNatives, NATIVE_TREES } from './natives.js';

// Balancing values for trees. Ages are in hours, and everything else that changes
// is worked out once a day for each tree.
const DAY = 24;

// matureDays: days of ideal weather needed to reach full size.
// light, water, soil: how much of each it needs to do well, from 0 to 1.
// seeds: chance of a seed on each day of its seed season. reach: how far seeds
// travel, in cells, and drift how much of that is with the wind.
// frailty: how hard storms are on it.
// fruit: how much more or less than usual ripens in each season, for trees that have
// a season of their own.
export const TREES = {
  oak: {
    id: 'oak', name: 'Oak', plural: 'Oaks', evergreen: false,
    lifespan: 420 * DAY, matureDays: 42, height: 3.6, shade: 1,
    light: 0.7, water: 0.65, soil: 0.6,
    seeds: 0.3, seedSeason: 'autumn', reach: 3, drift: 0, frailty: 0.7, leafFall: 0.0008,
  },
  pine: {
    id: 'pine', name: 'Pine', plural: 'Pines', evergreen: true,
    lifespan: 320 * DAY, matureDays: 30, height: 4.2, shade: 0.8,
    light: 0.8, water: 0.38, soil: 0.32,
    seeds: 0.3, seedSeason: 'autumn', reach: 4, drift: 0.4, frailty: 0.8, leafFall: 0.0002,
  },
  birch: {
    id: 'birch', name: 'Birch', plural: 'Birches', evergreen: false,
    lifespan: 170 * DAY, matureDays: 15, height: 3.9, shade: 0.55,
    light: 1, water: 0.58, soil: 0.45,
    seeds: 0.7, seedSeason: 'summer', reach: 6, drift: 0.7, frailty: 1.2, leafFall: 0.0006,
  },
  willow: {
    id: 'willow', name: 'Willow', plural: 'Willows', evergreen: false,
    lifespan: 220 * DAY, matureDays: 20, height: 3.2, shade: 0.9,
    light: 0.85, water: 0.8, soil: 0.42,
    seeds: 0.7, seedSeason: 'spring', reach: 5, drift: 0.5, frailty: 1, leafFall: 0.0007,
  },
  maple: {
    id: 'maple', name: 'Maple', plural: 'Maples', evergreen: false,
    lifespan: 340 * DAY, matureDays: 34, height: 3.7, shade: 1,
    light: 0.6, water: 0.58, soil: 0.62,
    seeds: 0.45, seedSeason: 'autumn', reach: 5, drift: 0.6, frailty: 0.8, leafFall: 0.0008,
  },
  larch: {
    id: 'larch', name: 'Larch', plural: 'Larches', evergreen: false,
    lifespan: 300 * DAY, matureDays: 26, height: 4.3, shade: 0.55,
    light: 0.95, water: 0.36, soil: 0.25,
    seeds: 0.4, seedSeason: 'autumn', reach: 5, drift: 0.6, frailty: 0.6, leafFall: 0.0003,
  },
  alder: {
    id: 'alder', name: 'Alder', plural: 'Alders', evergreen: false,
    lifespan: 160 * DAY, matureDays: 14, height: 3.4, shade: 0.75,
    light: 0.75, water: 0.78, soil: 0.3,
    seeds: 0.6, seedSeason: 'autumn', reach: 5, drift: 0.4, frailty: 0.9, leafFall: 0.0008,
  },
};

addNatives(TREES, NATIVE_TREES);

export const FOREST = {
  // Growth at which a sapling counts as young, and a young tree as mature.
  young: 0.25,
  mature: 0.75,
  // A tree is old for this last part of its life.
  oldFrom: 0.8,
  // Animals can walk past anything smaller than a young tree.
  blocks: 0.25,
  // Big enough for a bird to sleep and nest in, and for animals to shelter under.
  shelter: 0.5,

  // Share of the gap to its natural health that a tree closes in a day.
  decline: 0.13,
  recovery: 0.09,
  // Below this, a tree may die on any day.
  dying: 26,
  dyingChance: 0.16,
  // Health lost for each hour of storm, at full height.
  stormDamage: 1.1,
  // Share of its limbs that a tree loses for each point of that damage, and how much
  // grows back on a good day.
  breaking: 0.022,
  regrowth: 0.03,
  // Chance on a stormy day that a weak or old tree is blown over.
  blownDown: 0.05,
  // Chance in each hour of storm that lightning strikes a tall tree, in a forest with at
  // least this many of them. With fewer there is less to hit.
  struck: 0.035,
  strikeForest: 120,
  weak: 45,

  // Disease starts by itself, more often in weak trees, and spreads to trees of
  // the same kind that touch.
  disease: 0.0016,
  weakDisease: 0.012,
  contagion: 0.09,
  diseaseStart: 0.18,
  diseaseGrowth: 0.085,
  resistance: 0.105,

  // Nutrients in the wood of a full-grown tree, drawn from the soil around it and
  // given back as it rots.
  wood: 0.5,
  // Share of a dead tree that crumbles each day, faster where fungi are busy.
  decay: 0.075,
  // It falls over once this much is left, and is gone at the second.
  falls: 0.55,
  gone: 0.12,

  // Days of mild weather before a seed sprouts, and the share eaten each day.
  sproutDays: 5,
  seedLoss: 0.05,
  // A seed only settles where conditions reach this, from 0 to 1.
  seedNeeds: 0.5,
  // Most of the soil that trees may cover. The rest stays open for grazing.
  mostCover: 0.24,

  // Nuts and cones on a grown tree run from 0 to 1. This much ripens in a day.
  nuts: { spring: 0.1, summer: 0.14, autumn: 0.3, winter: 0.06 },

  // Water taken from a spot by each full tree beside it.
  thirst: 0.045,
};

// How much light a tree of full height takes from cells at each distance.
export const SHADE = [[1, 0, 0.17], [1, 1, 0.12], [2, 0, 0.07], [2, 1, 0.045], [2, 2, 0.025]];

// The way the wind blows. Seeds, leaves and branches all follow it.
export const WIND = { x: 0.86, y: 0.51 };
