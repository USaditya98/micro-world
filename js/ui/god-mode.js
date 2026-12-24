import { FISH } from '../data/fish.js';
import { SPECIES } from '../data/species.js';
import { TREES } from '../data/trees.js';
import { isUnlocked, levelOf } from '../simulation/levels.js';
import { brushCells, createEditor } from '../world/editor.js';
import { setIcon } from './icons.js';
import { isTouch, wording } from './touch.js';

// Each tab holds groups of tools. Brush sizes show with the tools that use one.
const TABS = [
  ['Animals', [['Land and air', [['rabbit', 'Rabbit'], ['deer', 'Deer'], ['fox', 'Fox'], ['owl', 'Owl'], ['squirrel', 'Squirrel'], ['duck', 'Duck'], ['goat', 'Goat'], ['wolf', 'Wolf']]], ['Water', [['minnow', 'Minnow'], ['carp', 'Carp'], ['perch', 'Perch']]]]],
  ['Plants', [['Ground cover', [['grass', 'Grass']]], ['Trees', [['oak', 'Oak'], ['pine', 'Pine'], ['birch', 'Birch'], ['willow', 'Willow'], ['maple', 'Maple'], ['larch', 'Larch'], ['alder', 'Alder']]]]],
  ['Land', [['Surface', [['soil', 'Soil'], ['sand', 'Sand'], ['rock', 'Rock']]], ['Shape', [['raise', 'Raise'], ['lower', 'Lower'], ['remove', 'Remove']]]]],
  ['Weather', []],
];
const SIZES = [['Small', 0], ['Medium', 1], ['Large', 3]];
// null hands the weather back to the seasons.
const WEATHERS = [['Natural', null], ['Sunny', 'sunny'], ['Cloudy', 'cloudy'], ['Drizzle', 'rain', 0.2], ['Rain', 'rain', 0.62], ['Downpour', 'rain', 0.88], ['Storm', 'storm'], ['Drought', 'drought']];
const HINTS = {
  rabbit: 'Click open land to add a rabbit.',
  deer: 'Click open land to add a deer.',
  fox: 'Click open land to add a fox.',
  owl: 'Click anywhere to add an owl. Owls hunt at night.',
  squirrel: 'Click open land near trees to add a squirrel.',
  duck: 'Click anywhere to add a duck. Ducks live on lakes.',
  goat: 'Click land or rock to add a goat. Goats climb cliffs.',
  wolf: 'Click open land to add a wolf. Wolves hunt deer, goats and rabbits.',
  minnow: 'Click water to add a minnow.',
  carp: 'Click water to add a carp.',
  perch: 'Click water to add a perch. Perch hunt minnows.',
  grass: 'Drag to sow grass.',
  oak: 'Drag across soil to plant oaks.',
  pine: 'Drag across soil to plant pines.',
  birch: 'Drag across soil to plant birches. They grow fast and love light.',
  willow: 'Drag across soil to plant willows. They need wet ground.',
  maple: 'Drag across soil to plant maples. They like rich soil and turn red in autumn.',
  larch: 'Drag across soil to plant larches. They stand poor, high ground and turn gold.',
  alder: 'Drag across soil to plant alders. They need wet ground, but not good soil.',
  soil: 'Drag to lay bare soil.',
  sand: 'Drag to lay sand.',
  rock: 'Drag to lay rock. Animals walk around it.',
  raise: 'Hold to raise the land.',
  lower: 'Hold to lower the land. Low ground fills with water.',
  remove: 'Click or drag over animals, trees and rocks.',
};
const ANIMALS = Object.keys(SPECIES);
const FISHES = Object.keys(FISH);
const SINGLE_CELL = [...ANIMALS, ...FISHES, ...Object.keys(TREES)];
const SCULPT_EVERY_MS = 60;
const REACH_ANIMAL_PX = 18;

const button = (label, onClick) => {
  const node = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
  node.addEventListener('click', onClick);
  return node;
};

// A stroke this short before a second finger lands was not meant as one.
const SLIP_MS = 350;

