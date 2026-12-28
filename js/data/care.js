// In levels the player looks after the land with care points.
// START: points at the beginning. DAILY: earned each day, plus THRIVING for each kind of
// animal with at least ENOUGH living. GOAL: earned by reaching a goal. MOST: no more can be kept.
export const CARE = { START: 12, DAILY: 1, THRIVING: 1, ENOUGH: 4, GOAL: 10, MOST: 99 };

// What each group of animals costs. How many come is set by arrivals in levels.js.
export const SPECIES_COST = { rabbit: 6, deer: 10, owl: 12, fox: 16, squirrel: 14, duck: 16, goat: 22, wolf: 28 };

// again: stays chosen, to do several in a row. one, many: what goals call it.
export const WORKS = {
  tree: { name: 'Tree', picture: '🌳', cost: 2, again: true, one: 'tree', many: 'trees', verb: 'Plant', hint: 'Click soil to plant a tree that suits the ground.' },
  grass: { name: 'Grass', picture: '🌱', cost: 3, again: true, one: 'patch of grass', many: 'patches of grass', verb: 'Sow', hint: 'Click soil to sow a patch of grass.' },
  pond: { name: 'Pond', picture: '💧', cost: 15, one: 'pond', many: 'ponds', verb: 'Dig', hint: 'Click low, open land to dig a pond.' },
};

// Each piece of land costs more than the last.
export const landCost = (grown) => 10 + grown * 5;
