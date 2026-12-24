// Levels start on one piece of a 3 by 3 board and add a piece each time.
export const PIECE = 20;
export const BOARD = 3;
export const START_PIECE = 4;

const ALL = ['rabbit', 'deer', 'owl', 'fox', 'squirrel', 'duck', 'goat', 'wolf'];

// arrivals: how many of the newly unlocked species move in.
// goal.keep: the fewest of each species allowed, or the count starts again.
export const LEVELS = [
  { unlocks: 'rabbit', arrivals: 10, goal: { keep: { rabbit: 15 }, days: 10 } },
  { unlocks: 'deer', arrivals: 4, goal: { births: 'deer', count: 5 } },
  { unlocks: 'owl', arrivals: 2, goal: { keep: { rabbit: 1, deer: 1, owl: 1 }, days: 15, season: 'winter' } },
  { unlocks: 'fox', arrivals: 4, goal: { keep: { rabbit: 1, deer: 1, owl: 1, fox: 1 }, days: 20 } },
  { unlocks: 'squirrel', arrivals: 8, goal: { keep: { squirrel: 12 }, days: 10 } },
  { unlocks: 'duck', arrivals: 6, goal: { births: 'duck', count: 12 } },
  { unlocks: 'goat', arrivals: 6, goal: { births: 'goat', count: 5 } },
  { unlocks: 'wolf', arrivals: 3, goal: { keep: { deer: 1, goat: 1, fox: 1, wolf: 1 }, days: 20 } },
  // The last piece brings no new animal: the whole land has to hold together.
  { unlocks: null, arrivals: 0, goal: { keep: Object.fromEntries(ALL.map((id) => [id, 1])), days: 60 } },
];
