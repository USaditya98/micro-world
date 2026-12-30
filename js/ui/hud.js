import { drawIcon } from './icons.js';

// The frame around the land: the rail of tools on the left, the dock below, and small
// lists that open from the top bar.
const KEY = 'micro-world-rail';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const TOOLS = [
  ['build', 'Build', 'tools', 'Ponds, rocks and clearing'],
  ['fauna', 'Fauna', 'paw', 'Animals and fish'],
  ['flora', 'Flora', 'leaf', 'Trees and grass'],
  ['terrain', 'Terrain', 'peaks', 'The shape of the land'],
  ['weather', 'Weather', 'cloud', 'Sky and seasons'],
  ['quests', 'Quests', 'scroll', 'What to do next'],
];
const VILLAGE_TOOLS = [
  ['village', 'Village', 'home', 'Village Builder: houses, food, work and public places'],
  ['zoning', 'Zoning', 'brush', 'What the land around the village is for'],
  ['resources', 'Resources', 'boxes', 'Goods, and trade for gold'],
  ['villagers', 'Villagers', 'people', 'Who lives and works here'],
  ['goals', 'Quests', 'scroll', 'What to do next'],
  ['diorama', 'Diorama', 'globe', 'Nothing but your village on the screen, to look at and to photograph (P)'],
];
const idsOf = (tools) => tools.map(([id]) => id);
// What the rail leaves out in a village, and in every other world.
export const RAIL = { village: idsOf(TOOLS), others: idsOf(VILLAGE_TOOLS) };

// The rail folds away to a small handle, and stays so until it is opened again.
export function createRail({ root, onPick }) {
  let folded = false;
  try { folded = localStorage.getItem(KEY) === 'folded'; } catch { /* Open, at worst. */ }
  const buttons = new Map([...TOOLS, ...VILLAGE_TOOLS].map(([id, name, icon, about]) => {
    const node = el('button', { type: 'button', title: about }, drawIcon(icon), el('span', { textContent: name }));
    node.dataset.tool = id;
    node.addEventListener('click', () => onPick(id));
    return [id, node];
  }));
  const list = el('div', { className: 'rail-list' }, ...buttons.values());
  const handle = el('button', { type: 'button', className: 'rail-handle' }, drawIcon('back'));
  root.append(list, handle);
  function fold(next) {
    folded = next;
    list.hidden = folded;
    root.classList.toggle('folded', folded);
    handle.title = folded ? 'Show the tools' : 'Hide the tools';
    handle.setAttribute('aria-label', handle.title);
    handle.setAttribute('aria-expanded', String(!folded));
  }
  handle.addEventListener('click', () => {
    fold(!folded);
    try { localStorage.setItem(KEY, folded ? 'folded' : 'open'); } catch { /* Not essential. */ }
  });
  fold(folded);
  return {
    unfold: () => fold(false),
    // open: the tools that are open now. flagged: those that need a look. hidden: not of use here.
    show({ open, flagged, hidden }) {
      for (const [id, node] of buttons) {
        node.setAttribute('aria-pressed', String(open.includes(id)));
        node.classList.toggle('flag', flagged.includes(id) && !open.includes(id));
        node.hidden = hidden.includes(id);
      }
    },
  };
}

// Each with a short name for phones.
const ACTIONS = [
  ['inspect', 'Inspect', 'search', 'Click anything to see how it is doing', 'Inspect'],
  ['plant', 'Plant Tree', 'sprig', 'Plant a tree', 'Plant'],
  ['pond', 'Water Source', 'drop', 'Dig a pond', 'Water'],
  ['species', 'Introduce Species', 'arrows', 'Bring in animals', 'Species'],
  ['blueprint-button', 'Maps', 'layers', 'Blueprint Mode: heatmaps (B)', 'Maps'],
  ['walk-button', 'Walk', 'walk', 'Walk in the forest (V)', 'Walk'],
  ['safari-button', 'Safari', 'jeep', 'Ride through the forest in a jeep (G)', 'Safari'],
  ['photo-button', 'Photo Mode', 'camera', 'Photo Mode (P)', 'Photo'],
];

export function createDock({ root, onPick }) {
  const buttons = new Map(ACTIONS.map(([id, name, icon, about, short]) => {
    const node = el('button', { type: 'button', id, title: about }, drawIcon(icon), el('span', { textContent: name, className: 'full' }), el('span', { textContent: short, className: 'short' }));
    node.addEventListener('click', () => onPick(id));
    return [id, node];
  }));
  root.append(...buttons.values());
  return {
    // states: for each action { on, name, about, hidden, disabled }, all of them optional.
    show(states) {
      for (const [id, node] of buttons) {
        const { on = false, name, about, hidden = false, disabled = false } = states[id] ?? {};
        node.setAttribute('aria-pressed', String(on));
        const label = node.querySelector('.full');
        if (name && label.textContent !== name) label.textContent = name;
        if (about) node.title = about;
        node.hidden = hidden;
        node.disabled = disabled;
      }
    },
  };
}

// A small list under its button. A click on the land or Esc closes it.
export function createPopover({ button, panel, canvas }) {
  const toggle = (on = panel.hidden) => {
    panel.hidden = !on;
    button.setAttribute('aria-expanded', String(on));
  };
  button.addEventListener('click', () => toggle());
  canvas.addEventListener('pointerdown', () => toggle(false));
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || panel.hidden) return;
    event.stopImmediatePropagation();
    toggle(false);
    button.focus();
  });
  toggle(false);
  return { close: () => toggle(false), get on() { return !panel.hidden; } };
}
