import { STEP_MS } from '../config.js';

// How fast time passes on the player's clock. None of this changes what happens in an hour
// of the world, only how long that hour takes to watch.
export const DAY_SECONDS = [12, 24, 48, 60, 120, 300, 600];
export const NIGHTS = [{ share: 1, name: 'As long as days' }, { share: 0.5, name: 'Half as long' }, { share: 0.25, name: 'Very short' }];
export const USUAL_TIME = { day: 24, night: 1, season: 15 };
const isNight = (hour) => hour >= 20 || hour < 6;
const NIGHT_HOURS = 10;

// Milliseconds that an hour takes at normal speed. Shorter nights leave more of the day for daylight.
export function hourMs(hour, { day, night }) {
  const share = (day * STEP_MS) / (24 - NIGHT_HOURS + NIGHT_HOURS * night);
  return isNight(hour) ? share * night : share;
}
