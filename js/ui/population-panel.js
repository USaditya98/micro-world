import { biomeOf } from '../data/biomes.js';
import { markOf, SPECIES } from '../data/species.js';
import { isUnlocked } from '../simulation/levels.js';
import { seasonOf } from '../simulation/weather.js';
import { setIcon } from './icons.js';

const SVG = 'http://www.w3.org/2000/svg';
const WIDTH = 280, HEIGHT = 90, PAD = 4;

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const shape = (tag, attributes) => {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  return node;
};
const when = (tick, world) => {
  const hours = tick + 8; // Worlds begin on day 1 at 08:00.
  const day = Math.floor(hours / 24) + 1;
  return `Day ${day}, ${seasonOf(day, world).name.toLowerCase()}`;
};

// All fish share one count, which is known from the start.
const SHOWN = { ...SPECIES, fish: { id: 'fish', name: 'Fish', plural: 'Fish' } };
// Worlds from before a species existed do not list it until it is added.
const isKnown = (world, id, count) => id === 'fish' || (isUnlocked(world, id) && (count > 0 || world.levels !== null || world.history.some((sample) => sample[id] > 0)));

// A count per species in the top bar. Clicking one opens its graph in the panel.
export function createPopulationPanel({ bar, panel, onSelectSpecies }) {
  let history = [];
  let counts = {};
  let openId = null;
  let hovered = null;
  let shown = null;
  let chips = [];

  // One for each animal of the place that this world is set in.
  const build = (world) => {
    bar.replaceChildren();
    chips = [...biomeOf(world).animals, 'fish'].map((id) => SHOWN[id]).map((species) => {
    const count = el('strong');
    const button = el('button', { type: 'button', className: 'chip' }, el('i', { className: `dot ${markOf(species.id)}` }), el('span', { textContent: species.short ?? species.plural }), count);
    button.setAttribute('aria-controls', panel.id);
    button.addEventListener('click', () => open(openId === species.id ? null : species.id));
    bar.append(button);
    return { species, count, button };
    });
  };

  const title = el('h2');
  const next = el('button', { type: 'button', className: 'small' });
  next.addEventListener('click', () => onSelectSpecies(openId));
  const close = el('button', { type: 'button' });
  setIcon(close, 'close', 'Close graph');
  close.addEventListener('click', () => {
    const { button } = chips.find(({ species }) => species.id === openId);
    open(null);
    button.focus();
  });
  const svg = shape('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', tabindex: 0, role: 'img' });
  const line = shape('polyline', {});
  const cursor = shape('line', { y1: 0, y2: HEIGHT, class: 'cursor', visibility: 'hidden' });
  svg.append(shape('line', { x1: 0, x2: WIDTH, y1: HEIGHT - PAD, y2: HEIGHT - PAD, class: 'base' }), line, cursor);
  const readout = el('span');
  const peakLabel = el('span');
  const table = el('table');
  const details = el('details', {}, el('summary', { textContent: 'Daily numbers, all animals' }), el('div', { className: 'scroll' }, table));
  details.addEventListener('toggle', drawTable);
  panel.append(
    el('div', { className: 'heading' }, title, close),
    svg,
    el('div', { className: 'readout' }, readout, peakLabel),
    next,
    details,
  );

  svg.addEventListener('pointermove', (event) => {
    const box = svg.getBoundingClientRect();
    const t = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    hover(Math.round(t * (history.length - 1)));
  });
  svg.addEventListener('pointerleave', () => hover(null));
  svg.addEventListener('blur', () => hover(null));
  svg.addEventListener('keydown', (event) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move) return;
    event.preventDefault();
    hover(Math.min(history.length - 1, Math.max(0, (hovered ?? history.length) + move)));
  });
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !openId || document.querySelector('dialog[open]')) return;
    // One press closes one thing: the graph first, then God Mode.
    event.stopImmediatePropagation();
    open(null);
  });
  window.addEventListener('resize', place);

  const xAt = (i) => (history.length > 1 ? (i / (history.length - 1)) * WIDTH : WIDTH);

  function open(id) {
    openId = id;
    hovered = null;
    panel.hidden = !id;
    for (const { species, button } of chips) button.setAttribute('aria-expanded', String(species.id === id));
    place();
    draw();
  }

  // Sits under the count that opened it, without leaving the window.
  function place() {
    if (!openId) return;
    const { button } = chips.find(({ species }) => species.id === openId);
    const area = panel.parentElement.getBoundingClientRect();
    const left = button.getBoundingClientRect().left - area.left;
    panel.style.left = `${Math.max(0, Math.min(left, area.width - panel.offsetWidth))}px`;
  }

  function hover(i) {
    hovered = i;
    drawReadout();
  }

  function drawReadout() {
    cursor.setAttribute('visibility', hovered === null ? 'hidden' : 'visible');
    if (hovered !== null) {
      cursor.setAttribute('x1', xAt(hovered));
      cursor.setAttribute('x2', xAt(hovered));
      const point = history[hovered];
      readout.textContent = `${when(point.tick, shown)}: ${point[openId]}`;
      return;
    }
    const days = Math.round((history.at(-1).tick - history[0].tick) / 24);
    readout.textContent = days < 1 ? 'Fills in as time passes' : `Last ${days} ${days === 1 ? 'day' : 'days'}`;
  }

  function drawTable() {
    if (!details.open || !openId) return;
    const daily = history.filter((p) => (p.tick + 8) % 24 < 6).slice(-30).reverse();
    const known = chips.filter(({ button }) => !button.hidden);
    const head = el('tr', {}, el('th', { textContent: 'Day' }), ...known.map(({ species }) => el('th', { textContent: species.plural })));
    table.replaceChildren(head, ...daily.map((p) => el('tr', {},
      el('td', { textContent: Math.floor((p.tick + 8) / 24) + 1 }),
      ...known.map(({ species }) => el('td', { textContent: p[species.id] })))));
  }

  function draw() {
    if (!openId) return;
    if (hovered !== null && hovered >= history.length) hovered = null;
    const species = SHOWN[openId];
    const values = history.map((p) => p[openId]);
    const peak = Math.max(1, ...values);
    const now = counts[openId];
    title.textContent = now ? `${now} ${(now === 1 ? species.name : species.plural).toLowerCase()}` : `No ${species.plural.toLowerCase()} left`;
    peakLabel.textContent = `Peak ${Math.max(...values)}`;
    next.textContent = `Select next ${species.name.toLowerCase()}`;
    next.disabled = !now;
    line.setAttribute('class', `line ${markOf(openId)}`);
    line.setAttribute('points', values.map((v, i) => `${xAt(i).toFixed(1)},${(HEIGHT - PAD - (v / peak) * (HEIGHT - PAD * 2)).toFixed(1)}`).join(' '));
    svg.setAttribute('aria-label', `${species.plural} over time: now ${now}, peak ${peak}. Use the left and right arrow keys to read values.`);
    drawReadout();
    drawTable();
  }

  return function update(world, population) {
    if (!shown || biomeOf(shown) !== biomeOf(world)) {
      if (openId) open(null);
      build(world);
    }
    shown = world;
    counts = population;
    // End the line at this moment, including edits made while paused.
    const { tick } = world.clock;
    history = [...world.history.filter((p) => p.tick !== tick), { tick, ...counts }];
    for (const { species, count, button } of chips) {
      const n = counts[species.id];
      button.hidden = !isKnown(world, species.id, n);
      count.textContent = n;
      button.classList.toggle('gone', n === 0);
      button.title = n ? `Show the ${species.plural.toLowerCase()} graph` : `No ${species.plural.toLowerCase()} left. Show the graph`;
    }
    bar.classList.toggle('many', chips.filter(({ button }) => !button.hidden).length > 6);
    if (openId && !isKnown(world, openId, counts[openId])) open(null);
    else draw();
  };
}
