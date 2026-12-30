import { biomeOf } from '../data/biomes.js';
import { FISH } from '../data/fish.js';
import { cutsOf, LAYER_GROUPS, LAYERS } from '../data/layers.js';
import { SPECIES } from '../data/species.js';
import { isHome } from '../simulation/levels.js';
import { healthName, surveyWorld, WARMTH_RANGE } from '../simulation/survey.js';
import { setIcon } from './icons.js';
import { MAP_ART } from './map-art.js';
import { figuresFor, trendOf } from './map-figures.js';
import { wording } from './touch.js';

const REFRESH_MS = 300;
const filtersFor = (world) => [['all', 'All'], ...biomeOf(world).animals.map((id) => [id, SPECIES[id].plural]), ['fish', 'Fish']];

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const button = (textContent, onClick) => {
  const node = el('button', { type: 'button', textContent });
  node.addEventListener('click', onClick);
  return node;
};
const percent = (value) => (Number.isNaN(value) ? '–' : `${Math.round(value * 100)}%`);
const degrees = (value) => `${value.toFixed(1)} °C`;

// Heatmaps of the forest, for looking only: nothing here changes the world or
// whether time is running.
export function createBlueprint({ panel, view, tracks, onToggle }) {
  let world = null, on = false, layer = LAYERS[0], species = 'all', place = null;
  let stale = false, painted = 0;

  // The maps that were looked at, for going back and forth between them.
  let trail = [LAYERS[0].id], step = 0, only = null, marks = [], markedFor = '';
  const layerOf = (id) => LAYERS.find((item) => item.id === id);
  const groupOf = (item) => LAYER_GROUPS.find((group) => group.layers.includes(item.id));

  const close = button('', () => toggle(false));
  close.className = 'shut';
  setIcon(close, 'close', 'Back to normal view (Esc)');
  const before = button('', () => walk(-1)), after = button('', () => walk(1));
  setIcon(before, 'undo', 'Previous map');
  setIcon(after, 'redo', 'Next map');
  const art = (id, className = 'map-art') => el('span', { className, innerHTML: MAP_ART[id] });

  const tabs = el('div', { className: 'map-tabs' });
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Subject');
  const tabButtons = LAYER_GROUPS.map((group) => {
    const node = button('', () => { if (group !== groupOf(layer)) show(layerOf(group.layers[0])); });
    node.append(art(group.id), group.name);
    tabs.append(node);
    return [node, group];
  });
  const groupTitle = el('h3', { className: 'map-title' });
  const layers = el('div', { className: 'layers' });
  layers.setAttribute('role', 'group');
  layers.setAttribute('aria-label', 'Heatmap');
  const layerButtons = LAYER_GROUPS.flatMap((group) => group.layers.map(layerOf)).map((item) => {
    const node = button('', () => show(item));
    node.classList.add(item.id);
    node.append(art(item.id), el('span', { className: 'words' }, el('span', { textContent: item.name }), el('small', { textContent: 'Show Heatmap' })));
    layers.append(node);
    return [node, item];
  });
  const filter = el('select', { id: 'heat-species' });
  filter.addEventListener('change', () => { species = filter.value; refresh(); });
  const filterRow = el('label', { className: 'heat-filter' }, 'Show', filter);
  const figures = el('div', { className: 'map-figures' });
  const bar = el('div', { className: 'heat-bar' });
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Show one part of the scale');
  const steps = [0, 1, 2].map((i) => {
    const label = el('span'), node = button('', () => { only = only === i ? null : i; refresh(); });
    node.append(el('i'), label);
    bar.append(node);
    return node;
  });
  const about = el('p', { className: 'heat-about' });
  const areaTitle = el('h3');
  const areaText = el('p', { className: 'heat-about' });
  const rows = el('dl');
  const area = el('div', { className: 'heat-area' }, areaTitle, areaText, rows);
  const others = el('div', { className: 'panel map-others' });
  panel.append(
    el('div', { className: 'heading' }, art('title', 'map-art large'), el('div', { className: 'map-name' }, el('h2', { textContent: 'Blueprint Mode' }), el('p', {}, 'Data View • ', el('b', { textContent: 'ON' }))), before, after, close),
    tabs, groupTitle, layers, filterRow, figures, el('h3', { className: 'map-title', textContent: 'Heatmap Control' }), bar, about, area,
  );
  others.hidden = true;
  panel.after(others);

  function show(item) {
    if (item === layer) return;
    trail = [...trail.slice(0, step + 1), item.id].slice(-30);
    step = trail.length - 1;
    layer = item;
    only = null;
    refresh();
  }
  function walk(by) {
    if (!trail[step + by]) return;
    step += by;
    layer = layerOf(trail[step]);
    only = null;
    refresh();
  }

  const colorAt = (ramp, value) => {
    const k = ramp.findIndex(([at]) => at >= value);
    if (k === 0) return ramp[0][1];
    if (k < 0) return ramp.at(-1)[1];
    const [a, from] = ramp[k - 1], [b, to] = ramp[k];
    return `color-mix(in srgb, ${to} ${Math.round(((value - a) / (b - a)) * 100)}%, ${from})`;
  };

  function drawKey(survey) {
    const [low, high] = cutsOf(layer).map((cut) => Math.round(cut * 100));
    const middle = layer.id === 'temperature' ? survey.averageDegrees() : 0, reach = WARMTH_RANGE * 0.4;
    const spans = layer.id === 'temperature'
      ? [`Cooler (below ${Math.round(middle - reach)} °C)`, 'Average', `Warmer (above ${Math.round(middle + reach)} °C)`]
      : layer.key.map(([, label], i) => (layer.id === 'water' ? label : `${label} (${[`0-${low}`, `${low + 1}-${high}`, `${high + 1}-100`][i]}%)`));
    steps.forEach((node, i) => {
      node.firstChild.style.background = colorAt(layer.ramp, layer.key[i][0]);
      node.lastChild.textContent = spans[i];
      node.setAttribute('aria-pressed', String(only === i));
      node.classList.toggle('faint', only !== null && only !== i);
      node.title = only === i ? 'Show the whole map' : 'Show only this on the map';
    });
    about.textContent = `${layer.about} ${wording(place ? 'Right-drag to rotate the view.' : 'Click the land to inspect a place.')}`;
  }

  function drawFigures(survey, values) {
    const [title, facts] = figuresFor(layer.id, species, world, survey, values);
    const now = `${layer.id} ${species}`, { tick } = world.clock, value = survey.mean(values);
    if (now !== markedFor) { markedFor = now; marks = []; }
    if (marks.at(-1)?.tick === tick) marks.at(-1).value = value; else marks.push({ tick, value });
    marks = marks.filter((mark) => mark.tick > tick - 25);
    // Animals and hunters are drawn beside the busiest spot, so their average tells nothing.
    const [trend, way] = trendOf(marks), told = ['animals', 'predators'].includes(layer.id) ? facts : [...facts, ['Trend', trend]];
    figures.replaceChildren(el('h3', { textContent: title }), el('p', {}, ...told.map(([name, text]) => el('span', {}, `${name}: `, el('b', { className: name === 'Trend' ? way : '', textContent: text })))));
  }

  function drawOthers() {
    const next = LAYER_GROUPS[(LAYER_GROUPS.indexOf(groupOf(layer)) + 1) % LAYER_GROUPS.length];
    others.replaceChildren(el('span', { textContent: 'Switch categories:' }), ...next.layers.map((id) => button(layerOf(id).name, () => show(layerOf(id)))));
  }

  function worry({ values, wetShare }) {
    if (wetShare > 0.5) return values.health < 0.6 ? 'This water is short of oxygen or dirty.' : 'Fish have what they need here.';
    const shortages = [[values.food, 'food'], [values.soil, 'nutrients in the soil'], [Math.min(1, values.water * 1.5), 'water'], [values.diversity, 'different kinds of life']].sort((a, b) => a[0] - b[0]);
    return shortages[0][0] < 0.45 ? `Held back most by too little: ${shortages[0][1]}.` : 'Nothing is in short supply here.';
  }

  function drawArea(survey) {
    area.hidden = !place;
    if (!place) {
      view.showBrush([]);
      return;
    }
    const found = survey.inspect(place.x, place.y);
    const { values, counts } = found;
    areaTitle.textContent = `${healthName(values.health)} area, ${percent(values.health)}`;
    areaText.textContent = worry(found);
    const names = { ...SPECIES, ...FISH };
    const living = Object.entries(counts).map(([id, n]) => `${n} ${(n === 1 ? names[id].name : names[id].plural).toLowerCase()}`);
    const water = found.toWater === 0 ? 'Here' : Number.isFinite(found.toWater) ? `${found.toWater} ${found.toWater === 1 ? 'step' : 'steps'} away` : 'None in reach';
    rows.replaceChildren(...[
      ['Grass', percent(values.grass)],
      ['Flowers', percent(values.flowers)],
      ['Pollination', percent(values.pollination)],
      ['Trees', found.trees ? `${found.trees}, health ${percent(values.forest)}` : 'None'],
      ['Tree growth', percent(values.growth)],
      ['Soil moisture', percent(values.moisture)],
      ['Sunlight', percent(values.sunlight)],
      ['Water', water],
      ['Food', percent(values.food)],
      ['Predators', values.predators < 0.05 ? 'Quiet' : `${percent(values.predators)} of peak`],
      ['Animal trails', percent(values.trails)],
      ['Groundwater', percent(values.groundwater)],
      ['Soil nutrients', percent(values.soil)],
      ['Soil depth', percent(values.erosion * 2)],
      ['Temperature', degrees(found.degrees)],
      ['Kinds of life', `${found.kinds} of ${found.possibleKinds}`],
      ['Animals nearby', living.join(', ') || 'None'],
    ].flatMap(([term, value]) => [el('dt', { textContent: term }), el('dd', { textContent: value })]));
    view.showBrush(found.cells);
  }

  function refresh() {
    if (!on) return;
    stale = false;
    painted = performance.now();
    for (const [node, item] of layerButtons) node.setAttribute('aria-pressed', String(item === layer));
    const group = groupOf(layer);
    for (const [node, item] of layerButtons) node.hidden = !group.layers.includes(item.id);
    for (const [node, item] of tabButtons) node.setAttribute('aria-pressed', String(item === group));
    groupTitle.textContent = group.title;
    before.disabled = step === 0;
    after.disabled = step === trail.length - 1;
    filterRow.hidden = layer.id !== 'animals';
    const open = filtersFor(world).filter(([id]) => id === 'all' || id === 'fish' || isHome(world, id));
    if (filter.options.length !== open.length) filter.replaceChildren(...open.map(([value, textContent]) => el('option', { value, textContent })));
    if (!open.some(([id]) => id === species)) species = 'all';
    filter.value = species;
    const survey = surveyWorld(world, tracks);
    const values = survey.layer(layer.id, layer.id === 'animals' ? species : 'all');
    const [low, high] = cutsOf(layer), part = (v) => (v <= low ? 0 : v <= high ? 1 : 2);
    view.paintHeatmap(only === null ? values : values.map((v) => (part(v) === only ? v : NaN)), layer);
    drawFigures(survey, values);
    drawKey(survey);
    drawOthers();
    drawArea(survey);
  }

  function toggle(next = !on) {
    if (next === on) return;
    on = next;
    panel.hidden = others.hidden = !on;
    only = null;
    marks = [];
    place = null;
    view.setBlueprint(on);
    if (on) refresh();
    else view.showBrush([]);
    onToggle(on);
  }

  window.addEventListener('keydown', (event) => {
    if (on && event.key === 'Escape' && !document.querySelector('dialog[open]')) toggle(false);
  });

  return {
    toggle,
    get on() { return on; },
    get layer() { return layer.id; },
    setWorld(next) { toggle(false); world = next; tracks.follow(world); },
    // Call after every hour of simulation, and update once per frame.
    follow() { tracks.follow(world); stale = true; },
    // The map is redrawn a few times a second at most, however fast time runs.
    update(now) { if (on && stale && now - painted >= REFRESH_MS) refresh(); },
    // Opens a layer from elsewhere, such as the dashboard.
    showLayer(id, animals = 'all') {
      species = animals;
      toggle(true);
      show(layerOf(id));
      refresh();
    },
    inspect(next) { place = next; refresh(); },
  };
}
