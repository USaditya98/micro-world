import { BIOMES } from '../data/biomes.js';
import { FISH } from '../data/fish.js';
import { nicheOf, SPECIES } from '../data/species.js';
import { TREES } from '../data/trees.js';
import { createIslandPictures } from '../rendering/diorama.js';
import { PICTURES, setIcon } from './icons.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

// Where each island stands on the map, in hundredths of it, in the order of the path.
const PLACES = { savanna: [13, 25], temperate: [37.5, 22], himalaya: [62.5, 26], tundra: [87, 23], desert: [87, 74], australia: [62.500, 71], ghats: [37.5, 75], amazon: [13, 72] };
const TILE = { width: 440, height: 360 }, CARD = { width: 640, height: 400 };

// Height lines of an imagined country, as faint curves.
const CONTOURS = (() => {
  const hills = [[14, 30, 1], [50, 12, 1.3], [82, 40, 1.1], [30, 82, 1.2], [70, 86, 0.9]];
  return hills.flatMap(([x, y, wide], n) => Array.from({ length: 6 }, (_, k) => {
    const far = (4 + k * 4.2) * wide;
    const at = Array.from({ length: 48 }, (_unused, i) => {
      const a = (i / 48) * Math.PI * 2, r = far * (1 + 0.17 * Math.sin(3 * a + n * 2 + k * 0.22) + 0.1 * Math.sin(5 * a + n + k * 0.4));
      return `${(x + Math.cos(a) * r).toFixed(1)} ${(y + Math.sin(a) * r * 1.25).toFixed(1)}`;
    });
    return `M${at.join('L')}Z`;
  })).join('');
})();
const ROUTE = Object.values(PLACES).map(([x, y], i, all) => {
  if (!i) return `M${x} ${y}`;
  const [px, py] = all[i - 1];
  return `Q${(px + x) / 2 + (px === x ? 6 : 0)} ${(py + y) / 2 + (px === x ? 0 : i % 2 ? -9 : 9)} ${x} ${y}`;
}).join('');

// Pictures of the islands are taken one at a time, so that nothing stops moving, and kept.
const taken = {};
let waiting = null;
export function drawIslands(first) {
  waiting ??= (async () => {
    let camera = null;
    try {
      camera = createIslandPictures(TILE, CARD);
      for (const id of new Set([first, ...Object.keys(PLACES)])) {
        await new Promise((resolve) => { setTimeout(resolve, 30); });
        taken[id] = camera.take(id);
        document.dispatchEvent(new CustomEvent('island', { detail: id }));
      }
    } catch (error) {
      console.error('The islands could not be drawn', error);
    } finally {
      camera?.dispose();
    }
  })();
  return waiting;
}

function facts({ about, weather, seasons, animals, fish, trees }) {
  const named = (ids, list) => ids.map((id) => list[id].name).join(', ');
  const like = (niche) => SPECIES[animals.find((id) => nicheOf(id) === niche)].name;
  const rows = [
    ['Weather', weather], ['Wildlife', named(animals, SPECIES)], ['Fish', named(fish, FISH)], ['Trees', named(trees, TREES)],
    ['Food chain', `Grass → ${like('rabbit')} → ${like('fox')}. Grass → ${like('deer')} → ${like('wolf')}.`],
  ];
  return el('details', { className: 'more' }, el('summary', { textContent: 'More about this place' }),
    el('p', { textContent: about }),
    el('ul', { className: 'biome-seasons' }, ...seasons.map((season) => el('li', {}, el('span', { textContent: season.name }), el('strong', { textContent: `${season.temperature} °C` })))),
    el('dl', {}, ...rows.flatMap(([label, value]) => [el('dt', { textContent: label }), el('dd', { textContent: value })])));
}

// The map of real places. Picking an island only shows its card; nothing starts until its
// button is pressed. mine is the player's own world: { biome, day }, or null.
export function createBiomeMap({ picked, mine, onPick, onEnter, onContinue, onClose }) {
  const close = el('button', { type: 'button', className: 'map-close' });
  setIcon(close, 'close', 'Back');
  close.addEventListener('click', onClose);
  const globe = el('i', { className: 'mark' });
  globe.innerHTML = PICTURES.globe;

  const land = el('div', { className: 'map-land' });
  land.innerHTML = `<svg class="map-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="contour" d="${CONTOURS}"/><path class="route" d="${ROUTE}"/></svg>`;
  land.setAttribute('role', 'group');
  land.setAttribute('aria-label', 'Biome');
  const tiles = Object.entries(PLACES).map(([id, [x, y]]) => {
    const biome = BIOMES[id], own = mine?.biome === id;
    const node = el('button', { type: 'button', className: 'biome' }, el('span', { className: 'island' }), el('strong', { textContent: biome.name }), el('small', { textContent: own ? `Your world, day ${mine.day}` : biome.place }));
    node.dataset.biome = id;
    node.classList.toggle('own', own);
    node.style.left = `${x}%`;
    node.style.top = `${y}%`;
    node.addEventListener('click', () => choose(id));
    land.append(node);
    return [id, node];
  });

  const picture = el('div', { className: 'card-picture' }), body = el('div', { className: 'card-body' }), actions = el('div', { className: 'card-actions' });
  body.setAttribute('aria-live', 'polite');
  const card = el('section', { className: 'biome-card' }, picture, body, actions);
  card.setAttribute('aria-label', 'About the biome');

  function put(id) {
    const shots = taken[id];
    if (!shots) return;
    const node = tiles.find(([other]) => other === id)[1].firstChild;
    if (!node.firstChild) node.append(shots.tile);
    if (id === picked) picture.replaceChildren(shots.card);
  }
  function choose(id) {
    picked = id;
    onPick(id);
    const biome = BIOMES[id], own = mine?.biome === id;
    for (const [other, node] of tiles) node.setAttribute('aria-pressed', String(other === id));
    picture.replaceChildren();
    picture.style.setProperty('--ground', biome.look.ground.grassLow ?? '#a9b867');
    put(id);
    body.scrollTop = 0;
    const lines = [['Difficulty', biome.difficulty, biome.difficulty.toLowerCase()], ['Climate', biome.kind], ['Flora', `${biome.trees.length} species`], ['Fauna', `${biome.animals.length + biome.fish.length} species`]];
    body.replaceChildren(el('h3', { textContent: biome.name }), el('p', { className: 'biome-place', textContent: biome.place }),
      el('dl', { className: 'brief' }, ...lines.flatMap(([label, value, name = '']) => [el('dt', { textContent: label }), el('dd', { textContent: value, className: name })])), facts(biome));
    const enter = el('button', { type: 'button', className: own ? 'enter second' : 'enter', textContent: own ? 'Start a new one here' : 'Enter biome  →' });
    enter.addEventListener('click', () => onEnter(id));
    actions.replaceChildren(enter);
    if (own) {
      const go = el('button', { type: 'button', className: 'enter', textContent: `Continue, day ${mine.day}  →` });
      go.addEventListener('click', onContinue);
      actions.prepend(go);
    }
  }
  const node = el('div', { className: 'world-select' }, el('header', { className: 'map-head' }, globe, el('h2', { textContent: 'World select' }), close), land, card);
  const arrived = ({ detail }) => { if (node.isConnected) put(detail); else document.removeEventListener('island', arrived); };
  document.addEventListener('island', arrived);
  choose(picked);
  for (const id of Object.keys(taken)) put(id);
  return { node, focus: () => tiles.find(([id]) => id === picked)[1] };
}
