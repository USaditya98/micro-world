// Balancing values for rain and the water it leaves on the land. Rates are per
// hour. How hard it rains runs from 0 to 1.
export const RAIN = {
  // Each spell of rain is one of these. chance: how likely, out of 100.
  spells: [
    { name: 'Drizzle', strength: 0.2, chance: 22 },
    { name: 'Light rain', strength: 0.4, chance: 30 },
    { name: 'Rain', strength: 0.62, chance: 30 },
    { name: 'Heavy rain', strength: 0.88, chance: 18 },
  ],
  // What God Mode's plain Rain gives.
  usual: 0.62,
  storm: 1,
  // Share of the way to its full strength that a spell moves each hour.
  building: 0.45,

  // Water added to the ground, and to lakes, in an hour of the hardest rain.
  soaking: 0.036,
  filling: 0.0085,

  // From here on animals take cover and birds stay in their trees.
  severe: 0.75,

  // How fast surfaces get wet, and dry in mild sunshine.
  wetting: 0.9,
  drying: 0.16,

  // Water lying on the ground, from 0 to 1. Each hour of the hardest rain adds
  // pour, some sinks in, and the rest runs to the lowest square beside it.
  pour: 0.2,
  sinks: { soil: 0.21, sand: 0.3, rock: 0.12, water: 1 },
  // Share that moves on each hour: anywhere with a way down, and more when steep.
  runs: [0.5, 8],
  evaporation: 0.022,
  // Where at least this much lies, it can be seen as a puddle.
  puddle: 0.24,

  // Extra moisture held by one square, and the share that drains away.
  holds: 0.35,
  soaksUp: 1.6,
  drains: 0.018,
};
