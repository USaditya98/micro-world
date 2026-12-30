// What can be painted over the land once, and then goes on by itself.
export const ZONES = {
  wood: { name: 'Woodland', colour: '#8ff5c0', note: 'Woodland zone: young trees are planted here until the wood is thick.' },
  meadow: { name: 'Meadow', colour: '#f2b731', note: 'Meadow zone: it stays open, and wildflowers spread.' },
  rest: { name: 'Rest area', colour: '#4aa3e8', note: 'Rest area: herds stay away until you clear it, so grass and soil recover.' },
};

export const TENDING = {
  // Once a day, in the morning.
  hour: 7,
  // One young tree for so many squares of woodland each day, up to this share of them with trees.
  squares: 30,
  dense: 0.4,
  // How far grown a young tree is when it is planted.
  growth: 0.16,
  // Trees smaller than this are taken out of a meadow, as many a day as one for so many squares.
  clears: 0.3,
  mows: 20,
  // Flowers sown each day, one patch for so many squares.
  sows: 50,
  flowers: 0.35,
  // Herds go into a rest area only when they are this hungry.
  starving: 85,
};
