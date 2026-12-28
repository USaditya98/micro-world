import { biomeOf } from '../data/biomes.js';
import { SPECIES } from '../data/species.js';
import { countPopulation } from './organism.js';
import { isAlive } from './trees.js';

// Quests for worlds without levels. They are read from the state of the land, so nothing is
// saved: whatever is missing most comes first, and comes back if it goes missing again.
const TREES = 10, GROUP = 3, HUNTERS = 2, PREY = 12, FISH = 6, HEALTH = 60, DAYS = 30;

const hunts = (id) => SPECIES[id].diet.prey.length > 0;

// health: the Eco-Health in percent, or null while it is not known.
// Returns { id, text, now, need }.
export function questFor(world, health = null) {
  const { animals } = biomeOf(world);
  const counts = countPopulation(world);
  const land = world.cells;
  const trees = land.filter((cell) => isAlive(cell.tree)).length;
  if (trees < TREES) return { id: 'trees', text: `Plant ${TREES} trees`, now: trees, need: TREES };
  if (!land.some((cell) => cell.type === 'water')) return { id: 'water', text: 'Dig a pond for animals to drink from', now: 0, need: 1 };
  for (const id of animals.filter((one) => !hunts(one))) {
    if (counts[id] < GROUP) return { id, text: `Introduce ${GROUP} ${SPECIES[id].plural.toLowerCase()}`, now: counts[id], need: GROUP };
  }
  for (const id of animals.filter(hunts)) {
    if (counts[id] >= HUNTERS) continue;
    const prey = SPECIES[id].diet.prey.filter((one) => animals.includes(one));
    const food = prey.reduce((sum, one) => sum + counts[one], 0);
    // Hunters that come too early starve.
    if (prey.length && food < PREY) return { id: `prey-${id}`, text: `Let the prey of ${SPECIES[id].plural.toLowerCase()} grow to ${PREY}`, now: food, need: PREY };
    return { id, text: `Introduce ${HUNTERS} ${SPECIES[id].plural.toLowerCase()}`, now: counts[id], need: HUNTERS };
  }
  const fish = world.fish.filter((one) => one.alive).length;
  if (fish < FISH) return { id: 'fish', text: `Bring ${FISH} fish to the water`, now: fish, need: FISH };
  if (health !== null && health < HEALTH) return { id: 'health', text: `Raise Eco-Health to ${HEALTH}%`, now: health, need: HEALTH };
  const goal = (Math.floor(world.clock.day / DAYS) + 1) * DAYS;
  return { id: `day-${goal}`, text: `Keep all ${animals.length} species alive until day ${goal}`, now: world.clock.day, need: goal };
}
