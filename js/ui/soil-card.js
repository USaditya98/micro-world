import { yearDays } from '../simulation/calendar.js';
import { biomeOf, felt } from '../data/biomes.js';
import { FISH } from '../data/fish.js';
import { SOIL } from '../data/soil.js';
import { NESTS } from '../data/nests.js';
import { GRASS, SPECIES } from '../data/species.js';
import { WATER } from '../data/water.js';
import { FOREST, TREES } from '../data/trees.js';
import { ZONES } from '../data/zones.js';
import { lakeAt } from '../simulation/fish.js';
import { deepOf, earthOf, flowOf, holdAt, mudOf } from '../simulation/ground.js';
import { averageNutrients } from '../simulation/soil.js';
import { walkerOf } from '../simulation/trails.js';
import { zoneNote } from '../simulation/village.js';
import { conditionsFor, heightOf, stageOf } from '../simulation/trees.js';
import { lakeConditions } from '../simulation/water.js';
import { cellAt, isRiver, isWet } from '../world/grid.js';
import { setIcon } from './icons.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const inLake = (world, lake) => world.fish.filter((fish) => fish.alive && lakeAt(world, fish.x, fish.y) === lake);

// Who lives in the home on this square, if there is one.
function homeAt(world, { x, y }) {
  const nest = world.nests.find((n) => n.x === x && n.y === y && n.built > 0);
  if (!nest) return null;
  const { name } = NESTS[nest.speciesId];
  const kind = `${SPECIES[nest.speciesId].name} ${name.toLowerCase()}`;
  if (nest.built < 1) return `${kind}, ${Math.round(nest.built * 100)}% built`;
  const family = world.organisms.filter((o) => o.alive && o.nest === nest.id);
  const home = family.filter((o) => o.x === x && o.y === y).length;
  return `${kind}: ${family.length} live here, ${home} at home now`;
}

// Each kind of ground, and a tree, has its own words and meters. read turns what gather finds
// into a share from 0 to 1.
const SOIL_CARD = {
  gather: (world, place) => Object.assign(Object.create(cellAt(world, place.x, place.y)), { held: holdAt(world, place.x, place.y), walker: walkerOf(world, place.y * world.size + place.x), earth: earthOf(world, place.y * world.size + place.x), deep: deepOf(world, place.y * world.size + place.x) }),
  meters: [
    ['Nutrients', 'nutrients', (cell) => cell.nutrients],
    ['Grass', 'grass', (cell) => cell.grass],
    ['Dead matter', 'litter', (cell) => cell.litter / (SOIL.fungiFood * 2)],
    ['Decomposers', 'fungi', (cell) => cell.fungi],
    ['Soil depth', 'earth', (cell) => cell.earth],
    ['Groundwater', 'level', (cell) => cell.deep],
  ],
  title({ nutrients, earth, walker }) {
    if (walker) return SPECIES[walker] ? 'Animal trail' : 'Village path';
    if (earth < 0.6) return 'Washed out soil';
    if (nutrients < 0.35) return 'Worn out soil';
    if (nutrients < 0.6) return 'Poor soil';
    return nutrients < 0.85 ? 'Healthy soil' : 'Rich soil';
  },
  about(cell) {
    if (cell.walker) return `Worn by many feet, most of all by ${SPECIES[cell.walker]?.plural.toLowerCase() ?? 'villagers'}. Grass comes back where they stop walking.${cell.earth < 0.8 ? ' Rain is washing its soil away.' : ''}`;
    if (cell.earth < 0.8) return cell.held < 0.6 ? 'Rain washes this soil away. Grass and tree roots would hold it.' : 'Rain washed soil away here. Plants hold what is left, and it slowly builds up again.';
    if (cell.earth > 1.12) return 'Rain and rivers have left fresh soil here.';
    if (cell.flowers > 0.25) return 'Wildflowers grow here. Bees and butterflies help them spread.';
    if (cell.fungi > 0.3) return 'Fungi are turning dead matter into nutrients.';
    if (cell.nutrients < 0.35) return 'Grass grows slowly here until the soil recovers.';
    if (cell.grassMax > 0 && cell.grass < GRASS.edibleAt) return 'Grazed low. Growing back uses up nutrients.';
    return 'Droppings, bodies and dead plants feed this soil.';
  },
  note: (_, world, place) => homeAt(world, place) ?? (world.village ? zoneNote(cellAt(world, place.x, place.y).zone) : ZONES[cellAt(world, place.x, place.y).zone]?.note) ?? `Average nutrients in your forest: ${Math.round(averageNutrients(world) * 100)}`,
};

