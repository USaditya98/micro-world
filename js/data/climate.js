// Balancing values for weather and seasons. Rates are per hour.
export const SEASON_DAYS = 15;

// chances: how likely each kind of weather is to come next.
export const SEASONS = [
  { id: 'spring', name: 'Spring', temperature: 14, chances: { sunny: 40, cloudy: 28, rain: 27, storm: 5 } },
  { id: 'summer', name: 'Summer', temperature: 25, chances: { sunny: 50, cloudy: 18, rain: 17, storm: 8, drought: 4 } },
  { id: 'autumn', name: 'Autumn', temperature: 13, chances: { sunny: 30, cloudy: 32, rain: 30, storm: 8 } },
  { id: 'winter', name: 'Winter', temperature: 1, chances: { sunny: 35, cloudy: 35, rain: 30 } },
];

// light: share of sunlight reaching plants. water: change in ground water.
// wind: how hard it blows, from 0 to 1. For rain, all three depend on how hard it
// falls: see rain.js.
export const WEATHER = {
  sunny: { name: 'Sunny', hours: [12, 40], light: 1, water: -0.0035, warmth: 2, wind: 0.22 },
  cloudy: { name: 'Cloudy', hours: [8, 24], light: 0.65, water: -0.0015, warmth: -1, wind: 0.42 },
  rain: { name: 'Rain', hours: [6, 18], light: 0.5, water: 0, warmth: -3, wind: 0.55 },
  storm: { name: 'Storm', hours: [3, 8], light: 0.35, water: 0, warmth: -4, wind: 1 },
  drought: { name: 'Drought', hours: [48, 96], light: 1, water: -0.011, warmth: 7, wind: 0.15 },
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
