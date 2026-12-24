// Levels start on one piece of a 3 by 3 board and add a piece each time.
export const PIECE = 20;
export const BOARD = 3;
export const START_PIECE = 4;

// arrivals: how many of the newly unlocked species move in.
// goal.keep: the fewest of each species allowed, or the count starts again.
export const LEVELS = [
  { unlocks: 'rabbit', arrivals: 10, goal: { keep: { rabbit: 15 }, days: 10 } },
  { unlocks: 'deer', arrivals: 4, goal: { births: 'deer', count: 5 } },
  { unlocks: 'owl', arrivals: 2, goal: { keep: { rabbit: 1, deer: 1, owl: 1 }, days: 15, season: 'winter' } },
  { unlocks: 'fox', arrivals: 4, goal: { keep: { rabbit: 1, deer: 1, owl: 1, fox: 1 }, days: 60 } },
];
