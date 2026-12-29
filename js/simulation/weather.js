import { biomeOf } from '../data/biomes.js';
import { CLIMATE, CLOUDS, WEATHER } from '../data/climate.js';
import { seasonAt } from './calendar.js';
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
  // How cloudy it is now, and the weather that is on its way, once that is known.
  cloud: CLOUDS.fair.sunny,
  next: null,
});

// world tells where it is, as each biome has seasons of its own.
export function seasonOf(day, world) {
  const { seasons } = biomeOf(world);
  return seasons[seasonAt(world?.clock, day).index];
}

const clamp = (v, max) => Math.min(max, Math.max(0, v));
// Anything that falls from the sky.
export const isWet = (type) => type === 'rain' || Boolean(WEATHER[type].falls);
const isSnow = (type) => type === 'snow' || type === 'blizzard';
export const isSnowing = ({ type, temperature }) => isSnow(type) || (isWet(type) && type !== 'hail' && temperature < 1.5);
const strengthOf = (type, rain) => (type === 'rain' ? rain : WEATHER[type].falls ?? 0);
export function weatherName(weather) {
  if (isSnowing(weather) && weather.type !== 'blizzard') return 'Snow';
  if (weather.type !== 'rain') return WEATHER[weather.type].name;
  return RAIN.spells.findLast((spell) => weather.strength >= spell.strength - 0.05)?.name ?? RAIN.spells[0].name;
}
// Too rough for birds to fly or animals to stay in the open.
export const isSevere = (weather) => isWet(weather.type) && weather.rain >= RAIN.severe;
// Hard rain comes with darker skies and stronger wind.
const byRain = (from, to, { type, strength }, usual) => (type === 'rain' ? from + (to - from) * strength : usual);
// The cloud that belongs to a kind of weather.
function cloudFor(weather) {
  const light = byRain(0.66, 0.38, weather, WEATHER[weather.type].light);
  if (light >= 1) return CLOUDS.fair[weather.type];
  return CLOUDS.thin + ((1 - light) / (1 - CLOUDS.darkest)) * (1 - CLOUDS.thin);
}
// Saves from before there were clouds have the cloud of their weather.
export const cloudOf = (weather) => weather.cloud ?? cloudFor(weather);
// Sunlight that gets through the clouds.
export const lightOf = (weather) => 1 - clamp((cloudOf(weather) - CLOUDS.thin) / (1 - CLOUDS.thin), 1) * (1 - CLOUDS.darkest);
// How near the next weather is, from 0 to 1.
const nearing = (weather) => (weather.next ? clamp(1 - weather.hoursLeft / CLOUDS.signs, 1) : 0);
const isTowering = ({ type, strength }) => type === 'storm' || type === 'hail' || (type === 'rain' && strength > 0.75);

// The kinds of cloud in the sky, each from 0 to 1. Cirrus is the first sign of a
// change, cumulus heaps up on fine afternoons, stratus covers the sky, and
// cumulonimbus towers before and during storms and heavy rain.
export function cloudKinds(weather, hour) {
  const cloud = cloudOf(weather), near = nearing(weather);
  const wetNext = weather.next && isWet(weather.next.type) ? near : 0;
  const tower = Math.max(isTowering(weather) ? clamp((cloud - 0.25) / 0.4, 1) : 0, weather.next && isTowering(weather.next) ? near * 0.8 : 0);
  const afternoon = 0.65 + 0.35 * Math.cos(((hour - 14) / 12) * Math.PI);
  return {
    cirrus: weather.type === 'drought' || weather.type === 'heatwave' ? 0.25 : clamp(0.45 + wetNext * 0.5 - cloud * 0.7, 1),
    cumulus: clamp(clamp(cloud * 3.4, 1) * afternoon * (1 - clamp((cloud - 0.45) / 0.5, 1) * 0.6), 1),
    stratus: clamp((cloud - 0.32) / 0.35, 1) * (1 - tower * 0.35),
    cumulonimbus: tower,
  };
}
const NAMES = { cirrus: 'Cirrus', cumulus: 'Cumulus', stratus: 'Stratus', cumulonimbus: 'Cumulonimbus' };
export function cloudName(weather, hour) {
  if (cloudOf(weather) < 0.06) return 'Clear sky';
  const kinds = cloudKinds(weather, hour);
  if (kinds.cumulonimbus > 0.5) return NAMES.cumulonimbus;
  return NAMES[Object.keys(kinds).reduce((a, b) => (kinds[b] > kinds[a] ? b : a))];
}
export const windOf = (weather) => byRain(0.34, 0.72, weather, WEATHER[weather.type].wind);

