// Balancing values for weather and seasons. Rates are per hour.
export const SEASON_DAYS = 15;

// chances: how likely each kind of weather is to come next.
export const SEASONS = [
  { id: 'spring', name: 'Spring', temperature: 14, chances: { sunny: 40, cloudy: 28, rain: 27, storm: 5 } },
  { id: 'summer', name: 'Summer', temperature: 25, chances: { sunny: 50, cloudy: 18, rain: 17, storm: 8, drought: 4 } },
  { id: 'autumn', name: 'Autumn', temperature: 13, chances: { sunny: 30, cloudy: 32, rain: 30, storm: 8 } },
  { id: 'winter', name: 'Winter', temperature: 1, chances: { sunny: 35, cloudy: 35, rain: 30 } },
];

// light: share of sunlight reaching plants once its clouds have gathered. water: change in ground water.
// wind: how hard it blows, from 0 to 1. For rain, all three depend on how hard it
// falls: see rain.js.
export const WEATHER = {
  sunny: { name: 'Sunny', hours: [12, 40], light: 1, water: -0.0035, warmth: 2, wind: 0.22 },
  cloudy: { name: 'Cloudy', hours: [8, 24], light: 0.65, water: -0.0015, warmth: -1, wind: 0.42 },
  rain: { name: 'Rain', hours: [6, 18], light: 0.5, water: 0, warmth: -3, wind: 0.55 },
  storm: { name: 'Storm', hours: [3, 8], light: 0.35, water: 0, warmth: -4, wind: 1 },
  drought: { name: 'Drought', hours: [48, 96], light: 1, water: -0.011, warmth: 7, wind: 0.15 },
};

// Cloud runs from 0, a clear sky, to 1, a closed dark one.
export const CLOUDS = {
  // What little there is in each kind of fine weather.
  fair: { sunny: 0.16, drought: 0.03 },
  // Up to here clouds take no light from plants. A closed sky leaves darkest.
  thin: 0.2,
  darkest: 0.35,
  // Share of the way to its next cover that the sky moves each hour.
  gathering: 0.3,
  // The next weather starts to show in the sky this many hours before it comes.
  signs: 5,
  // Rain needs this much cloud to begin, and falls freely once there is more.
  rainFrom: 0.32,
  rainFull: 0.52,
  // How much a closed sky evens out warm days and cold nights.
  blanket: 0.5,
};

export const CLIMATE = {
  // 1 is normal ground water, 0 is bone dry.
  maxWater: 1.25,
  // Ground this close to open water never dries out.
  dampRadius: 3,
  dampWater: 0.9,
  // Below this, grass away from water withers.
  witherBelow: 0.35,
  witherRate: 0.004,
  frostWitherRate: 0.0008,
  stormDamage: 0.012,
  // Warmest part of the day compared with the average.
  dailySwing: 5,
  hotAbove: 28,
  hotThirst: 1.2,
};