const WATER_CARD = {
  gather(world, place) {
    const lake = lakeAt(world, place.x, place.y);
    const fish = inLake(world, lake);
    return { ...lakeConditions(world, lake, fish.length), lake, fish };
  },
  meters: [
    ['Oxygen', 'oxygen', ({ oxygen }) => oxygen / 100],
    ['Cleanliness', 'clean', ({ clean }) => clean / 100],
    ['Waterweed', 'grass', ({ lake }, { cells }) => lake.cells.reduce((sum, i) => sum + cells[i].algae, 0) / lake.cells.length],
    ['Water level', 'level', (_, { water }) => (water.level - WATER.lowest) / (WATER.highest - WATER.lowest)],
  ],
  title({ oxygen, lake }) {
    const name = lake.flows ? 'stream water' : lake.cells.length < 8 ? 'pool' : 'lake water';
    if (oxygen < FISH.carp.oxygen) return `Stale ${name}`;
    return oxygen < FISH.perch.oxygen + 8 ? `Tired ${name}` : `Healthy ${name}`;
  },
  about({ oxygen, temperature, clean, lake }, world) {
    if (world.water.frozen && !lake.flows) return 'Frozen over. Animals can cross, and fish live on below.';
    if (oxygen < FISH.perch.oxygen) return 'Too little oxygen. Rain and wind stir more in.';
    const [small, grazer, hunter] = biomeOf(world).fish.map((id) => FISH[id].plural.toLowerCase());
    if (felt(world, temperature) > FISH.minnow.warmest) return `Too warm for ${small} and ${hunter}.`;
    if (world.water.level < -0.08) return 'Low water. It rises again with rain.';
    if (mudOf(world) > 0.3) return 'Brown with soil washed in by the rain. It settles within a few days.';
    if (clean < 60) return 'Murky with dead matter, which uses up oxygen.';
    if (lake.cells.length < FISH.minnow.smallestLake) return 'Too small for fish to settle in.';
    return `Weed feeds ${small} and ${grazer}. ${hunter[0].toUpperCase()}${hunter.slice(1)} hunt the ${small}.`;
  },
  note({ temperature, fish }) {
    const counts = Object.values(FISH)
      .map((species) => [species, fish.filter((o) => o.speciesId === species.id).length])
      .filter(([, n]) => n)
      .map(([species, n]) => `${n} ${(n === 1 ? species.name : species.plural).toLowerCase()}`);
    return `${Math.round(temperature)} °C. ${counts.length ? counts.join(', ') : 'No fish here'}`;
  },
};

const RIVER_CARD = {
  gather: () => ({}),
  // Half is how much it usually carries.
  meters: [['Flow', 'level', (_, world) => flowOf(world) / 2], ['Clear water', 'clean', (_, world) => 1 - mudOf(world)]],
  title: () => 'Mountain river',
  about(_, world) {
    if (mudOf(world) > 0.25) return 'Brown with soil that rain has washed off the slopes. Plants would hold it there.';
    if (flowOf(world) > 1.25) return 'High after the rain. It wears away the outside of its bends and leaves sand on the inside.';
    if (flowOf(world) < 0.7) return 'Low. Only water from deep in the ground keeps it running in dry weather.';
    return 'Runs from the peaks to the lakes, and never freezes. Animals drink here and cross at the shallow fords.';
  },
  note: (_, world) => `${Math.round(world.water.temperature)} °C. Too fast for fish`,
};

const STAGES = { seed: 'seed', sapling: 'sapling', young: 'young tree', mature: 'mature tree', old: 'old tree' };
const LACKS = { light: 'Taller trees around it take its light.', water: 'It is short of water.', soil: 'The soil here is too poor for it.' };
const DEATHS = { age: 'It died of old age.', disease: 'It died of disease.', light: 'It died in the shade.', water: 'It died of thirst.', soil: 'It died in poor soil.', fire: 'It burned in a wildfire.', trampled: 'It was trampled by passing animals.', storm: 'A storm blew it over.', lightning: 'It was struck by lightning.' };

// The season in which most fruit ripens, for trees that have one.
const fruitsIn = (kind, world) => {
  const { fruit } = TREES[kind];
  if (!fruit) return '';
  const best = Object.keys(fruit).sort((a, b) => FOREST.nuts[b] * fruit[b] - FOREST.nuts[a] * fruit[a])[0];
  return `. Fruits most in the ${biomeOf(world).seasons.find(({ id }) => id === best).name.toLowerCase()}`;
};

