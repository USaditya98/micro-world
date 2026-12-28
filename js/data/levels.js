// The land starts as a square in the middle of the map. Each of ten expansions makes it
// this much longer on two sides that meet in a corner, until it fills the whole map.
export const START_SIZE = 20;
export const STEP = 8;
export const EXPANSIONS = 10;
export const FULL_SIZE = START_SIZE + STEP * EXPANSIONS;
export const CORNERS = { nw: [-1, -1], ne: [1, -1], se: [1, 1], sw: [-1, 1] };

// Worlds saved before that grow by whole pieces of a 3 by 3 board, over nine levels.
export const OLD_LEVELS = 9;
export const PIECE = 20;
export const BOARD = 3;
export const START_PIECE = 4;

const ALL = ['rabbit', 'deer', 'owl', 'fox', 'squirrel', 'duck', 'goat', 'wolf'];

// arrivals: how many of the newly unlocked species move in.
// goal.works: what the player has to do on top, with care points, during the level.
// goal.keep: the fewest of each species allowed, or the count starts again.
export const LEVELS = [
  { unlocks: 'rabbit', arrivals: 10, goal: { keep: { rabbit: 15 }, days: 10, works: { tree: 3 } } },
  { unlocks: 'deer', arrivals: 4, goal: { births: 'deer', count: 5, works: { grass: 3 } } },
  { unlocks: 'owl', arrivals: 2, goal: { keep: { rabbit: 1, deer: 1, owl: 1 }, days: 15, season: 'winter', works: { tree: 6 } } },
  { unlocks: 'fox', arrivals: 4, goal: { keep: { rabbit: 1, deer: 1, owl: 1, fox: 1 }, days: 20 } },
  { unlocks: 'squirrel', arrivals: 8, goal: { keep: { squirrel: 12 }, days: 10, works: { tree: 10 } } },
  { unlocks: 'duck', arrivals: 6, goal: { births: 'duck', count: 12, works: { pond: 1 } } },
  { unlocks: 'goat', arrivals: 6, goal: { births: 'goat', count: 5, works: { grass: 6 } } },
  { unlocks: 'wolf', arrivals: 3, goal: { keep: { deer: 1, goat: 1, fox: 1, wolf: 1 }, days: 20, works: { tree: 10 } } },
  { unlocks: null, arrivals: 0, goal: { keep: Object.fromEntries(ALL.map((id) => [id, 1])), days: 60, works: { pond: 2, tree: 10 } } },
  { unlocks: null, arrivals: 0, goal: { births: 'wolf', count: 6 } },
  // The land is whole, and has to hold together through a winter.
  { unlocks: null, arrivals: 0, goal: { keep: Object.fromEntries(ALL.map((id) => [id, 1])), days: 15, season: 'winter' } },
];
