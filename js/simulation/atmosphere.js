import { AIR } from '../data/atmosphere.js';
import { biomeOf } from '../data/biomes.js';
import { daylight } from './grass.js';
import { isSnowing, lightOf, seasonOf, windOf } from './weather.js';

const clamp = (v) => Math.min(1, Math.max(0, v));
const between = (v, from, to) => clamp((v - from) / (to - from));

// The most water vapour that air can hold, which grows quickly with warmth.
const holds = (temperature) => 6.11 * Math.exp((17.27 * temperature) / (temperature + 237.3));
const usualFor = (world) => clamp(AIR.usual[seasonOf(world.clock.day, world).id] + biomeOf(world).climate.humidity);
const usualVapour = (world) => usualFor(world) * holds(world.weather.temperature);

// How full of water the air is, from 0 to 1. Saves from before there was humidity
// start with what is usual for the season.
export const humidityOf = (world) => clamp((world.weather.vapour ?? usualVapour(world)) / holds(world.weather.temperature));

// What the air looks like now. Everything runs from 0 to 1.
export function airOf(world) {
  const { weather, water } = world;
  const { fog = 0, mist = 0, dew = 0 } = weather;
  return { humidity: humidityOf(world), fog, mist: mist * (1 - water.ice), dew, frost: 1 - between(weather.temperature, AIR.frostBelow - 1, AIR.frostBelow + 1) };
}

// Moves the air on by an hour. It leaves chance alone, and nothing else in the
// simulation reads what it works out.
export function updateAtmosphere(world) {
  const { weather, clock, water } = world;
  const { temperature } = weather;
  const wind = windOf(weather), full = holds(temperature);
  const sun = daylight(clock.hour) * lightOf(weather);
  const snowing = isSnowing(weather);
  let vapour = Math.min(weather.vapour ?? usualVapour(world), full);

  const season = seasonOf(clock.day, world);
  // Air that drifts in brings the moisture of its season, whatever the hour.
  const usual = clamp(usualFor(world) + AIR.weather[weather.type]) * holds(season.temperature + (temperature - season.temperature) * 0.6);
  vapour += (usual - vapour) * (AIR.mixing + AIR.blowing * wind);
  const damp = clamp(weather.water) * 0.5 + weather.wet * 0.5 + (1 - water.ice) * 0.2;
  vapour += Math.max(0, full - vapour) * (weather.rain * AIR.rain * (snowing ? 0.5 : 1) + damp * AIR.evaporation * (1 + sun * 2));

  // Without sun or cloud, the ground loses its warmth to the sky.
  const calm = 1 - between(wind, ...AIR.fogWind);
  const clear = 1 - daylight(clock.hour) * 1.4;
  const ground = temperature - AIR.groundCooling * Math.max(0, clear) * (0.45 + 0.55 * lightOf(weather)) * (0.35 + 0.65 * calm);
  const close = vapour / holds(ground);

  const foggy = weather.type === 'fog' ? 0.95 : between(close, AIR.fogFrom, AIR.fogFull) * calm * (1 - weather.rain * 0.6);
  const fog = weather.fog ?? 0;
  weather.fog = clamp(fog + (foggy - fog) * (foggy > fog ? AIR.gathers : AIR.clears));

  const steam = between(water.temperature - ground, AIR.mistFrom, AIR.mistFull) * between(vapour / full, 0.55, 0.9) * (0.3 + 0.7 * calm);
  const mist = weather.mist ?? 0;
  weather.mist = clamp(mist + (Math.max(steam, weather.fog * 0.9) - mist) * 0.4);

  const dew = weather.dew ?? 0;
  const settling = weather.rain > 0.02 ? 0 : between(close, AIR.dewFrom, 1) * AIR.settles;
  weather.dew = clamp(dew + settling * (1 - dew) - dew * AIR.dries * clamp(sun * (0.35 + Math.max(0, temperature) / 18) + (1 - clamp(close)) * 0.4));
  // What does not fit in the air has settled.
  weather.vapour = Math.min(vapour, full);
}
