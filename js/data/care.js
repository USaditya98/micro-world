// In levels the player looks after the land with care points.
// START: points at the beginning. DAILY: earned each day, plus THRIVING for each kind of
// animal within its range. GOAL: earned by reaching a goal. MOST: no more can be kept.
export const CARE = { START: 12, DAILY: 1, THRIVING: 1, GOAL: 10, MOST: 99 };

// What each group of animals costs. How many come is set by arrivals in levels.js.
export const SPECIES_COST = { rabbit: 6, deer: 10, owl: 12, fox: 16, squirrel: 14, duck: 16, goat: 22, wolf: 28 };

// again: stays chosen, to do several in a row. one, many: what goals call it.
export const WORKS = {
  tree: { name: 'Any tree', picture: '🌳', cost: 2, again: true, one: 'tree', many: 'trees', verb: 'Plant', hint: 'Click soil to plant a tree that suits the ground.' },
  grass: { name: 'Grass', picture: '🌱', cost: 3, again: true, one: 'patch of grass', many: 'patches of grass', verb: 'Sow', hint: 'Click soil to sow a patch of grass.' },
  water: { name: 'Water', picture: '🚿', cost: 3, again: true, one: 'watering', many: 'waterings', verb: 'Do', hint: 'Click dry land to water it.' },
  hay: { name: 'Hay', picture: '🌾', cost: 3, again: true, one: 'load of hay', many: 'loads of hay', verb: 'Leave', hint: 'Click near plant eaters to leave them hay.' },
  pond: { name: 'Pond', picture: '💧', cost: 15, one: 'pond', many: 'ponds', verb: 'Dig', hint: 'Click low, open land to dig a pond.' },
};

// Tree species in the shop. hint: the ground each does best on.
export const TREE_COST = { birch: 2, pine: 2, alder: 2, larch: 2, oak: 3, willow: 3, maple: 3 };
export const TREE_HINTS = {
  birch: 'Birches grow fast in open, sunny places.',
  pine: 'Pines do well on dry or poor ground.',
  alder: 'Alders like wet ground, even poor soil.',
  larch: 'Larches do well on dry, high ground.',
  oak: 'Oaks grow slowly and live long on rich, damp soil.',
  willow: 'Willows love wet ground beside water.',
  maple: 'Maples want rich soil, and bear some shade.',
};

// The level at which works and tree species open in the shop. Animals open by levels.js.
export const OPENS = { tree: 1, birch: 1, grass: 2, water: 2, pine: 2, hay: 3, alder: 3, oak: 4, willow: 5, pond: 6, maple: 7, larch: 8 };

// A kind that has died out must be studied for some DAYS before it can be brought back.
export const RESEARCH = { COST: 8, DAYS: 5 };

// Each piece of land costs more than the last.
export const landCost = (grown) => 10 + grown * 5;

// How many of each kind the land can carry well: at least, and at most on the smallest and
// the largest land. away: how many leave when some are moved to another forest.
export const RANGES = {
  rabbit: { least: 10, small: 40, large: 100, away: 12 },
  deer: { least: 3, small: 10, large: 18, away: 4 },
  owl: { least: 2, small: 5, large: 6, away: 2 },
  fox: { least: 2, small: 6, large: 8, away: 2 },
  squirrel: { least: 5, small: 22, large: 34, away: 8 },
  duck: { least: 4, small: 16, large: 24, away: 6 },
  goat: { least: 3, small: 12, large: 17, away: 4 },
  wolf: { least: 2, small: 5, large: 5, away: 2 },
};

// Days. PAUSE: out of its range this long, a kind holds up the goal. SICK: crowded this long, it falls ill.
export const STRAIN = { PAUSE: 2, SICK: 6, DIE: 0.45, MOVE_COST: 4 };

// Trouble is announced WARNING days ahead, and needs a work done often enough by then.
// season: when it can come. hurts: who suffers if not, and which share of them dies.
export const TROUBLE = { FROM_LEVEL: 2, FIRST: 5, WARNING: 3, REWARD: 6 };
export const TROUBLES = {
  dry: { name: 'Dry spell', picture: '🏜️', work: 'water', seasons: ['spring', 'summer', 'autumn'], more: 0, weather: 'drought', lasts: 3, hurts: ['rabbit', 'deer', 'duck', 'goat'], share: 0.35, cause: 'thirst' },
  storm: { name: 'Great storm', picture: '⛈️', work: 'tree', seasons: ['spring', 'summer', 'autumn'], more: 2, weather: 'storm', lasts: 1, hurts: ['owl', 'squirrel', 'deer', 'duck'], share: 0.35, cause: 'storm' },
  cold: { name: 'Bitter cold', picture: '🥶', work: 'hay', seasons: ['winter'], more: 0, weather: null, lasts: 2, hurts: ['rabbit', 'deer', 'squirrel', 'duck', 'goat'], share: 0.35, cause: 'cold' },
};
export const troubleNeeds = (type, level) => 2 + Math.floor(level / 2) + TROUBLES[type].more;
export const troubleEvery = (level) => Math.max(5, 10 - Math.floor(level / 2));
export const HEARTS = 3;
