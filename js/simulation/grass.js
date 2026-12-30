import { felt } from '../data/biomes.js';
import { CLIMATE, WEATHER } from '../data/climate.js';
import { FIRE } from '../data/fire.js';
import { RAIN } from '../data/rain.js';
import { SOIL } from '../data/soil.js';
import { GRASS } from '../data/species.js';
import { groundOf } from '../world/grid.js';
import { grassLeft } from './trails.js';
import { grassRoom } from './trees.js';
import { growingWarmth, lightOf } from './weather.js';

export const daylight = (hour) => Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI));

export function growGrass(world, report = () => {}) {
  const { weather, clock, cells } = world;
  const energy = GRASS.growth * 4 * daylight(clock.hour) * lightOf(weather) * growingWarmth(felt(world));
  const beaten = WEATHER[weather.type].beats ? CLIMATE.stormDamage : 0;
  const frost = felt(world) < 0 ? CLIMATE.frostWitherRate : 0;
  const parched = weather.water < CLIMATE.witherBelow ? CLIMATE.witherRate : 0;

  const { land, damp: isDamp } = groundOf(world), worn = world.trails?.worn;
  let totalGrown = 0, totalWithered = 0;
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (cell.grassMax === 0 || !land[i]) continue;
    // Lakes keep their surroundings green through a drought.
    const damp = isDamp[i] === 1;
    const water = damp ? Math.max(weather.water, CLIMATE.dampWater) : weather.water;
    const loss = beaten + frost + (damp ? 0 : parched);
    if (loss > 0) {
      // Dead grass falls to the ground, where it rots.
      const withered = cell.grass * loss;
      cell.grass -= withered;
      totalWithered += withered;
      cell.litter += withered * SOIL.uptake;
    }
    const most = grassRoom(cell) * (worn?.[i] ? grassLeft(worn[i]) : 1);
    if (cell.grass > most) {
      // Shaded out by a tree growing over it, or trodden down.
      const lost = (cell.grass - most) * 0.02;
      cell.grass -= lost;
      cell.litter += lost * SOIL.uptake;
    }
    if (energy === 0 || cell.grass >= most) continue;
    const moisture = Math.min(1, cell.moisture * water + cell.soak * RAIN.holds);
    const room = 1 - cell.grass / most;
    const wanted = energy * moisture * cell.nutrients * (cell.grass + GRASS.roots) * (0.25 + room) * (cell.ash ? 1 + cell.ash * FIRE.flush : 1);
    const grown = Math.min(wanted, most - cell.grass, cell.nutrients / SOIL.uptake);
    cell.grass += grown;
    totalGrown += grown;
    cell.nutrients = Math.max(0, cell.nutrients - grown * SOIL.uptake);
  }
  report('grown', totalGrown);
  report('withered', totalWithered);
}
