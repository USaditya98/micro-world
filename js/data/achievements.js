// Long-term goals. Each has three steps, for a medal of bronze, silver and gold. They count
// what the player does or cares for, and nothing that a world left alone would do by itself.
export const TIERS = ['bronze', 'silver', 'gold'];
export const TIER_NAMES = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };

// says: what to do for a step. counts: how progress is written, where it is not a plain number.
const km = (value, need) => `${value >= 10 || value === 0 ? Math.floor(value) : (Math.floor(value * 10) / 10).toFixed(1)} / ${need} km`;
const s = (n) => (n === 1 ? '' : 's');
export const GROUPS = [
  ['outside', 'On foot and by jeep'],
  ['care', 'Caring for the land'],
  ['life', 'One life at a time'],
];
export const GOALS = [
  { id: 'walk', group: 'outside', name: 'Long walks', icon: 'walk', steps: [2, 10, 42], says: (n) => `Walk ${n} km through your lands.`, counts: km },
  { id: 'drive', group: 'outside', name: 'On safari', icon: 'jeep', steps: [5, 25, 100], says: (n) => `Travel ${n} km in the jeep.`, counts: km },
  { id: 'photos', group: 'outside', name: 'Sharp eye', icon: 'camera', steps: [1, 10, 50], says: (n) => `Take ${n} photo${s(n)} worth three stars.` },
  { id: 'rare', group: 'outside', name: 'Rare company', icon: 'eye', steps: [3, 10, 25], says: (n) => `Photograph ${n} kinds of threatened animals.` },
  { id: 'seasons', group: 'outside', name: 'Round the year', icon: 'leaf', steps: [1, 8, 25], says: (n) => (n === 1 ? 'See one kind of animal in all four seasons.' : `See ${n} kinds of animals in all four seasons.`) },
  { id: 'lands', group: 'outside', name: 'World traveller', icon: 'globe', steps: [3, 6, 9], says: (n) => `Find five living things in each of ${n} lands.` },
  { id: 'own', group: 'care', name: 'A land of your own', icon: 'sprig', steps: [10, 30, 60], says: (n) => `Keep all eight animals alive in Free Play for ${n} days in a row.` },
  { id: 'levels', group: 'care', name: 'Caretaker', icon: 'peaks', steps: [3, 7, 11], says: (n) => `Complete level ${n}.` },
  { id: 'trouble', group: 'care', name: 'Ready in time', icon: 'cloud', steps: [1, 5, 15], says: (n) => `Get a Levels land ready for trouble ${n === 1 ? 'once' : `${n} times`}.` },
  { id: 'rescue', group: 'care', name: 'Back from the brink', icon: 'heart', steps: [1, 3, 6], says: (n) => `In Free Play or Levels, help a kind that is down to its last two recover${n === 1 ? '' : `, ${n} times`}.` },
  { id: 'lives', group: 'life', name: 'A whole life', icon: 'quill', steps: [1, 5, 15], says: (n) => (n === 1 ? 'Follow one animal until the end of its life.' : `Follow ${n} animals until the end of their lives.`) },
  { id: 'family', group: 'life', name: 'Family tree', icon: 'paw', steps: [4, 10, 25], says: (n) => `Follow an animal that has ${n} young and grandchildren.` },
  { id: 'old', group: 'life', name: 'Ripe old age', icon: 'clock', steps: [1, 3, 8], says: (n) => `Follow ${n === 1 ? 'an animal' : `${n} animals`} that die${n === 1 ? 's' : ''} of old age.` },
];

// The share of everything that lives in a land that has to be found for each medal.
export const FOUND = [1 / 3, 2 / 3, 1];
// So many finds make a land count as visited.
export const VISITED = 5;
// A kind with this few left is on the brink, and is safe again once it reaches SAFE, or most
// of its number where fewer of them can live.
export const BRINK = 2, SAFE = 8, SAFE_SHARE = 0.6;
// So many stories are kept.
export const STORIES = 60;
