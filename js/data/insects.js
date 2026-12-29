import { biomeOf } from './biomes.js';

// Wildflowers and insects. Insects are far too many to follow one by one, so each patch of
// land has a share of what could live there, from 0 to 1, for every group.
export const PATCH = 5;
// The land is gone over this often, in hours.
export const EVERY = 3;

// grow, fall: how fast a group gains and loses on a good or bad day. warmth: too cold to fly
// below this. arrive: how readily the first ones turn up. sips: how much a group pollinates.
export const GROUPS = {
  bees: { name: 'Bees', grow: 0.5, fall: 0.14, warmth: 9, arrive: 0.02, sips: 0.85 },
  butterflies: { name: 'Butterflies', grow: 0.42, fall: 0.16, warmth: 11, arrive: 0.02, sips: 0.35 },
  crawlers: { name: 'Beetles, ants and others', grow: 0.9, fall: 0.12, warmth: 5, arrive: 0.06, sips: 0 },
};
export const INSECT_LIFE = {
  // How many fly over to the next patch in a day, and how much of a loss cold weather is,
  // which most sleep through.
  roams: 0.12, asleep: 0.12,
  // What an animal takes from a patch in one meal, and the least that is worth looking for.
  meal: 0.02, worthIt: 0.06,
  // Days that it takes for visits to flowers to show in fruit and seeds.
  settles: 1.5,
};

export const FLOWERS = {
  // Spread in a day at best, and what fades away in the same time.
  spread: 0.16, fade: 0.016,
  // Seeds that the wind brings from elsewhere, and how much of the next square's reach over.
  blownIn: 0.003, next: 0.25,
  // Light and water that they need.
  light: 0.72, water: 0.4,
  // Without insects this much of the usual seed still sets.
  alone: 0.15,
  // Grass shorter than this has been grazed, and flowers with it. share is lost in a day.
  grazedBelow: 0.14, grazed: 0.07,
  // Lost on a day of storm or hail.
  beaten: 0.12,
};

// How much of the flowers is open in each season.
const USUAL = { spring: 1, summer: 0.8, autumn: 0.35, winter: 0 };
const BLOOMS = {
  ghats: { spring: 0.6, summer: 0.8, autumn: 1, winter: 0.45 },
  amazon: { spring: 0.9, summer: 0.8, autumn: 0.8, winter: 0.9 },
  savanna: { spring: 1, summer: 0.9, autumn: 0.4, winter: 0.2 },
  himalaya: { spring: 1, summer: 0.9, autumn: 0.3, winter: 0 },
  australia: { spring: 1, summer: 0.6, autumn: 0.5, winter: 0.6 },
  tundra: { spring: 0.6, summer: 1, autumn: 0.15, winter: 0 },
  desert: { spring: 1, summer: 0.25, autumn: 0.2, winter: 0.5 },
};
export const bloomsOf = (world) => BLOOMS[biomeOf(world).id] ?? USUAL;

// Where fireflies live, and how many are out in each season. together: the share that flashes in time.
export const FIREFLIES = {
  home: { spring: 0.35, summer: 1 },
  temperate: { spring: 0.25, summer: 0.8 },
  // Before and early in the monsoon.
  ghats: { spring: 1, summer: 0.8, autumn: 0.2, together: 0.85 },
  amazon: { spring: 0.6, summer: 0.6, autumn: 0.6, winter: 0.7 },
  savanna: { spring: 0.4, summer: 0.6 },
  australia: { spring: 0.6, summer: 0.3 },
  himalaya: { summer: 0.4 },
};

// Trees that set fruit and seed through insects. The others leave it to the wind.
export const VISITED = new Set([
  'willow', 'maple', 'nagkesar', 'wild_durian', 'pali', 'black_dammar', 'jamun', 'jackfruit', 'cluster_fig', 'kindal', 'ben_teak', 'teak', 'mango',
  'nilgiri_rhododendron', 'pongam', 'dipterocarp', 'umbrella_thorn', 'marula', 'sausage_tree', 'fever_tree', 'brazil_nut', 'rubber_tree', 'tree_rhododendron',
  'white_willow', 'red_gum', 'arctic_willow', 'twisted_acacia', 'ghaf', 'jujube', 'tamarisk',
]);
// What few and many visits make of the usual fruit.
export const FRUIT_SET = { least: 0.65, most: 1.2 };
