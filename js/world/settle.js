import { createRng } from '../core/rng.js';
import { PEOPLE } from '../data/village.js';
import { addPerson, createVillage, found } from '../simulation/village.js';
import { cellAt, index, isWet, mainland, terrainChanged } from './grid.js';
import { nearestTo, siteOf, whyNot } from './site.js';

// Where people first settle: open and level ground with water, wood and stone close by.
const OPEN = 7, WIDE = 15;

// Where the first cottages may stand beside the fire, looking towards it.
const AROUND = [[-5, -1, 3], [5, 0, 1], [0, -5, 0], [-1, 5, 2], [-5, -4, 3], [5, -4, 1], [5, 4, 1], [-5, 4, 3]];
const cottagesAt = (world, { x, y }) => AROUND.map(([i, j, turn]) => siteOf(world, 'cottage', x + i, y + j, turn));

// The best place that has room for the fire and most of the cottages around it.
function best(world) {
  const { size, cells } = world, places = [];
  // Sums over the squares above and to the left, so that any square area can be counted at once.
  const sums = (count) => {
    const list = new Float64Array((size + 1) ** 2);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) list[(y + 1) * (size + 1) + x + 1] = count(cells[y * size + x]) + list[y * (size + 1) + x + 1] + list[(y + 1) * (size + 1) + x] - list[y * (size + 1) + x];
    return (x, y, r) => {
      const [l, t, a, b] = [x - r, y - r, x + r + 1, y + r + 1].map((v) => Math.min(size, Math.max(0, v)));
      return list[b * (size + 1) + a] - list[t * (size + 1) + a] - list[b * (size + 1) + l] + list[t * (size + 1) + l];
    };
  };
  const wet = sums((cell) => (isWet(world, cell) ? 1 : 0)), rock = sums((cell) => (cell.type === 'rock' ? 1 : 0)), tree = sums((cell) => (cell.tree ? 1 : 0)), high = sums((cell) => cell.elevation), high2 = sums((cell) => cell.elevation ** 2);
  for (const { x, y } of mainland(world)) {
    if (Math.min(x, y) < OPEN + 3 || Math.max(x, y) > size - OPEN - 4) continue;
    const n = (OPEN * 2 + 1) ** 2, mean = high(x, y, OPEN) / n, rough = Math.sqrt(Math.max(0, high2(x, y, OPEN) / n - mean * mean));
    const score = -wet(x, y, OPEN - 2) * 0.12 - rock(x, y, OPEN) * 0.1 - rough * 9 - tree(x, y, OPEN - 2) * 0.03
      + Math.min(30, wet(x, y, OPEN + 3)) * 0.14 + Math.min(12, rock(x, y, WIDE)) * 0.12 + Math.min(110, tree(x, y, WIDE) - tree(x, y, OPEN)) * 0.09
      - Math.hypot(x - size / 2, y - size / 2) * 0.07;
    places.push({ x, y, score });
  }
  places.sort((a, b) => b.score - a.score || a.y - b.y || a.x - b.x);
  const fits = (site) => !whyNot(world, site, true);
  return places.find((place) => fits(siteOf(world, 'hearth', place.x, place.y, 0)) && cottagesAt(world, place).filter(fits).length > 2) ?? places[0];
}

export function foundVillage(world) {
  const rng = createRng(world.rngState);
  world.village = createVillage(world);
  const { x, y } = best(world);
  // A clearing with room for the first buildings.
  for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { const cell = cellAt(world, x + i, y + j); if (cell?.tree && Math.hypot(i, j) < 6.2) cell.tree = null; }
  terrainChanged(world);
  const fire = found(world, siteOf(world, 'hearth', x, y, 0), 1);
  let left = 2;
  for (const site of cottagesAt(world, { x, y })) {
    if (!left) break;
    if (whyNot(world, site)) continue;
    found(world, site, 1);
    left -= 1;
  }
  const at = nearestTo(world, fire);
  for (let k = 0; k < PEOPLE.first; k++) addPerson(world, rng, { ...at, sex: k % 2 ? 'male' : 'female' });
  world.village.goods.wood = Math.round(Math.min(120, world.village.goods.wood));
  world.rngState = rng.state;
  return index(world, x, y);
}
