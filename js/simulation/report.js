import { yearDays } from './calendar.js';
import { WATER_LEVEL } from '../config.js';
import { CLIMATE, WEATHER } from '../data/climate.js';
import { FEW_HUNTERS, HUNGRY_FROM, SHORT_OF_PREY, THIRSTY_FROM, WEAK_BELOW } from '../data/dashboard.js';
import { FISH } from '../data/fish.js';
import { biomeOf, felt } from '../data/biomes.js';
import { withArticle } from '../data/natives.js';
import { GROUPS } from '../data/insects.js';
import { GRASS, kindOf, nicheOf, SPECIES } from '../data/species.js';
import { insectCensus } from './insects.js';
import { FOREST, TREES } from '../data/trees.js';
import { WATER } from '../data/water.js';
import { isDamp, isLand, isWet, lakesOf } from '../world/grid.js';
import { isHome } from './levels.js';
import { healthName } from './survey.js';
import { coverOf, grassRoom, isAlive, stageOf } from './trees.js';
import { NESTS } from '../data/nests.js';
import { isDependent, isInside } from './nests.js';
import { hasPuddle } from './runoff.js';
import { flowOf, groundAverages, mudOf, springsOf } from './ground.js';
import { airOf } from './atmosphere.js';
import { cloudName, cloudOf, isSnowing, isWet as isFalling, windOf, lightOf, seasonOf, weatherName } from './weather.js';

// Turns the state of the world into the rows of the dashboard. It only reads.
// Each section works out its rows when asked, so closed sections cost nothing.
//
// A row has a label and value, and may have: share (0 to 1, for a bar), details
// (pairs shown when it is opened), note, chart (numbers over time), and layer
// (the Blueprint heatmap that shows the same thing on the map).

const NAMES = { ...SPECIES, ...FISH };
const CAUSES = {
  cold: 'Cold', fire: 'Wildfire', sick: 'Sickness from crowding',
  hot: 'Heat',
  hunger: 'Hunger', thirst: 'Thirst', age: 'Old age', fox: 'Caught by a fox', owl: 'Caught by an owl', wolf: 'Caught by a wolf', perch: 'Eaten by a perch',
  oxygen: 'Too little oxygen', heat: 'Water too warm', stranded: 'Stranded by low water', light: 'Too much shade', water: 'Too little water', soil: 'Poor soil', disease: 'Disease', trampled: 'Trampled on a path', storm: 'Blown over by a storm', lightning: 'Struck by lightning',
};
for (const { id, name, diet } of Object.values(SPECIES)) if (diet.prey.length) CAUSES[id] ??= `Caught by ${withArticle(name)}`;
for (const { id, name, prey } of Object.values(FISH)) if (prey) CAUSES[id] ??= `Eaten by ${withArticle(name)}`;
const percent = (v) => `${Math.round(v * 100)}%`;
const count = (n) => Math.round(n).toLocaleString('en');
const sum = (list) => Object.values(list).reduce((a, b) => a + b, 0);
const plural = (id, n) => (n === 1 ? NAMES[id].name : NAMES[id].plural);
const named = (list) => Object.entries(list).sort((a, b) => b[1] - a[1]).map(([id, n]) => [plural(id, 2), count(n)]);