// The same wind in kilometres an hour, a little different every hour, and its name on the
// Beaufort scale.
const BEAUFORT = [[2, 'Calm'], [6, 'Light air'], [12, 'Light breeze'], [20, 'Gentle breeze'], [29, 'Moderate breeze'], [39, 'Fresh breeze'], [50, 'Strong breeze'], [62, 'Near gale'], [75, 'Gale'], [Infinity, 'Strong gale']];
export function windSpeed({ weather, clock }) {
  const gust = Math.sin(clock.tick * 1.7) * 0.6 + Math.sin(clock.tick * 0.61) * 0.4;
  const speed = Math.round(72 * windOf(weather) ** 1.4 * (1 + gust * 0.12));
  return { speed, name: BEAUFORT.find(([below]) => speed < below)[1] };
}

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

function plan(season, weather, rng) {
  const type = chooseNext(season, weather.type, rng);
  return { type, strength: type === 'rain' ? spellStrength(rng) : strengthOf(type) };
}

function change(weather, { type, strength }, rng) {
  weather.type = type;
  weather.strength = strength;
  weather.next = null;
  weather.hoursLeft = rng.int(...WEATHER[type].hours);
}

export function updateWeather(world, rng) {
  const { weather, clock } = world;
  const season = seasonOf(clock.day, world);
  const { climate } = biomeOf(world);
  if (!weather.forced) {
    weather.hoursLeft -= 1;
    // A drought cannot outlast the summer that caused it.
    const outOfSeason = !(weather.type in season.chances);
    // What was on its way may not come in a new season.
    if (weather.next && !(weather.next.type in season.chances)) weather.next = null;
    if (!weather.next && (weather.hoursLeft <= CLOUDS.signs || outOfSeason)) weather.next = plan(season, weather, rng);
    if (weather.hoursLeft <= 0 || outOfSeason) change(weather, weather.next, rng);
  }

  // Clouds gather and break up over hours, and the next weather's come early.
  const cover = cloudFor(weather);
  const ahead = weather.next ? cloudFor(weather.next) : cover;
  weather.cloud = cloudOf(weather);
  weather.cloud += (cover + (ahead - cover) * nearing(weather) * 0.8 - weather.cloud) * CLOUDS.gathering;

  const now = WEATHER[weather.type];
  const warmest = 15;
  const daily = Math.cos(((clock.hour - warmest) / 12) * Math.PI) * (climate.swing ?? CLIMATE.dailySwing) * (1.15 - CLOUDS.blanket * weather.cloud);
  const target = Math.min(season.temperature + now.warmth + daily, (now.below ?? Infinity) + daily * 0.3);
  // Cold air arrives quickly.
  weather.temperature += (target - weather.temperature) * (now.below === undefined ? 0.15 : 0.35);

  const freezing = isSnowing(weather);
  // No rain without clouds to fall from.
  const ready = clamp((weather.cloud - CLOUDS.rainFrom) / (CLOUDS.rainFull - CLOUDS.rainFrom), 1);
  weather.rain += (weather.strength * ready - weather.rain) * RAIN.building;
  if (weather.rain < 0.01) weather.rain = 0;
  const sunshine = clamp(weather.temperature / 15, 2) * lightOf(weather);
  weather.wet = clamp(weather.wet + (freezing ? 0 : weather.rain * RAIN.wetting) - RAIN.drying * (0.25 + sunshine), 1);
  // Snow stores its water and gives it back as it melts.
  const melt = weather.temperature > 1.5 ? Math.min(weather.snow, 0.004 * weather.temperature) : 0;
  weather.snow = clamp(weather.snow - melt + (freezing ? 0.05 : 0), 1);
  const drying = clamp(weather.temperature / 15, 2) * climate.drying;
  // The drier the ground, the slower it loses what is left.
  const gained = isWet(weather.type) ? (freezing ? 0 : weather.rain * RAIN.soaking) : now.water * drying * weather.water;
  weather.water = clamp(weather.water + gained + melt * 0.3, CLIMATE.maxWater);
}

export function forceWeather(world, type, strength = RAIN.usual) {
  const { weather } = world;
  weather.forced = type !== null;
  weather.next = null;
  if (type) Object.assign(weather, { type, strength: strengthOf(type, strength) });
  else weather.hoursLeft = 1;
}

// How well plants grow at a temperature, from 0 (frozen) to 1.
export function growingWarmth(temperature) {
  if (temperature <= -4) return 0;
  if (temperature < 14) return (temperature + 4) / 18;
  return Math.max(0.4, 1 - Math.max(0, temperature - 28) * 0.06);
}