const TREE_CARD = {
  gather(world, place) {
    const cell = cellAt(world, place.x, place.y);
    const { tree } = cell;
    return { tree, cell, ...conditionsFor(world, place.x, place.y, tree.kind, tree.growth ? heightOf(tree) : 0) };
  },
  meters: [
    ['Health', 'health', ({ tree }) => (tree.dead ? 0 : tree.health / 100)],
    ['Size', 'grass', ({ tree }) => tree.growth],
    ['Light', 'light', ({ light }) => light],
    ['Water', 'level', ({ water }) => water],
    ['Soil', 'nutrients', ({ soil }) => soil],
  ],
  title({ tree }) {
    const { name } = TREES[tree.kind];
    return tree.dead ? `Dead ${name.toLowerCase()}` : `${name} ${STAGES[stageOf(tree)]}`.replace(' tree', '');
  },
  about({ tree, lacks, score }) {
    if (tree.dead) return `${DEATHS[tree.cause]} It feeds the soil as it rots.`;
    if (tree.growth === 0) return 'Waiting for mild weather to sprout.';
    if (tree.disease > 0.05) return 'It is sick. It can recover with enough light, water and food.';
    if (tree.broken > 0.25) return 'A storm broke some of its branches. They will grow back.';
    if (score < 0.8) return LACKS[lacks];
    if (stageOf(tree) === 'old') return 'Growing weaker with age.';
    return 'It has all it needs.';
  },
  note({ tree }, world, place) {
    const days = Math.round((tree.dead || tree.age) / 24);
    const year = yearDays(world.clock);
    const time = days >= year ? `${(days / year).toFixed(1)} years` : `${days} ${days === 1 ? 'day' : 'days'}`;
    // One step on the map is about four metres.
    const home = homeAt(world, place);
    return tree.dead ? `Dead for ${time}` : `${time} old, ${(heightOf(tree) * 4).toFixed(1)} m tall${fruitsIn(tree.kind, world)}${home ? `. ${home}` : ''}`;
  },
};

const cardFor = (world, place) => {
  if (!place) return null;
  if (lakeAt(world, place.x, place.y)) return WATER_CARD;
  const cell = cellAt(world, place.x, place.y);
  if (isRiver(cell) && isWet(world, cell)) return RIVER_CARD;
  if (cell?.tree) return TREE_CARD;
  return cell?.type === 'soil' ? SOIL_CARD : null;
};

// Shows what is happening to one tree or patch of soil, or in the lake or stream at that
// spot. Clicking open ground or water opens it.
export function createSoilCard({ panel, onClose }) {
  let place = null;
  let card = null;
  let meters = [];
  const title = el('h2');
  const close = el('button', { type: 'button' });
  setIcon(close, 'close', 'Close');
  close.addEventListener('click', onClose);
  const about = el('p', { className: 'soil-about' });
  const note = el('p', { className: 'note' });
  const stats = el('div', { className: 'stats' });
  panel.append(el('div', { className: 'heading' }, title, close), about, stats, note);

  function use(next) {
    if (card === next) return;
    card = next;
    stats.replaceChildren();
    panel.setAttribute('aria-label', card === WATER_CARD || card === RIVER_CARD ? 'Water' : card === TREE_CARD ? 'Tree' : 'Soil');
    meters = card.meters.map(([label, id, read]) => {
      const bar = el('i');
      const value = el('span', { className: 'value' });
      const meter = el('div', { className: `meter ${id}` }, bar);
      for (const [name, setting] of [['role', 'meter'], ['aria-label', label], ['aria-valuemin', 0], ['aria-valuemax', 100]]) meter.setAttribute(name, setting);
      stats.append(el('span', { textContent: label }), meter, value);
      return { read, meter, bar, value };
    });
  }

  return {
    get place() { return place; },
    // Returns whether there is anything to show there.
    show(world, next) {
      place = cardFor(world, next) ? next : null;
      return place !== null;
    },
    update(world, hidden) {
      const kind = cardFor(world, place);
      if (!kind) place = null;
      panel.hidden = !place || hidden;
      if (panel.hidden) return;
      use(kind);
      const found = kind.gather(world, place);
      title.textContent = kind.title(found);
      about.textContent = kind.about(found, world);
      for (const { read, meter, bar, value } of meters) {
        const percent = Math.round(Math.min(1, Math.max(0, read(found, world))) * 100);
        meter.setAttribute('aria-valuenow', percent);
        bar.style.width = `${percent}%`;
        value.textContent = percent;
      }
      note.textContent = kind.note(found, world, place);
    },
  };
}
