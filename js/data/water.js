// Balancing values for lakes and streams. Rates are per hour. The water level is
// measured from normal, in the same units as the height of the land.
export const WATER = {
  lowest: -0.24,
  highest: 0.04,
  // The shoreline moves in steps this big, because moving it is costly.
  step: 0.02,
  drought: 0.0022,
  evaporation: 0.0002,
  // Springs slowly bring the level back to normal.
  springs: 0.004,

  // Water warms and cools far more slowly than the air.
  warming: 0.02,
  coldest: 0.5,

  // Still water freezes in lasting cold. Ice runs from 0 to 1, and from bears on
  // it is thick enough to walk on. Streams stay open.
  freezesBelow: 3.5,
  freezing: 0.014,
  melting: 0.012,
  bears: 0.6,
  // Thinner than this, it breaks up again.
  breaks: 0.35,
  // Animals drink slowly through a hole in the ice, or eat snow.
  iceDrinking: 0.5,
  snowDrink: 14,
  snowDeep: 0.25,
  // Oxygen that thick ice keeps out, and light that it keeps from the weed.
  sealed: 14,
  dimmed: 0.6,

  algaeGrowth: 0.014,
  // Dead matter per cell that makes water completely murky.
  murkyAt: 0.12,
  // Fish per cell before they start using up the oxygen.
  roomy: 0.35,
};
