import { GRASS } from '../data/species.js';

export const daylight = (hour) => Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI));

export function growGrass(world) {
  const light = daylight(world.clock.hour);
  if (light === 0) return;
  for (const cell of world.cells) {
    if (cell.grassMax === 0 || cell.grass >= cell.grassMax) continue;
    const rate = GRASS.growth * cell.moisture * light * cell.fertility;
    const room = 1 - cell.grass / cell.grassMax;
    cell.grass = Math.min(cell.grassMax, cell.grass + rate * (cell.grass + GRASS.roots) * (0.25 + room) * 4);
  }
}
