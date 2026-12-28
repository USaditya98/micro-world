import { biomeOf } from '../data/biomes.js';
import { PICTURES } from '../data/pictures.js';
import { markOf, SPECIES } from '../data/species.js';
import { HEREDITY, TRAITS } from '../data/traits.js';
import { describeKinds, diversityOf } from '../simulation/traits.js';
import { isHome } from '../simulation/levels.js';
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
const isKnown = (world, id, count) => id === 'fish' || (isHome(world, id) && (count > 0 || world.levels !== null || world.history.some((sample) => sample[id] > 0)));

// One button in the top bar shows how many animals there are. It opens a list of every
// species, so the bar keeps its size however many there are. Each one opens its graph.
export function createPopulationPanel({ bar, panel, onSelectSpecies, onExplore }) {
  let history = [];
  let counts = {};
  let isOpen = false; // The card shows the list, or the graph of openId.
  let openId = null;
  let hovered = null;
  let shown = null;
  let rows = [];

  const total = el('strong');
  const paw = el('i', { className: 'paw' });
  setIcon(paw, 'paw', '');
  const main = el('button', { type: 'button', className: 'chip', id: 'animals' }, paw, el('span', { textContent: 'Animals' }), total, el('i', { className: 'arrow' }));
  main.setAttribute('aria-controls', panel.id);
  main.setAttribute('aria-expanded', 'false');
  main.addEventListener('click', () => { if (isOpen) shut(); else if (shown) open(null); });
  bar.append(main);
  const list = el('div', { className: 'species' });

  // One for each animal of the place that this world is set in.
  const build = (world) => {
    rows = [...biomeOf(world).animals, 'fish'].map((id) => SHOWN[id]).map((species) => {
      const count = el('strong');
      const bar = el('i');
      const picture = el('span', { className: 'picture', textContent: PICTURES[species.id] });
      picture.setAttribute('aria-hidden', 'true');
      const button = el('button', { type: 'button' }, picture, el('span', { textContent: species.plural }), el('span', { className: 'meter' }, bar), count);
      button.addEventListener('click', () => { open(species.id); back.focus(); });
      return { species, count, bar, button };
    });
    list.replaceChildren(...rows.map(({ button }) => button));
  };

  const title = el('h2');
  const next = el('button', { type: 'button', className: 'small' });
  next.addEventListener('click', () => onSelectSpecies(openId));
  const about = el('button', { type: 'button', className: 'small', textContent: 'See it in 3D, with facts' });
  about.addEventListener('click', () => onExplore(openId));
  const close = el('button', { type: 'button' });
  setIcon(close, 'close', 'Close');
  close.addEventListener('click', () => { shut(); main.focus(); });
  const back = el('button', { type: 'button' });
  setIcon(back, 'back', 'Back to all animals');
  back.addEventListener('click', () => toList());
  const svg = shape('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'none', tabindex: 0, role: 'img' });
  const line = shape('polyline', {});
  const cursor = shape('line', { y1: 0, y2: HEIGHT, class: 'cursor', visibility: 'hidden' });
  svg.append(shape('line', { x1: 0, x2: WIDTH, y1: HEIGHT - PAD, y2: HEIGHT - PAD, class: 'base' }), line, cursor);
  const readout = el('span');
  const peakLabel = el('span');
  const table = el('table');
  const details = el('details', {}, el('summary', { textContent: 'Daily numbers, all animals' }), el('div', { className: 'scroll' }, table));
  details.addEventListener('toggle', drawTable);
  // How a species changes over the generations.
  const genes = el('div', { className: 'genes' });
  const graph = el('div', { className: 'graph' }, svg, el('div', { className: 'readout' }, readout, peakLabel), next, about, genes, details);
  panel.append(el('div', { className: 'heading' }, back, title, close), list, graph);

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
    if (event.key !== 'Escape' || !isOpen || document.querySelector('dialog[open]')) return;
    // One press closes one thing: the graph, then the list, then God Mode.
    event.stopImmediatePropagation();
    if (openId) toList();
    else shut();
  });
  window.addEventListener('resize', place);

  const xAt = (i) => (history.length > 1 ? (i / (history.length - 1)) * WIDTH : WIDTH);

  // Without a species, the list of all of them.
  function open(id) {
    if (!isOpen) sort();
    isOpen = true;
    openId = id;
    hovered = null;
    panel.hidden = false;
    list.hidden = Boolean(id);
    panel.classList.toggle('listing', !id);
    graph.hidden = back.hidden = !id;
    main.setAttribute('aria-expanded', 'true');
    panel.scrollTop = 0;
    place();
    draw();
  }
  // The largest group first. Only when the list opens, so nothing moves under the mouse.
  function sort() {
    list.append(...[...rows].sort((a, b) => counts[b.species.id] - counts[a.species.id]).map(({ button }) => button));
  }
  function shut() {
    isOpen = false;
    openId = null;
    panel.hidden = true;
    main.setAttribute('aria-expanded', 'false');
  }
  function toList() {
    const { button } = rows.find(({ species }) => species.id === openId);
    open(null);
    button.focus();
  }

  // Sits under its button, without leaving the window.
  function place() {
    if (!isOpen || !shown) return;
    const area = panel.parentElement.getBoundingClientRect();
    const left = main.getBoundingClientRect().left - area.left;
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
    const known = rows.filter(({ button }) => !button.hidden);
    const head = el('tr', {}, el('th', { textContent: 'Day' }), ...known.map(({ species }) => el('th', { textContent: species.plural })));
    table.replaceChildren(head, ...daily.map((p) => el('tr', {},
      el('td', { textContent: Math.floor((p.tick + 8) / 24) + 1 }),
      ...known.map(({ species }) => el('td', { textContent: p[species.id] })))));
  }

  function drawGenes() {
    const kind = describeKinds(shown)[openId];
    genes.hidden = !kind;
    if (!kind) return;
    const first = shown.evolution?.find(({ kinds }) => kinds[openId]);
    const then = first?.kinds[openId];
    const compared = then && first.day < shown.clock.day;
    const percent = (share = 0) => Math.round(share * 100);
    const traits = Object.entries(TRAITS).map(([id, { name, about }]) => ({ name, about, now: percent(kind.traits[id]), was: percent(then?.traits[id]) }))
      .filter(({ now, was }) => now || (compared && was)).sort((a, b) => b.now - a.now);
    const looks = compared ? [
      Math.abs(kind.size - then.size) >= 0.1 && (kind.size > then.size ? 'larger' : 'smaller'),
      Math.abs(kind.shade - then.shade) >= 0.1 && (kind.shade > then.shade ? 'paler' : 'darker'),
    ].filter(Boolean) : [];
    const diversity = diversityOf(shown.organisms.filter((o) => o.alive && o.speciesId === openId));
    const varied = diversity >= 0.75 ? 'high' : diversity >= HEREDITY.narrow ? 'fair' : 'low. Newcomers bring fresh genes';
    genes.replaceChildren(
      el('h3', { textContent: `Traits, generation ${Math.round(kind.generation)}` }),
      ...traits.map(({ name, about, now, was }) => {
        const bar = el('i');
        bar.style.width = `${now}%`;
        const by = compared ? now - was : 0;
        const row = el('div', { className: 'gene', title: `${name}: ${about}` }, el('span', { textContent: name }), el('span', { className: 'meter' }, bar), el('strong', { textContent: `${now}%` }), el('small', { textContent: by ? `${by > 0 ? '+' : '−'}${Math.abs(by)}` : '' }));
        return row;
      }),
      ...(traits.length ? [] : [el('p', { textContent: 'None of them has a special trait.' })]),
      el('p', { textContent: compared ? `Change since day ${first.day}.${looks.length ? ` They have become ${looks.join(' and ')}.` : ''}` : 'Changes show here as generations pass.' }),
      el('p', { textContent: `Family variety is ${varied}.` }),
    );
  }

  const animalsNow = () => rows.reduce((sum, { species }) => sum + counts[species.id], 0);

  function drawList() {
    title.textContent = `Animal Population (${animalsNow()} total)`;
    const most = Math.max(1, ...rows.map(({ species }) => counts[species.id]));
    const { tick } = shown.clock;
    // How each has changed since this time yesterday.
    const before = history.findLast((p) => p.tick <= tick - 24);
    for (const { species, count, bar, button } of rows) {
      const n = counts[species.id];
      const by = before ? n - (before[species.id] ?? 0) : 0;
      count.textContent = n;
      bar.style.width = n ? `${Math.max(4, (n / most) * 100)}%` : '0';
      button.classList.toggle('gone', n === 0);
      button.title = `Show the ${species.plural.toLowerCase()} graph${n === 0 ? '. None left' : by ? `. ${by > 0 ? '+' : '−'}${Math.abs(by)} in the last day` : ''}`;
    }
  }

  function draw() {
    if (!isOpen || !shown) return;
    if (!openId) { drawList(); return; }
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
    drawGenes();
    drawTable();
  }

  function update(world, population) {
    if (!shown || biomeOf(shown) !== biomeOf(world)) {
      shut();
      build(world);
    }
    shown = world;
    counts = population;
    // End the line at this moment, including edits made while paused.
    const { tick } = world.clock;
    history = [...world.history.filter((p) => p.tick !== tick), { tick, ...counts }];
    for (const { species, button } of rows) button.hidden = !isKnown(world, species.id, counts[species.id]);
    const gone = rows.filter(({ species, button }) => !button.hidden && counts[species.id] === 0).map(({ species }) => species.plural.toLowerCase());
    total.textContent = `(${animalsNow()})`;
    main.classList.toggle('lost', gone.length > 0);
    main.title = gone.length ? `None left: ${gone.join(', ')}. Show all animals` : 'Show all animals';
    if (openId && !isKnown(world, openId, counts[openId])) open(null);
    else draw();
  }
  update.close = shut;
  return update;
}
