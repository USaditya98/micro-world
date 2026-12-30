import { GRASS, SPECIES } from '../data/species.js';
import { TRAILS } from '../data/trails.js';
import { bloomNow } from '../simulation/insects.js';
import { CRITICAL, healthName } from '../simulation/survey.js';
import { isAlive } from '../simulation/trees.js';
import { flowOf, springsOf } from '../simulation/ground.js';
import { walkerOf } from '../simulation/trails.js';
import { isWet } from '../world/grid.js';

// A square is about four metres wide.
const SQUARE = 16;
const area = (squares) => `${(squares * SQUARE).toLocaleString('en')} m²`;
const percent = (value) => `${Math.round(value * 100)}%`;

// What the open map says about the whole land: a heading, and two facts from the world itself.
export function figuresFor(id, species, world, survey, values) {
  const land = world.cells.filter((_, i) => survey.land[i]), many = (test) => land.filter(test).length;
  const average = survey.mean(values), above = (least) => values.reduce((n, v) => n + (v >= least), 0), below = (most) => values.reduce((n, v) => n + (v < most), 0);
  const trees = land.filter((cell) => cell.tree?.growth > 0).map((cell) => cell.tree), living = trees.filter(isAlive);
  const animals = world.organisms.filter((o) => o.alive), fish = world.fish.filter((o) => o.alive);
  const of = (list) => new Set(list.map((o) => o.speciesId)).size;
  switch (id) {
    case 'grass': return ['Grass coverage', [['Average density', percent(average)], ['Total grazing land', area(many((c) => c.grass >= GRASS.edibleAt))]]];
    case 'flowers': return ['Wildflowers', [['Flowering land', area(many((c) => c.flowers > 0.1))], ['In bloom now', percent(bloomNow(world))]]];
    case 'pollination': return ['Pollination', [['Average', percent(average)], ['Busy land', area(above(0.6))]]];
    case 'trees': return ['Tree cover', [['Living trees', living.length.toLocaleString('en')], ['Dense forest', area(above(0.7))]]];
    case 'forest': return ['Tree health', [['Average', percent(living.reduce((s, t) => s + t.health / 100, 0) / (living.length || 1))], ['Dead trees', String(trees.length - living.length)]]];
    case 'growth': return ['Room for trees', [['Average', percent(average)], ['Good land', area(above(0.8))]]];
    case 'moisture': return ['Soil moisture', [['Average', percent(average)], ['Dry land', area(below(0.3))]]];
    case 'sunlight': return ['Sunlight', [['Reaching the ground', percent(average)], ['In deep shade', area(below(0.45))]]];
    case 'water': return ['Water', [['Lakes and streams', area(many((c) => isWet(world, c)))], ['Lake temperature', `${world.water.temperature.toFixed(1)} °C`]]];
    case 'soil': return ['Soil nutrients', [['Average', percent(average)], ['Worn out land', area(below(0.3))]]];
    case 'trails': {
      const count = {};
      world.cells.forEach((_, i) => { const id = walkerOf(world, i); if (id) count[id] = (count[id] ?? 0) + 1; });
      const most = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
      return ['Animal trails', [['Trails', area(above(TRAILS.shows))], ['Used most by', most ? SPECIES[most]?.plural ?? 'Villagers' : 'None yet']]];
    }
    case 'groundwater': return ['Groundwater', [['Average', percent(average)], ['Springs running', String(springsOf(world).filter(({ runs }) => runs > 0.02).length)], ['Streams', `${percent(flowOf(world))} of usual`]]];
    case 'erosion': return ['Soil depth', [['Washed thin', area(below(0.375))], ['Settled anew', area(above(0.55))]]];
    case 'temperature': return ['Temperature', [['Air', `${world.weather.temperature.toFixed(1)} °C`], ['Average over the land', `${survey.averageDegrees().toFixed(1)} °C`]]];
    case 'animals': {
      if (species === 'fish') return ['Fish', [['Living', String(fish.length)], ['Kinds', String(of(fish))]]];
      if (species !== 'all') return [SPECIES[species].plural, [['Living', String(animals.filter((o) => o.speciesId === species).length)], ['Young', String(animals.filter((o) => o.speciesId === species && o.age < SPECIES[species].maturity).length)]]];
      return ['Animals', [['Living', String(animals.length + fish.length)], ['Kinds', String(of(animals) + of(fish))]]];
    }
    case 'food': return ['Food for grazers', [['Average', percent(average)], ['Short of food', area(below(0.3))]]];
    case 'predators': {
      const hunters = animals.filter((o) => SPECIES[o.speciesId].diet.prey.length);
      return ['Predators', [['Living', String(hunters.length)], ['Hunting now', String(hunters.filter((o) => ['hunt', 'stalk'].includes(o.state)).length)]]];
    }
    case 'diversity': return ['Biodiversity', [['Average', percent(average)], ['Kinds of animals', String(of(animals) + of(fish))]]];
    default: return ['Health of the land', [['Average', `${percent(average)}, ${healthName(average).toLowerCase()}`], ['Critical land', area(below(CRITICAL))]]];
  }
}

// Which way the average has gone since the map was opened, or since a day ago.
export function trendOf(marks) {
  if (marks.length < 2 || marks.at(-1).tick - marks[0].tick < 2) return ['Watching', ''];
  const change = marks.at(-1).value - marks[0].value;
  return Math.abs(change) < 0.012 ? ['Stable', 'level'] : change > 0 ? ['Rising', 'up'] : ['Falling', 'down'];
}
