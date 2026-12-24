import { WINDOW_HOURS } from '../data/dashboard.js';

// Adds up what happens, hour by hour, for the dashboard. The simulation reports
// to it but never reads it, so watching a world cannot change its future.
export function createLog() {
  let world = null, hours = [], from = 0;
  const blank = (tick) => ({ tick, sums: {} });
  let now = blank(0);

  function start(next) {
    world = next;
    from = world.clock.tick;
    hours = [];
    now = blank(from);
  }

  return {
    start,
    // Pass this to tick(). name may carry a species: 'birth:rabbit'.
    report(name, amount = 1) { now.sums[name] = (now.sums[name] ?? 0) + amount; },
    // Call after every tick.
    follow(next) {
      if (next !== world) return start(next);
      hours.push(now);
      now = blank(world.clock.tick);
      while (hours.length > WINDOW_HOURS) hours.shift();
      return undefined;
    },
    // How many hours the totals cover: a full day, or less after opening a world.
    get covered() { return hours.length; },
    total(name) { return hours.reduce((sum, hour) => sum + (hour.sums[name] ?? 0), 0); },
    // Adds up every entry that begins with a word, such as every 'birth'.
    each(kind) {
      const found = {};
      for (const { sums } of hours) {
        for (const [name, amount] of Object.entries(sums)) if (name.startsWith(`${kind}:`)) found[name.slice(kind.length + 1)] = (found[name.slice(kind.length + 1)] ?? 0) + amount;
      }
      return found;
    },
    hourly: (name) => hours.map(({ sums }) => sums[name] ?? 0),
  };
}
