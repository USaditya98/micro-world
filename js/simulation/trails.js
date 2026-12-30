import { SPECIES } from '../data/species.js';
import { TRAILS } from '../data/trails.js';
import { VILLAGE } from '../data/village.js';

const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));

// What the feet of villagers count as, among the species.
export const PEOPLE_KIND = 'villager';

// world.trails has lists with a number for each square: worn, from 0 to 1; and who walks there
// most, as a place in kinds, with how far ahead of all the others they are. It starts empty.
export const createTrails = ({ cells }) => ({ worn: cells.map(() => 0), kinds: [], who: cells.map(() => -1), ahead: cells.map(() => 0) });
export const isValidTrails = ({ trails, cells }) => trails === undefined
  || (['worn', 'who', 'ahead'].every((part) => Array.isArray(trails?.[part]) && trails[part].length === cells.length && trails[part].every(Number.isFinite))
    && Array.isArray(trails.kinds) && trails.kinds.every((id) => id === PEOPLE_KIND || Object.hasOwn(SPECIES, id)) && trails.who.every((k) => k >= -1 && k < trails.kinds.length));

export const wornAt = ({ trails }, i) => (trails ? trails.worn[i] : 0);
export const isTrail = (world, i) => wornAt(world, i) >= TRAILS.shows;
// The species that uses a trail most, or null.
export const walkerOf = ({ trails }, i) => (trails && trails.worn[i] >= TRAILS.shows && trails.kinds[trails.who[i]]) || null;
// Share of its grass that still grows on ground worn this much.
export const grassLeft = (worn) => {
  if (worn <= TRAILS.thins[0]) return 1;
  const far = clamp((worn - TRAILS.thins[0]) / (TRAILS.thins[1] - TRAILS.thins[0]));
  return 1 - (1 - TRAILS.bare) * far * far * (3 - 2 * far);
};

// How much one animal wears the ground on each square. The young are lighter.
const treadOf = ({ speciesId, age }) => {
  const { body, maturity } = SPECIES[speciesId];
  return TRAILS.wears * Math.max(TRAILS.lightest, Math.min(1.6, Math.sqrt(body)) * (0.4 + 0.6 * Math.min(1, age / maturity)));
};

// Every hour, once the animals have moved.
export function updateTrails(world) {
  const { cells, size, clock } = world;
  if (world.trails?.worn.length !== cells.length) world.trails = createTrails(world);
  const { worn, kinds, who, ahead } = world.trails;
  const step = (trail, id, tread) => {
    let kind = kinds.indexOf(id);
    if (kind < 0) kind = kinds.push(id) - 1;
    for (let k = 1; k < trail.length; k++) {
      const { x, y } = trail[k], i = y * size + x, { type } = cells[i] ?? {};
      if ((type !== 'soil' && type !== 'sand') || cells[i].built) continue;
      worn[i] += tread * (1 - worn[i]);
      ahead[i] += who[i] === kind ? tread : -tread;
      if (ahead[i] < 0) { who[i] = kind; ahead[i] = -ahead[i]; }
    }
  };
  for (const animal of world.organisms) if (animal.alive && animal.trail.length > 1 && !SPECIES[animal.speciesId].flies) step(animal.trail, animal.speciesId, treadOf(animal));
  for (const { trail } of world.village?.people ?? []) if (trail.length > 1) step(trail, PEOPLE_KIND, VILLAGE.treads);
  if (clock.tick % TRAILS.every) return;
  for (let i = 0; i < worn.length; i++) {
    if (!worn[i]) continue;
    // Shorter numbers keep saved worlds small.
    worn[i] = Math.round(worn[i] * (1 - TRAILS.heals) * 1e3 - 0.4) / 1e3;
    if (worn[i] < 0.01) { worn[i] = 0; ahead[i] = 0; who[i] = -1; } else ahead[i] = Math.round(ahead[i] * (1 - TRAILS.heals) * 1e3) / 1e3;
  }
}
