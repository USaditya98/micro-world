import { CLIMATE, SEASON_DAYS, SEASONS, WEATHER } from '../data/climate.js';

export const createWeather = () => ({
  type: 'sunny',
  hoursLeft: 24,
  // Set in God Mode: the weather stays as it is until released.
  forced: false,
  temperature: 14,
  water: 1,
  snow: 0,
});

export const seasonOf = (day) => SEASONS[Math.floor((day - 1) / SEASON_DAYS) % SEASONS.length];

const clamp = (v, max) => Math.min(max, Math.max(0, v));
const isWet = (type) => type === 'rain' || type === 'storm';
export const isSnowing = ({ type, temperature }) => isWet(type) && temperature < 1.5;
export const weatherName = (weather) => (isSnowing(weather) ? 'Snow' : WEATHER[weather.type].name);

function chooseNext(season, current, rng) {
  // The same weather never simply repeats, so every change is a real one.
  const options = Object.entries(season.chances).filter(([type]) => type !== current);
  let roll = rng.next() * options.reduce((sum, [, chance]) => sum + chance, 0);
  for (const [type, chance] of options) {
    roll -= chance;
    if (roll < 0) return type;
  }
  return options[0][0];
}

function change(weather, type, rng) {
  weather.type = type;
  weather.hoursLeft = rng.int(...WEATHER[type].hours);
}

export function updateWeather(world, rng) {
  const { weather, clock } = world;
  const season = seasonOf(clock.day);
  if (!weather.forced) {
    weather.hoursLeft -= 1;
    // A drought cannot outlast the summer that caused it.
    const outOfSeason = !(weather.type in season.chances);
    if (weather.hoursLeft <= 0 || outOfSeason) change(weather, chooseNext(season, weather.type, rng), rng);
  }

  const now = WEATHER[weather.type];
  const warmest = 15;
  const daily = Math.cos(((clock.hour - warmest) / 12) * Math.PI) * CLIMATE.dailySwing;
  const target = season.temperature + now.warmth + daily;
  weather.temperature += (target - weather.temperature) * 0.15;

  const freezing = isSnowing(weather);
  // Snow stores its water and gives it back as it melts.
  const melt = weather.temperature > 1.5 ? Math.min(weather.snow, 0.004 * weather.temperature) : 0;
  weather.snow = clamp(weather.snow - melt + (freezing ? 0.05 : 0), 1);
  const drying = clamp(weather.temperature / 15, 2);
  // The drier the ground, the slower it loses what is left.
  const gained = now.water > 0 ? (freezing ? 0 : now.water) : now.water * drying * weather.water;
  weather.water = clamp(weather.water + gained + melt * 0.3, CLIMATE.maxWater);
}

export function forceWeather(world, type) {
  const { weather } = world;
  weather.forced = type !== null;
  if (type) weather.type = type;
  else weather.hoursLeft = 1;
}

// How well plants grow at a temperature, from 0 (frozen) to 1.
export function growingWarmth(temperature) {
  if (temperature <= -4) return 0;
  if (temperature < 14) return (temperature + 4) / 18;
  return Math.max(0.4, 1 - Math.max(0, temperature - 28) * 0.06);
}