export function buildReport(world, survey, log) {
  const { cells, weather, water, clock, history } = world;
  const place = biomeOf(world), fishes = place.fish.map((id) => FISH[id]), treeKinds = place.trees.map((id) => TREES[id]);
  const chill = felt(world), inNiche = (niche) => place.animals.filter((id) => nicheOf(id) === niche);
  const land = cells.filter((_, i) => isLand(world, i));
  const known = place.animals.filter((id) => isHome(world, id));
  const alive = world.organisms.filter((o) => o.alive);
  const fish = world.fish.filter((o) => o.alive);
  const span = log.covered >= 24 ? 'last 24 hours' : log.covered ? `last ${log.covered} ${log.covered === 1 ? 'hour' : 'hours'}` : 'since opening';
  const tally = (list) => list.reduce((all, { speciesId }) => ({ ...all, [speciesId]: (all[speciesId] ?? 0) + 1 }), {});
  const past = (id) => history.map((sample) => sample[id] ?? 0);
  const average = (id) => survey.mean(survey.layer(id));

  function grassState() {
    const state = { healthy: 0, growing: 0, dying: 0, bare: 0, total: 0, most: 0 };
    const frost = chill < 0, parched = weather.water < CLIMATE.witherBelow, storm = Boolean(WEATHER[weather.type].beats);
    cells.forEach((cell, i) => {
      if (!isLand(world, i) || cell.grassMax === 0) return;
      state.total += cell.grass;
      state.most += grassRoom(cell);
      if (cell.grass <= GRASS.roots * 2) state.bare += 1;
      else if (frost || storm || (parched && !isDamp(world, i))) state.dying += 1;
      else if (cell.grass >= grassRoom(cell) * 0.85) state.healthy += 1;
      else state.growing += 1;
    });
    state.cells = state.healthy + state.growing + state.dying + state.bare;
    return state;
  }

  function vegetation() {
    const grass = grassState();
    const of = (n) => (grass.cells ? n / grass.cells : 0);
    const trees = land.filter((c) => isAlive(c.tree) && c.tree.growth > 0);
    const lakeCells = land.filter((c) => c.type === 'water');
    const living = insectCensus(world);
    const weed = lakeCells.length ? lakeCells.reduce((a, c) => a + c.algae, 0) / lakeCells.length : 0;
    const why = chill < 0 ? 'Frost is killing grass.' : WEATHER[weather.type].beats ? `The ${weather.type} is beating grass down.`
      : weather.water < CLIMATE.witherBelow ? 'Dry ground is withering grass away from water.' : 'Nothing is killing grass right now.';
    return [
      { id: 'trees', label: 'Trees', value: count(trees.length), layer: 'trees', details: treeKinds.map((t) => [t.plural, count(trees.filter((c) => c.tree.kind === t.id).length)]), note: 'See Forest for more.' },
      { id: 'grass', label: 'Grass', value: `${count(grass.cells)} squares`, share: grass.cells / land.length, layer: 'grass', details: [['Share of the land', percent(grass.cells / land.length)], ['Tall enough to graze', count(land.filter((c) => c.grassMax > 0 && c.grass >= GRASS.edibleAt).length)]] },
      { id: 'biomass', label: 'Grass biomass', value: percent(grass.most ? grass.total / grass.most : 0), share: grass.most ? grass.total / grass.most : 0, layer: 'grass',
        details: [['Grown', percent(grass.most ? log.total('grown') / grass.most : 0)], ['Eaten', percent(grass.most ? log.total('grazed') / grass.most : 0)], ['Withered', percent(grass.most ? log.total('withered') / grass.most : 0)]], note: `Of the most the land can carry, ${span}.` },
      { id: 'healthy', label: 'Full-grown grass', value: percent(of(grass.healthy)), share: of(grass.healthy), details: [['Squares', count(grass.healthy)]] },
      { id: 'growing', label: 'Growing grass', value: percent(of(grass.growing)), share: of(grass.growing), details: [['Squares', count(grass.growing)]] },
      { id: 'dying', label: 'Dying grass', value: percent(of(grass.dying)), share: of(grass.dying), tone: grass.dying ? 'bad' : '', details: [['Squares', count(grass.dying)]], note: why },
      { id: 'bare', label: 'Grazed bare', value: percent(of(grass.bare)), share: of(grass.bare), tone: of(grass.bare) > 0.15 ? 'warn' : '', details: [['Squares', count(grass.bare)]], note: 'Roots survive, so it can grow back.' },
      { id: 'flowers', label: 'Wildflowers', value: percent(living.share), share: living.share, layer: 'flowers', details: [['Squares with flowers', count(living.flowering)], ['Open now', percent(living.open)]], note: 'Of the soil. They need light, water and insects to spread.' },
      { id: 'insects', label: 'Insects', value: percent(living.crawlers), share: living.crawlers, details: Object.entries(GROUPS).map(([id, { name }]) => [name, percent(living[id])]), note: 'Of the most that could live here. Frogs, bears and many birds eat them.' },
      { id: 'pollination', label: 'Pollination', value: percent(living.visits), share: living.visits, layer: 'pollination', details: [['Bees', percent(living.bees)], ['Butterflies', percent(living.butterflies)]], note: 'Where few insects visit, many trees bear less fruit and flowers fade away.' },
      { id: 'others', label: 'Waterweed and fungi', value: percent(weed), share: weed, details: [['Waterweed in lakes', percent(weed)], ['Mushroom patches', count(land.filter((c) => c.type === 'soil' && c.fungi > 0.3).length)]] },
    ];
  }

  function forest() {
    const all = land.map((c) => c.tree).filter(Boolean);
    const living = all.filter((t) => isAlive(t) && t.growth > 0);
    const stages = living.reduce((sums, t) => ({ ...sums, [stageOf(t)]: (sums[stageOf(t)] ?? 0) + 1 }), {});
    const seeds = all.filter((t) => isAlive(t) && t.growth === 0).length;
    const dead = all.filter((t) => t.dead);
    const of = (n) => (living.length ? n / living.length : 0);
    const mean = (read) => of(living.reduce((a, t) => a + read(t), 0));
    const kinds = (list) => treeKinds.map((t) => [t.plural, list.filter((o) => o.kind === t.id)]).filter(([, l]) => l.length);
    const tallied = (list) => kinds(list).map(([name, l]) => [name, count(l.length)]);
    const age = (hours) => (hours >= yearDays(clock) * 24 ? `${(hours / 24 / yearDays(clock)).toFixed(1)} years` : `${Math.round(hours / 24)} days`);
    const healthy = living.filter((t) => t.health >= 60), young = living.filter((t) => ['sapling', 'young'].includes(stageOf(t))), mature = living.filter((t) => ['mature', 'old'].includes(stageOf(t)));
    const growing = living.filter((t) => t.growth < 1);
    const rate = growing.length ? growing.reduce((a, t) => a + t.grew, 0) / growing.length : 0;
    const cover = coverOf(world), health = mean((t) => t.health) / 100;
    const sprouts = log.each('sprout'), lost = log.each('treeDeath');
    const tone = (v) => (living.length && v < 0.45 ? 'bad' : living.length && v < 0.65 ? 'warn' : '');
    return [
      { id: 'all', label: 'Living trees', value: count(living.length), layer: 'trees', chart: history.filter((s) => s.trees !== undefined).map((s) => s.trees), details: tallied(living) },
      { id: 'healthy', label: 'Healthy trees', value: count(healthy.length), share: of(healthy.length), layer: 'forest', details: [['Struggling', count(living.length - healthy.length)], ['Diseased', count(living.filter((t) => t.disease > 0).length)]] },
      { id: 'young', label: 'Saplings and young', value: count(young.length), share: of(young.length), details: [['Seeds in the ground', count(seeds)], ['Saplings', count(stages.sapling ?? 0)], ['Young trees', count(stages.young ?? 0)]] },
      { id: 'mature', label: 'Mature trees', value: count(mature.length), share: of(mature.length), details: [['In their prime', count(stages.mature ?? 0)], ['Old', count(stages.old ?? 0)]] },
      { id: 'dead', label: 'Dead trees', value: count(dead.length), details: [['Standing', count(dead.filter((t) => t.wood > FOREST.falls).length)], ['Fallen', count(dead.filter((t) => t.wood <= FOREST.falls).length)], ...tallied(dead)], note: 'Dead wood rots and feeds the soil.' },
      { id: 'health', label: 'Average health', value: percent(health), share: health, tone: tone(health), layer: 'forest', details: kinds(living).map(([name, l]) => [name, percent(l.reduce((a, t) => a + t.health, 0) / l.length / 100)]) },
      { id: 'age', label: 'Average age', value: age(mean((t) => t.age)), details: kinds(living).map(([name, l]) => [name, age(l.reduce((a, t) => a + t.age, 0) / l.length)]), note: 'A year has 60 days.' },
      { id: 'rate', label: 'Growth rate', value: `${(rate * 100).toFixed(1)}% a day`, layer: 'growth', details: [['Still growing', count(growing.length)], ['Full-grown', count(living.length - growing.length)]], note: 'Of full size, for trees still growing. Cold, drought, shade and poor soil slow it.' },
      { id: 'density', label: 'Forest density', value: percent(cover), share: cover, layer: 'trees', details: [['Trees for 100 squares of soil', (cover * 100).toFixed(1)]] },
      { id: 'turnover', label: 'Sprouted and died', value: `+${count(sum(sprouts))} / −${count(sum(lost))}`, details: Object.entries(lost).sort((a, b) => b[1] - a[1]).map(([id, n]) => [CAUSES[id], count(n)]), note: `Total, ${span}.` },
    ];
  }

  function waterRows() {
    const { lakes } = lakesOf(world);
    const beds = land.filter((c) => c.type === 'water');
    const wet = beds.filter((c) => isWet(world, c));
    const depth = (list, level) => list.reduce((a, c) => a + Math.max(0, WATER_LEVEL + level - c.elevation), 0);
    const full = depth(beds, 0);
    const held = full ? depth(wet, water.level) / full : 0;
    const drinkers = alive.filter((o) => o.state === 'drink').length;
    const drought = weather.type === 'drought' ? 'Drought' : weather.water < CLIMATE.witherBelow ? 'Ground is dry' : water.level < -0.08 ? 'Lakes are low' : 'None';
    const rain = log.total('rain'), ground = groundAverages(world), mud = mudOf(world);
    return [
      { id: 'sources', label: 'Water sources', value: count(lakes.length), layer: 'water', details: [['Lakes and pools', count(lakes.filter((l) => !l.flows).length)], ['With a stream', count(lakes.filter((l) => l.flows).length)], ['Largest', `${Math.max(0, ...lakes.map((l) => l.cells.length))} squares`]] },
      { id: 'held', label: 'Available water', value: percent(held), share: Math.min(1, held), layer: 'water', details: [['Under water', `${count(wet.length)} of ${count(beds.length)} squares`], ['Water in the ground', percent(weather.water / CLIMATE.maxWater)], ['Water temperature', `${water.temperature.toFixed(1)} °C`], ['Ice on still water', water.ice ? `${percent(water.ice)}${water.frozen ? ', bears animals' : ''}` : 'None']], note: 'Compared with lakes at their normal level.' },
      { id: 'drunk', label: 'Water drunk', value: `${count(log.total('drunk') / 100)} full drinks`, details: [['Drinking now', count(drinkers)]], chart: log.hourly('drunk'), note: `By animals, ${span}. Drinking is too little to lower a lake.` },
      { id: 'refill', label: 'Rain refill', value: rain > 0 ? `+${percent(rain / (WATER.highest - WATER.lowest))}` : 'None', details: [['Hours of rain', count(log.hourly('rain').filter((v) => v > 0).length)]], chart: log.hourly('rain'), note: `Added to lakes and streams, ${span}, as a share of their full range.` },
      { id: 'puddles', label: 'Puddles', value: count(land.filter(hasPuddle).length), layer: 'moisture', details: [['Squares still soaked', count(land.filter((c) => c.soak > 0.3).length)]], note: 'Hard rain runs downhill and gathers in the low spots.' },
      { id: 'groundwater', label: 'Groundwater', value: percent(ground.deep), share: ground.deep, layer: 'groundwater', details: [['Springs running', count(springsOf(world).filter(({ runs }) => runs > 0.02).length)], ['Streams', `${percent(flowOf(world))} of usual`]], note: 'Rain that sank deep. It keeps springs and streams running in dry weather.' },
      { id: 'erosion', label: 'Soil washed away', value: ground.bare ? `${count(ground.bare)} squares` : 'None', tone: ground.bare > 25 ? 'warn' : '', layer: 'erosion', details: [['Soil left', percent(ground.earth)], ['Mud in the water', percent(mud)]], note: 'Hard rain takes soil from bare slopes. Grass and roots hold it.' },
      { id: 'drought', label: 'Drought', value: drought, tone: drought === 'None' ? '' : 'warn', details: [['Lake level', `${percent((water.level - WATER.lowest) / (WATER.highest - WATER.lowest))} of its range`], ['Water in the ground', percent(weather.water / CLIMATE.maxWater)]] },
    ];
  }

  function animals() {
    const here = tally(alive), swimming = tally(fish);
    const both = [...alive, ...fish];
    const births = log.each('birth'), deaths = log.each('death'), causes = log.each('cause');
    const state = (test) => { const list = both.filter(test); return { n: list.length, share: both.length ? list.length / both.length : 0, details: named(tally(list)) }; };
    const row = (id, label, test, note, tone) => { const { n, share, details } = state(test); return { id, label, value: count(n), share, tone: n ? tone : '', details, note }; };
    const weak = (o) => o.health < WEAK_BELOW, hungry = (o) => o.hunger >= HUNGRY_FROM, thirsty = (o) => (o.thirst ?? 0) >= THIRSTY_FROM;
    const room = Math.max(0, ...lakesOf(world).lakes.map((l) => l.cells.length));
    const gone = [...known.filter((id) => !here[id]), ...place.fish.filter((id) => !swimming[id] && room >= FISH[id].smallestLake)];
    return [
      ...known.map((id) => {
        const mine = alive.filter((o) => o.speciesId === id);
        const grown = mine.filter((o) => o.age >= SPECIES[id].maturity).length;
        return { id, label: SPECIES[id].plural, value: count(mine.length), chart: past(id), layer: 'animals', species: id, tone: mine.length ? '' : 'bad',
          details: [['Grown', count(grown)], ['Young', count(mine.length - grown)], ['Female', count(mine.filter((o) => o.sex === 'female').length)], ['Expecting', count(mine.filter((o) => o.pregnant).length)], ['Born', count(births[id] ?? 0)], ['Died', count(deaths[id] ?? 0)]], note: `Births and deaths: ${span}.` };
      }),
      { id: 'fish', label: 'Fish', value: count(fish.length), chart: past('fish'), layer: 'animals', species: 'fish', details: place.fish.map((id) => [FISH[id].plural, count(swimming[id] ?? 0)]) },
      { id: 'total', label: 'All animals', value: count(both.length), chart: history.map((s) => [...known, 'fish'].reduce((a, id) => a + (s[id] ?? 0), 0)), layer: 'animals', species: 'all', details: [['On land and in the air', count(alive.length)], ['In the water', count(fish.length)]] },
      { id: 'born', label: 'Births', value: count(sum(births)), details: named(births), note: `In the ${span}.`.replace('the since', 'time since') },
      { id: 'died', label: 'Deaths', value: count(sum(deaths)), details: Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([id, n]) => [CAUSES[id] ?? id, count(n)]), note: `In the ${span}.`.replace('the since', 'time since') },
      { id: 'homes', label: 'Homes', value: count(world.nests.filter((n) => n.built >= 1).length), details: [...Object.entries(NESTS).filter(([id]) => place.animals.includes(id)).map(([id, kind]) => [`${SPECIES[id].name} ${kind.plural.toLowerCase()}`, count(world.nests.filter((n) => n.speciesId === id && n.built >= 1).length)]), ['Being built', count(world.nests.filter((n) => n.built < 1).length)], ['At home now', count(alive.filter((o) => isInside(world, o)).length)]], note: `${SPECIES[inNiche('deer')[0]].plural} build no homes. They keep together as a herd.` },
      row('care', 'Raised by their mother', (o) => o.mother && isDependent(o), 'Young that are still fed and led by their mother.'),
      row('well', 'Healthy', (o) => !weak(o) && !hungry(o) && !thirsty(o), 'Strong, fed and watered.'),
      row('hungry', 'Hungry', hungry, `Hunger of ${HUNGRY_FROM} or more.`, 'warn'),
      row('thirsty', 'Thirsty', thirsty, `Thirst of ${THIRSTY_FROM} or more.`, 'warn'),
      row('weak', 'Weak', weak, `Health below ${WEAK_BELOW}. There is no illness in the simulation yet.`, 'bad'),
      { id: 'extinct', label: 'Died out', value: gone.length ? gone.map((id) => NAMES[id].plural).join(', ') : 'None', tone: gone.length ? 'bad' : '', details: gone.map((id) => [NAMES[id].plural, 'None left']) },
    ];
  }

  function balance() {
    const here = tally(alive);
    const hunters = known.filter((id) => SPECIES[id].diet.prey.length).reduce((a, id) => a + (here[id] ?? 0), 0);
    const [fox] = inNiche('fox'), [owl] = inNiche('owl');
    // Where hunters live on more than hares, all that they hunt counts.
    const varied = known.some((id) => kindOf(id) === 'Reptiles');
    const small = varied ? known.filter((id) => known.some((other) => SPECIES[other].diet.prey.includes(id))) : inNiche('rabbit');
    const prey = small.reduce((a, id) => a + (here[id] ?? 0), 0);
    const names = varied ? 'Prey' : small.map((id) => SPECIES[id].plural).join(' and '), lower = names.toLowerCase();
    const ratio = hunters ? prey / hunters : Infinity;
    const value = !hunters ? 'No predators' : ratio < (varied ? SHORT_OF_PREY / 2 : SHORT_OF_PREY) ? 'Too few prey' : ratio > FEW_HUNTERS ? 'Few predators' : 'Balanced';
    return { id: 'balance', label: 'Predators and prey', value, tone: value === 'Too few prey' ? 'warn' : '', layer: 'predators',
      details: [[names, count(prey)], ['Predators', count(hunters)], [`${names} for each`, hunters ? ratio.toFixed(1) : '–']], note: `${SPECIES[fox].plural} only breed with ${SPECIES[fox].preyPerPredator} ${lower} for each of them, and ${SPECIES[owl].plural.toLowerCase()} with ${SPECIES[owl].preyPerPredator}.` };
  }

  function health() {
    const kinds = known.filter((id) => alive.some((o) => o.speciesId === id)).length + place.fish.filter((id) => fish.some((o) => o.speciesId === id)).length;
    const row = (id, label, layer, details = [], note) => {
      const v = average(layer);
      return { id, label, value: percent(v), share: v, tone: v < 0.38 ? 'bad' : v < 0.5 ? 'warn' : '', layer, details, note };
    };
    const grass = grassState();
    const plants = grass.most ? grass.total / grass.most : 0;
    const areas = [...survey.layer('health')].filter((v) => !Number.isNaN(v)).map(healthName);
    const part = (name) => percent(areas.filter((a) => a === name).length / areas.length);
    return [
      row('overall', 'Whole forest', 'health', [['Healthy land', part('Healthy')], ['Stressed', part('Stressed')], ['Critical', part('Critical')]]),
      row('food', 'Food', 'food', [], 'Grass for the grazers around it, and weed in the water.'),
      row('water', 'Water', 'water', [], 'How close land is to water, and how damp it is.'),
      { id: 'plants', label: 'Vegetation', value: percent(plants), share: plants, tone: plants < 0.38 ? 'bad' : plants < 0.5 ? 'warn' : '', layer: 'grass', details: [], note: 'Grass standing now, out of the most the land can carry.' },
      row('soil', 'Soil fertility', 'soil', [['Dead matter rotting', land.reduce((a, c) => a + c.litter, 0).toFixed(1)]], 'Average nutrients in the ground.'),
      row('diversity', 'Biodiversity', 'diversity', [['Animal and fish species', count(kinds)]], 'Kinds of life found close to each other.'),
      balance(),
    ];
  }

  // Fog is what you would notice first, then dew.
  const airName = ({ fog, mist, dew, frost }) => (fog > 0.35 ? 'Fog' : mist > 0.35 ? 'Mist over water' : dew > 0.25 ? (frost > 0.5 ? 'Frost' : 'Dew') : 'Clear');

  function environment() {
    const air = airOf(world);
    const season = seasonOf(clock.day, world);
    const falling = isFalling(weather.type);
    return [
      { id: 'season', label: 'Season', value: season.name, details: [['Usual temperature', `${season.temperature} °C`]] },
      { id: 'weather', label: 'Weather', value: weatherName(weather), details: [['Clouds', `${cloudName(weather, world.clock.hour)}, ${percent(cloudOf(weather))}`], ['Wind', percent(windOf(weather))], ['Sunlight', percent(lightOf(weather))], ...(weather.forced ? [['Held in', 'God Mode']] : [['Changes in', `${Math.max(0, weather.hoursLeft)} hours`]])] },
      { id: 'humidity', label: 'Humidity', value: percent(air.humidity), share: air.humidity, details: [['Air', airName(air)], ['Fog', percent(air.fog)], ['Mist over water', percent(air.mist)], [air.frost > 0.5 ? 'Frost on plants' : 'Dew on plants', percent(air.dew)]] },
      { id: 'temperature', label: 'Temperature', value: `${weather.temperature.toFixed(1)} °C`, layer: 'temperature', details: [['Water', `${water.temperature.toFixed(1)} °C`], ['Snow cover', percent(weather.snow)]] },
      { id: 'rain', label: 'Rainfall', value: falling ? (isSnowing(weather) ? 'Snowing' : weatherName(weather)) : 'Dry', share: weather.rain, details: [['Strength', percent(weather.rain)], ['Puddles', count(land.filter(hasPuddle).length)], ['Wet leaves and stones', percent(weather.wet)], ['Hours of rain', count(log.hourly('rain').filter((v) => v > 0).length)]], chart: log.hourly('rain'), note: `Rain, ${span}.` },
      { id: 'time', label: 'Time', value: `Day ${clock.day}, ${String(clock.hour).padStart(2, '0')}:00`, details: [['Hours simulated', count(clock.tick)], ['Speed', `${world.speed}×`]] },
    ];
  }

  function activity() {
    const doing = (...states) => [...alive, ...fish].filter((o) => states.includes(o.state));
    const row = (id, label, list, note) => ({ id, label, value: count(list.length), details: named(tally(list)), note });
    const causes = log.each('cause');
    const killers = [...place.animals.filter((id) => SPECIES[id].diet.prey.length), ...place.fish.filter((id) => FISH[id].prey)];
    const caught = killers.reduce((a, id) => a + (causes[id] ?? 0), 0);
    const most = grassState().most || 1;
    return [
      row('eating', 'Eating now', doing('eat')),
      row('drinking', 'Drinking now', doing('drink')),
      row('hunting', 'Hunting now', doing('hunt')),
      row('sleeping', 'Asleep or resting', doing('sleep', 'rest')),
      row('sheltering', 'Hiding or sheltering', doing('hide', 'shelter', 'go_home', 'roost')),
      row('parenting', 'Raising young', doing('nurse', 'feed_young', 'follow')),
      { id: 'driven', label: 'Rivals chased off', value: count(log.total('driven')), details: named(tally(doing('guard'))), note: `Total, ${span}. ${SPECIES[inNiche('fox')[0]].plural} and ${SPECIES[inNiche('owl')[0]].plural.toLowerCase()} defend the land around their homes.` },
      { id: 'caught', label: 'Prey caught', value: count(caught), details: killers.map((id) => [`By ${NAMES[id].plural.toLowerCase()}`, count(causes[id] ?? 0)]), note: `Total, ${span}.` },
      { id: 'change', label: 'Births and deaths', value: `+${count(sum(log.each('birth')))} / −${count(sum(log.each('death')))}`, details: [], note: `Total, ${span}.` },
      { id: 'growth', label: 'Grass grown', value: percent(log.total('grown') / most), details: [], chart: log.hourly('grown'), note: `Of the most the land can carry, ${span}.` },
      { id: 'eaten', label: 'Grass eaten', value: percent(log.total('grazed') / most), details: [], chart: log.hourly('grazed'), note: `Of the most the land can carry, ${span}.` },
      { id: 'weed', label: 'Waterweed eaten', value: `${log.total('weedEaten').toFixed(1)} squares’ worth`, details: [], chart: log.hourly('weedEaten'), note: `By fish, ${span}.` },
      { id: 'treegrowth', label: 'Tree growth', value: `${log.total('treeGrown').toFixed(1)} trees’ worth`, details: [['New sprouts', count(sum(log.each('sprout')))]], chart: log.hourly('treeGrown'), note: `Compared with full-grown trees, ${span}.` },
    ];
  }

  return [
    { id: 'health', name: 'Ecosystem health', headline: () => healthName(average('health')), rows: health },
    { id: 'animals', name: 'Animals', headline: () => count(alive.length + fish.length), rows: animals },
    { id: 'forest', name: 'Forest', headline: () => `${count(land.filter((c) => isAlive(c.tree) && c.tree.growth > 0).length)} trees`, rows: forest },
    { id: 'vegetation', name: 'Vegetation', headline: () => { const g = grassState(); return `${percent(g.most ? g.total / g.most : 0)} grass`; }, rows: vegetation },
    { id: 'water', name: 'Water', headline: () => (weather.type === 'drought' ? 'Drought' : percent((water.level - WATER.lowest) / (WATER.highest - WATER.lowest))), rows: waterRows },
    { id: 'environment', name: 'Environment', headline: () => `${seasonOf(clock.day, world).name}, ${weatherName(weather).toLowerCase()}`, rows: environment },
    { id: 'activity', name: 'Activity', headline: () => `${count(alive.filter((o) => o.state === 'eat').length)} eating`, rows: activity },
  ];
}
