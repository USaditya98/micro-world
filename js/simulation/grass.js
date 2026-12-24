import { CLIMATE, WEATHER } from '../data/climate.js';
import { GRASS } from '../data/species.js';
import { isDamp, isLand } from '../world/grid.js';
import { growingWarmth } from './weather.js';

export const daylight = (hour) => Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI));

export function growGrass(world) {
  const { weather, clock, cells } = world;
  const energy = GRASS.growth * 4 * daylight(clock.hour) * WEATHER[weather.type].light * growingWarmth(weather.temperature);
  const beaten = weather.type === 'storm' ? CLIMATE.stormDamage : 0;
  const frost = weather.temperature < 0 ? CLIMATE.frostWitherRate : 0;
  const parched = weather.water < CLIMATE.witherBelow ? CLIMATE.witherRate : 0;

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (cell.grassMax === 0 || !isLand(world, i)) continue;
    // Lakes keep their surroundings green through a drought.
    const damp = isDamp(world, i);
    const water = damp ? Math.max(weather.water, CLIMATE.dampWater) : weather.water;
    const loss = beaten + frost + (damp ? 0 : parched);
    if (loss > 0) cell.grass -= cell.grass * loss;
    if (energy === 0 || cell.grass >= cell.grassMax) continue;
    const moisture = Math.min(1, cell.moisture * water);
    const room = 1 - cell.grass / cell.grassMax;
    cell.grass = Math.min(cell.grassMax, cell.grass + energy * moisture * cell.fertility * (cell.grass + GRASS.roots) * (0.25 + room));
  }
}
