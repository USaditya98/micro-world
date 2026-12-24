import { CLIMATE, SEASON_DAYS, SEASONS, WEATHER } from '../data/climate.js';
import { RAIN } from '../data/rain.js';

export const createWeather = () => ({
  type: 'sunny',
  hoursLeft: 24,
  // Set in God Mode: the weather stays as it is until released.
  forced: false,
  temperature: 14,
  water: 1,
  snow: 0,
  // How hard this spell of rain gets, how hard it falls now, and how wet it has
  // left leaves and stones.
  strength: 0,
  rain: 0,
  wet: 0,
});

export const seasonOf = (day) => SEASONS[Math.floor((day - 1) / SEASON_DAYS) % SEASONS.length];

const clamp = (v, max) => Math.min(max, Math.max(0, v));
const isWet = (type) => type === 'rain' || type === 'storm';
export const isSnowing = ({ type, temperature }) => isWet(type) && temperature < 1.5;
export function weatherName(weather) {
  if (isSnowing(weather)) return 'Snow';
  if (weather.type !== 'rain') return WEATHER[weather.type].name;
  return RAIN.spells.findLast((spell) => weather.strength >= spell.strength - 0.05)?.name ?? RAIN.spells[0].name;
}
// Too rough for birds to fly or animals to stay in the open.
export const isSevere = (weather) => isWet(weather.type) && weather.rain >= RAIN.severe;
// Hard rain comes with darker skies and stronger wind.
const byRain = (from, to, { type, strength }, usual) => (type === 'rain' ? from + (to - from) * strength : usual);
export const lightOf = (weather) => byRain(0.66, 0.38, weather, WEATHER[weather.type].light);
export const windOf = (weather) => byRain(0.34, 0.72, weather, WEATHER[weather.type].wind);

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

function spellStrength(rng) {
  let roll = rng.next() * RAIN.spells.reduce((sum, { chance }) => sum + chance, 0);
  for (const { strength, chance } of RAIN.spells) {
    roll -= chance;
    if (roll < 0) return strength;
  }
  return RAIN.usual;
}

function change(weather, type, rng) {
  weather.type = type;
  weather.strength = type === 'rain' ? spellStrength(rng) : type === 'storm' ? RAIN.storm : 0;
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
  weather.rain += (weather.strength - weather.rain) * RAIN.building;
  if (weather.rain < 0.01) weather.rain = 0;
  const sunshine = clamp(weather.temperature / 15, 2) * now.light;
  weather.wet = clamp(weather.wet + (freezing ? 0 : weather.rain * RAIN.wetting) - RAIN.drying * (0.25 + sunshine), 1);
  // Snow stores its water and gives it back as it melts.
  const melt = weather.temperature > 1.5 ? Math.min(weather.snow, 0.004 * weather.temperature) : 0;
  weather.snow = clamp(weather.snow - melt + (freezing ? 0.05 : 0), 1);
  const drying = clamp(weather.temperature / 15, 2);
  // The drier the ground, the slower it loses what is left.
  const gained = isWet(weather.type) ? (freezing ? 0 : weather.rain * RAIN.soaking) : now.water * drying * weather.water;
  weather.water = clamp(weather.water + gained + melt * 0.3, CLIMATE.maxWater);
}

export function forceWeather(world, type, strength = RAIN.usual) {
  const { weather } = world;
  weather.forced = type !== null;
  if (type) Object.assign(weather, { type, strength: type === 'rain' ? strength : type === 'storm' ? RAIN.storm : 0 });
  else weather.hoursLeft = 1;
}

// How well plants grow at a temperature, from 0 (frozen) to 1.
export function growingWarmth(temperature) {
  if (temperature <= -4) return 0;
  if (temperature < 14) return (temperature + 4) / 18;
  return Math.max(0.4, 1 - Math.max(0, temperature - 28) * 0.06);
}
