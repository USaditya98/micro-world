// Balancing values for moisture in the air, fog and dew. Rates are per hour. None of
// this feeds back into plants, animals or the weather: it only follows them.
export const AIR = {
  // Humidity that the air of each season tends towards, from 0 to 1.
  usual: { spring: 0.78, summer: 0.68, autumn: 0.84, winter: 0.8 },
  // What the kind of weather adds to that.
  weather: { sunny: 0, cloudy: 0.04, rain: 0.14, storm: 0.12, hail: 0.12, snow: 0.1, blizzard: 0.08, fog: 0.2, windy: -0.04, heatwave: -0.15, drought: -0.3 },
  // Share of the way there that the air moves each hour: in still air, and more in wind.
  mixing: 0.035,
  blowing: 0.08,
  // How fast falling rain fills the air, and how fast wet land, water and leaves do.
  rain: 0.3,
  evaporation: 0.012,

  // On clear, still nights the ground gets this much colder than the air.
  groundCooling: 2.6,

  // Fog forms once the air at the ground is this damp, and is thickest at the second.
  fogFrom: 1.01,
  fogFull: 1.17,
  // Wind stronger than the first thins it, and than the second leaves none.
  fogWind: [0.34, 0.62],
  // Share of the way to what it should be that fog moves each hour.
  gathers: 0.32,
  clears: 0.45,

  // Mist rises from water this many degrees warmer than the air.
  mistFrom: 0.8,
  mistFull: 5,

  // Dew settles on leaves at night, and dries in the sun and the wind.
  dewFrom: 0.88,
  settles: 0.16,
  dries: 0.3,
  // Below this it is frost.
  frostBelow: 0.5,
};
