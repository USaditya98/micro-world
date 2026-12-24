import { SPECIES } from '../data/species.js';
import { seasonOf } from '../simulation/weather.js';

const SVG = 'http://www.w3.org/2000/svg';
const WIDTH = 220, HEIGHT = 48, PAD = 4;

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
const when = (tick) => {
  const hours = tick + 8; // Worlds begin on day 1 at 08:00.
  const day = Math.floor(hours / 24) + 1;
  return `Day ${day}, ${seasonOf(day).name.toLowerCase()}`;
};

// One small chart per species. Rabbits far outnumber foxes, so each has its own
// scale rather than sharing an axis that would flatten the foxes.
export function createPopulationPanel(container, { onSelectSpecies }) {
  let history = [];
  let hovered = null;
  const readout = el('p', { className: 'readout' });
  const rows = Object.values(SPECIES).map((species) => {
    const count = el('strong');
    const button = el('button', { type: 'button', title: `Select the next ${species.name.toLowerCase()}` }, species.plural);
    button.addEventListener('click', () => onSelectSpecies(species.id));
    const top = el('span', { className: 'peak' });
    const svg = shape('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', tabindex: 0, role: 'img' });
    const base = shape('line', { x1: 0, x2: WIDTH, y1: HEIGHT - PAD, y2: HEIGHT - PAD, class: 'base' });
    const line = shape('polyline', { class: `line ${species.id}` });
    const cursor = shape('line', { y1: 0, y2: HEIGHT, class: 'cursor', visibility: 'hidden' });
    svg.append(base, line, cursor);
    container.append(el('div', { className: 'population' }, el('div', { className: 'heading' }, button, count), el('div', { className: 'chart' }, svg, top)));

    const pointAt = (event) => {
      const box = svg.getBoundingClientRect();
      const t = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
      hover(Math.round(t * (history.length - 1)));
    };
    svg.addEventListener('pointermove', pointAt);
    svg.addEventListener('pointerleave', () => hover(null));
    svg.addEventListener('blur', () => hover(null));
    svg.addEventListener('keydown', (event) => {
      const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!move) return;
      event.preventDefault();
      hover(Math.min(history.length - 1, Math.max(0, (hovered ?? history.length) + move)));
    });
    return { species, count, svg, line, cursor, top };
  });

  const table = el('table');
  const details = el('details', {}, el('summary', { textContent: 'Show daily numbers' }), el('div', { className: 'scroll' }, table));
  details.addEventListener('toggle', drawTable);
  container.append(readout, details);

  const xAt = (i) => (history.length > 1 ? (i / (history.length - 1)) * WIDTH : WIDTH);

  function hover(i) {
    hovered = i;
    for (const { cursor } of rows) {
      cursor.setAttribute('visibility', i === null ? 'hidden' : 'visible');
      if (i !== null) { cursor.setAttribute('x1', xAt(i)); cursor.setAttribute('x2', xAt(i)); }
    }
    drawReadout();
  }

  function drawReadout() {
    const point = hovered === null ? null : history[hovered];
    if (point) {
      const counts = rows.map(({ species }) => `${point[species.id]} ${species.plural.toLowerCase()}`).join(', ');
      readout.textContent = `${when(point.tick)}: ${counts}`;
      return;
    }
    const days = Math.round((history.at(-1).tick - history[0].tick) / 24);
    readout.textContent = days < 1 ? 'The graph fills in as time passes' : `Last ${days} ${days === 1 ? 'day' : 'days'}`;
  }

  function drawTable() {
    if (!details.open) return;
    const daily = history.filter((p) => (p.tick + 8) % 24 < 6).slice(-30).reverse();
    const head = el('tr', {}, el('th', { textContent: 'Day' }), ...rows.map(({ species }) => el('th', { textContent: species.plural })));
    table.replaceChildren(head, ...daily.map((p) => el('tr', {},
      el('td', { textContent: Math.floor((p.tick + 8) / 24) + 1 }),
      ...rows.map(({ species }) => el('td', { textContent: p[species.id] })))));
  }

  return function update(world, counts) {
    // End the line at this moment, including edits made while paused.
    const { tick } = world.clock;
    history = [...world.history.filter((p) => p.tick !== tick), { tick, ...counts }];
    if (hovered !== null && hovered >= history.length) hovered = null;
    for (const { species, count, svg, line, top } of rows) {
      const values = history.map((p) => p[species.id]);
      const peak = Math.max(1, ...values);
      count.textContent = counts[species.id] || 'None left';
      top.textContent = `Peak ${peak}`;
      line.setAttribute('points', values.map((v, i) => `${xAt(i).toFixed(1)},${(HEIGHT - PAD - (v / peak) * (HEIGHT - PAD * 2)).toFixed(1)}`).join(' '));
      svg.setAttribute('aria-label', `${species.plural} over time: now ${counts[species.id]}, peak ${peak}. Use the left and right arrow keys to read values.`);
    }
    drawReadout();
    drawTable();
  };
}