// The editing panel and mouse tools. onEdited runs whenever the world changes,
// and onStroke once a whole edit is finished.
export function createGodMode({ panel, canvas, view, onEdited, onStroke, onWeather, onToggle }) {
  let world = null, editor = null;
  let on = false, tool = 'rabbit', radius = 1;
  let pointer = null, painting = false, lastCell = null, lastSculpt = 0, strokeAt = 0;

  const hint = Object.assign(document.createElement('p'), { className: 'hint' });
  hint.setAttribute('role', 'status');
  const tools = new Map();
  const sizes = [];
  const title = Object.assign(document.createElement('h2'), { textContent: 'God Mode' });
  const undoButton = button('', () => step('undo'));
  const redoButton = button('', () => step('redo'));
  const closeButton = button('', () => toggle(false));
  setIcon(undoButton, 'undo', 'Undo (Ctrl+Z)');
  setIcon(redoButton, 'redo', 'Redo (Ctrl+Y)');
  setIcon(closeButton, 'close', 'Finish editing (Esc)');
  const heading = Object.assign(document.createElement('div'), { className: 'heading' });
  heading.append(title, undoButton, redoButton, closeButton);
  panel.append(heading);

  const make = (tag, props, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const row = (label, buttons) => {
    const group = make('div', { className: 'tools' }, make('span', { textContent: label }), make('div', {}, ...buttons));
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);
    return group;
  };
  const bar = make('div', { className: 'tabs' });
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'What to change');
  panel.append(bar);
  // The tool last used in each tab, taken up again when the tab is opened.
  const tabs = TABS.map(([label, groups]) => {
    const ids = groups.flatMap(([, entries]) => entries.map(([id]) => id));
    const tab = { label, ids, last: ids[0], page: make('div', { className: 'page' }) };
    tab.button = button(label, () => { open = tab; if (tab.last) tool = tab.last; refresh(); });
    bar.append(tab.button);
    for (const [name, entries] of groups) {
      tab.page.append(row(name, entries.map(([id, text]) => {
        const node = button('', () => choose(id));
        node.append(make('b', { textContent: text }));
        if (id in SPECIES) {
          node.prepend(make('i', { className: `dot ${id}` }));
          node.append(make('small', {}));
        }
        tools.set(id, node);
        return node;
      })));
    }
    panel.append(tab.page);
    return tab;
  });
  let open = tabs[0];
  const brush = row('Brush size', SIZES.map(([text, value]) => {
    const node = button(text, () => { radius = value; refresh(); });
    sizes.push([node, value]);
    return node;
  }));
  panel.append(brush);
  const weathers = WEATHERS.map(([text, type, strength]) => {
    const node = button(text, () => {
      onWeather(type, strength);
      onStroke();
      refresh(type ? `${text} until you choose Natural.` : 'The weather follows the seasons again.');
    });
    return [node, type, strength];
  });
  tabs.at(-1).page.append(row('Sky', weathers.map(([node]) => node)));
  panel.append(hint, Object.assign(document.createElement('p'), { className: 'note', textContent: isTouch ? 'Use two fingers to turn and zoom the view.' : 'Right-drag to rotate the view.' }));

  function choose(id) {
    tool = id;
    refresh();
  }

  function refresh(message) {
    for (const id of world ? ANIMALS : []) {
      const free = isUnlocked(world, id);
      tools.get(id).disabled = !free;
      tools.get(id).lastElementChild.textContent = free ? '' : `Level ${levelOf(id)}`;
      if (!free && tool === id) tool = 'rabbit';
    }
    for (const tab of tabs) {
      if (tab.ids.includes(tool)) tab.last = tool;
      tab.page.hidden = tab !== open;
      tab.button.setAttribute('aria-pressed', String(tab === open));
    }
    brush.hidden = !open.ids.includes(tool) || SINGLE_CELL.includes(tool);
    for (const [id, node] of tools) node.setAttribute('aria-pressed', String(id === tool));
    for (const [node, value] of sizes) node.setAttribute('aria-pressed', String(value === radius));
    const { weather } = world ?? {};
    for (const [node, type, strength] of weathers) node.setAttribute('aria-pressed', String(type === (weather?.forced ? weather.type : null) && (strength === undefined || Math.abs(strength - weather.strength) < 0.05)));
    undoButton.disabled = !editor?.canUndo;
    redoButton.disabled = !editor?.canRedo;
    hint.textContent = message ?? (open.ids.length ? wording(HINTS[tool]) : 'Choose the weather. Natural hands it back to the seasons.');
    hint.classList.toggle('problem', Boolean(message));
  }

  function step(direction) {
    if (painting || !editor[direction]()) return;
    onEdited({ ground: true });
    onStroke();
    refresh();
  }

  const brushRadius = () => (SINGLE_CELL.includes(tool) ? 0 : radius);

  function apply(cell) {
    const cells = brushCells(world, cell.x, cell.y, brushRadius());
    let problem = null;
    let ground = true;
    if (ANIMALS.includes(tool)) {
      problem = editor.placeAnimal(tool, cell.x, cell.y);
      ground = false;
    } else if (FISHES.includes(tool)) {
      problem = editor.placeFish(tool, cell.x, cell.y);
      ground = false;
    } else if (tool in TREES) problem = editor.plantTree(tool, cell.x, cell.y);
    else if (tool === 'raise') problem = editor.sculpt(cell.x, cell.y, radius, 1);
    else if (tool === 'lower') problem = editor.sculpt(cell.x, cell.y, radius, -1);
    else if (tool === 'remove') problem = editor.clear(cells);
    else problem = editor.paint(tool, cells);
    if (!problem) onEdited({ ground });
    return problem;
  }

  function finish() {
    if (!painting) return;
    painting = false;
    lastCell = null;
    if (editor.commit()) {
      onStroke();
      refresh();
      return true;
    }
    return false;
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (!on || event.button !== 0) return;
    // A second finger moves the view, so whatever the first one just did is undone.
    if (event.pointerType === 'touch' && !event.isPrimary) {
      const slipped = painting && performance.now() - strokeAt < SLIP_MS;
      const changed = finish();
      if (slipped && changed) step('undo');
      pointer = null;
      return;
    }
    strokeAt = performance.now();
    pointer = [event.clientX, event.clientY];
    editor.begin();
    painting = true;
    // With the small brush, Remove takes exactly the animal under the pointer.
    const animal = tool === 'remove' && radius === 0 ? view.pick(...pointer, REACH_ANIMAL_PX) : null;
    if (animal) {
      editor.removeAnimal(animal);
      onEdited({ ground: false });
      finish();
      return;
    }
    const cell = view.pickCell(...pointer, tool === 'remove');
    if (!cell) return finish();
    const problem = apply(cell);
    lastCell = cell;
    lastSculpt = performance.now();
    refresh(problem);
    if (ANIMALS.includes(tool) || FISHES.includes(tool)) finish();
    return undefined;
  });
  canvas.addEventListener('pointermove', (event) => { if (event.pointerType !== 'touch' || painting) pointer = [event.clientX, event.clientY]; });
  canvas.addEventListener('pointerleave', () => { if (!painting) pointer = null; });
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
  window.addEventListener('blur', finish);

  // Called once per frame, so a fast mouse never triggers more work than is drawn.
  function update(now) {
    if (!on) return;
    const cell = pointer && view.pickCell(...pointer, tool === 'remove');
    if (painting && cell) {
      const moved = !lastCell || cell.x !== lastCell.x || cell.y !== lastCell.y;
      if (tool === 'raise' || tool === 'lower') {
        if (now - lastSculpt >= SCULPT_EVERY_MS) {
          apply(cell);
          lastSculpt = now;
        }
      } else if (moved) apply(cell);
      lastCell = cell;
    }
    view.showBrush(cell, brushRadius());
  }

  function toggle(next = !on) {
    finish();
    on = next;
    panel.hidden = !on;
    view.setEditing(on);
    if (!on) view.showBrush(null);
    refresh();
    onToggle(on);
  }

  window.addEventListener('keydown', (event) => {
    if (!on || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') return toggle(false);
    if (!event.ctrlKey && !event.metaKey) return;
    const key = event.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    step(key === 'y' || event.shiftKey ? 'redo' : 'undo');
  });

  return {
    update,
    toggle,
    get on() { return on; },
    setWorld(next) {
      world = next;
      editor = createEditor(world);
      painting = false;
      toggle(false);
    },
  };
}
