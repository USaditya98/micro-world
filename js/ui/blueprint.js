import { biomeOf } from '../data/biomes.js';
import { FISH } from '../data/fish.js';
import { LAYERS } from '../data/layers.js';
import { SPECIES } from '../data/species.js';
import { isUnlocked } from '../simulation/levels.js';
import { healthName, surveyWorld, WARMTH_RANGE } from '../simulation/survey.js';
import { setIcon } from './icons.js';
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

  const close = button('', () => toggle(false));
  setIcon(close, 'close', 'Back to normal view (Esc)');
  const layers = el('div', { className: 'layers' });
  layers.setAttribute('role', 'group');
  layers.setAttribute('aria-label', 'Heatmap');
  const layerButtons = LAYERS.map((item) => {
    const node = button(item.name, () => { layer = item; refresh(); });
    layers.append(node);
    return [node, item];
  });
  const filter = el('select', { id: 'heat-species' });
  filter.addEventListener('change', () => { species = filter.value; refresh(); });
  const filterRow = el('label', { className: 'heat-filter' }, 'Show', filter);
  const about = el('p', { className: 'heat-about' });
  const bar = el('div', { className: 'heat-bar' });
  const key = el('ul', { className: 'heat-key' });
  const areaTitle = el('h3');
  const areaText = el('p', { className: 'heat-about' });
  const rows = el('dl');
  const area = el('div', { className: 'heat-area' }, areaTitle, areaText, rows);
  const back = button('Back to normal view', () => toggle(false));
  back.className = 'primary small';
  panel.append(
    el('div', { className: 'heading' }, el('h2', { textContent: 'Blueprint Mode' }), close),
    layers, filterRow, about, bar, key, area, back,
  );

  const colorAt = (ramp, value) => {
    const k = ramp.findIndex(([at]) => at >= value);
    if (k === 0) return ramp[0][1];
    if (k < 0) return ramp.at(-1)[1];
    const [a, from] = ramp[k - 1], [b, to] = ramp[k];
    return `color-mix(in srgb, ${to} ${Math.round(((value - a) / (b - a)) * 100)}%, ${from})`;
  };

  function drawKey(survey) {
    about.textContent = layer.about;
    const { ramp } = layer;
    bar.style.background = `linear-gradient(90deg, ${ramp[0][1]}, ${ramp.map(([at, hex]) => `${hex} ${Math.min(100, Math.max(0, at * 100))}%`).join(', ')}, ${ramp.at(-1)[1]})`;
    const middle = layer.id === 'temperature' ? survey.averageDegrees() : 0;
    const warmth = [`${Math.round(middle - WARMTH_RANGE)} °C, cooler`, `${Math.round(middle)} °C, average`, `${Math.round(middle + WARMTH_RANGE)} °C, warmer`];
    key.replaceChildren(...layer.key.map(([at, label], i) => {
      const swatch = el('i');
      swatch.style.background = colorAt(ramp, at);
      return el('li', {}, swatch, layer.id === 'temperature' ? warmth[i] : label);
    }));
  }

  function worry({ values, wetShare }) {
    if (wetShare > 0.5) return values.health < 0.6 ? 'This water is short of oxygen or dirty.' : 'Fish have what they need here.';
    const shortages = [[values.food, 'food'], [values.soil, 'nutrients in the soil'], [Math.min(1, values.water * 1.5), 'water'], [values.diversity, 'different kinds of life']].sort((a, b) => a[0] - b[0]);
    return shortages[0][0] < 0.45 ? `Held back most by too little: ${shortages[0][1]}.` : 'Nothing is in short supply here.';
  }

  function drawArea(survey) {
    if (!place) {
      areaTitle.textContent = 'Inspect an area';
      areaText.textContent = wording('Click anywhere on the map to see its details.');
      rows.replaceChildren();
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
      ['Trees', found.trees ? `${found.trees}, health ${percent(values.forest)}` : 'None'],
      ['Tree growth', percent(values.growth)],
      ['Soil moisture', percent(values.moisture)],
      ['Sunlight', percent(values.sunlight)],
      ['Water', water],
      ['Food', percent(values.food)],
      ['Predators', values.predators < 0.05 ? 'Quiet' : `${percent(values.predators)} of peak`],
      ['Soil nutrients', percent(values.soil)],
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
    filterRow.hidden = layer.id !== 'animals';
    const open = filtersFor(world).filter(([id]) => id === 'all' || id === 'fish' || isUnlocked(world, id));
    if (filter.options.length !== open.length) filter.replaceChildren(...open.map(([value, textContent]) => el('option', { value, textContent })));
    if (!open.some(([id]) => id === species)) species = 'all';
    filter.value = species;
    const survey = surveyWorld(world, tracks);
    view.paintHeatmap(survey.layer(layer.id, layer.id === 'animals' ? species : 'all'), layer);
    drawKey(survey);
    drawArea(survey);
  }

  function toggle(next = !on) {
    if (next === on) return;
    on = next;
    panel.hidden = !on;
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
    setWorld(next) { toggle(false); world = next; tracks.follow(world); },
    // Call after every hour of simulation, and update once per frame.
    follow() { tracks.follow(world); stale = true; },
    // The map is redrawn a few times a second at most, however fast time runs.
    update(now) { if (on && stale && now - painted >= REFRESH_MS) refresh(); },
    // Opens a layer from elsewhere, such as the dashboard.
    showLayer(id, animals = 'all') {
      layer = LAYERS.find((item) => item.id === id);
      species = animals;
      toggle(true);
      refresh();
    },
    inspect(next) { place = next; refresh(); },
  };
}
