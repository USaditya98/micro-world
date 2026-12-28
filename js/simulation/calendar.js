import { SEASON_DAYS, SEASONS } from '../data/climate.js';

// The year of a world. A player may choose how long its seasons last. The clock then has a
// year: { days, from, at }, where days is the length of a season, and at counts the seasons
// that had passed at the start of day from. Without one, seasons have their usual length.
export const SEASON_RANGE = { least: 10, most: 25 };

export const seasonDays = (clock) => clock?.year?.days ?? SEASON_DAYS;
export const yearDays = (clock) => seasonDays(clock) * SEASONS.length;

// Seasons since the world began, with the part of the present one that has passed.
export function seasonsPassed(clock, day = clock.day, hour = 0) {
  const year = clock?.year;
  // Seasons end at midnight, whatever fractions add up to.
  const whole = year ? year.at + (day - year.from) / year.days : (day - 1) / SEASON_DAYS;
  return whole + 1e-9 + hour / 24 / seasonDays(clock);
}

// Which season it is, from 0 to 3, and how far into it the day is, as if it had the usual length.
export function seasonAt(clock, day = clock.day, hour = 0) {
  const passed = seasonsPassed(clock, day, hour);
  const count = Math.floor(passed);
  return { count, index: ((count % SEASONS.length) + SEASONS.length) % SEASONS.length, into: (passed - count) * SEASON_DAYS };
}

// Changes the length of seasons from today. The season stays, and is as far along as it was.
export function setSeasonDays(world, days) {
  const { clock } = world;
  const wanted = Math.round(Math.min(SEASON_RANGE.most, Math.max(SEASON_RANGE.least, days)));
  if (wanted === seasonDays(clock)) return false;
  const passed = seasonsPassed(clock), count = Math.floor(passed);
  const left = Math.max(1, Math.round((1 - (passed - count)) * wanted));
  clock.year = { days: wanted, from: clock.day, at: count + 1 - left / wanted };
  return true;
}
