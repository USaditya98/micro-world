import { biomeOf } from '../data/biomes.js';
import { FISH } from '../data/fish.js';
import { withArticle } from '../data/natives.js';
import { kindOf, nicheOf, SPECIES } from '../data/species.js';
import { TREES } from '../data/trees.js';
import { ZONES } from '../data/zones.js';
import { isUnlocked, levelOf } from '../simulation/levels.js';
import { brushCells, createEditor, POND_RADIUS } from '../world/editor.js';
import { fillPictures } from '../rendering/tool-pictures.js';
import { drawIcon, setIcon } from './icons.js';
import { TOOL_ART } from './tool-art.js';
import { isTouch, wording } from './touch.js';

// Each tab holds groups of tools. Brush sizes show with the tools that use one.
const labelled = (ids, list) => ids.map((id) => [id, list[id].name]);
// Places with many kinds of animals list each kind under its own heading.
const groupsOf = (animals) => {
  const kinds = [...new Set(animals.map(kindOf))];
  return kinds.length > 2 ? kinds.map((kind) => [kind, labelled(animals.filter((id) => kindOf(id) === kind), SPECIES)]) : [['Land and air', labelled(animals, SPECIES)]];
};
const tabsFor = ({ animals, fish, trees }) => [
  ['build', 'Build', [['Place', [['pond', 'Pond'], ['rock', 'Rocks']]], ['Zones', [...Object.entries(ZONES).map(([id, { name }]) => [`zone_${id}`, name])]], ['Clear', [['remove', 'Remove'], ['zone_none', 'Clear zone']]]]],
  ['fauna', 'Fauna', [...groupsOf(animals), ['Water', labelled(fish, FISH)]]],
  ['flora', 'Flora', [['Ground cover', [['grass', 'Grass'], ['flowers', 'Wildflowers']]], ['Trees', labelled(trees, TREES)]]],
  ['terrain', 'Terrain', [['Shape', [['raise', 'Raise'], ['lower', 'Lower']]], ['Surface', [['soil', 'Soil'], ['sand', 'Sand']]]]],
  ['weather', 'Weather', []],
];
const SIZES = [['Small', 0], ['Medium', 1], ['Large', 3]];
// null hands the weather back to the seasons.
const WEATHERS = [
  ['Sky', [['Natural', null], ['Sunny', 'sunny'], ['Cloudy', 'cloudy'], ['Fog', 'fog'], ['Windy', 'windy'], ['Heatwave', 'heatwave'], ['Drought', 'drought']]],
  ['Rain and ice', [['Drizzle', 'rain', 0.2], ['Rain', 'rain', 0.62], ['Downpour', 'rain', 0.88], ['Storm', 'storm'], ['Hail', 'hail'], ['Snow', 'snow'], ['Blizzard', 'blizzard']]],
];
const ABOUT = {
  fog: 'Fog gathers over a few hours and hides the far hills.',
  windy: 'Strong wind dries the ground and keeps birds in their trees.',
  storm: 'Animals take shelter, and lightning can strike tall trees.',
  hail: 'Hail beats down grass and flowers.',
  snow: 'It turns cold, and snow settles over a few hours.',
  blizzard: 'Bitter cold, hard wind and thick snow. Animals take shelter.',
  heatwave: 'Animals get thirsty sooner, and dry land can catch fire.',
  drought: 'No rain. Lakes shrink, and grass far from water withers.',
};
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
  flowers: 'Drag over grass to sow wildflowers. Bees and butterflies soon find them.',
  oak: 'Drag across soil to plant oaks.',
  pine: 'Drag across soil to plant pines.',
  birch: 'Drag across soil to plant birches. They grow fast and love light.',
  willow: 'Drag across soil to plant willows. They need wet ground.',
  maple: 'Drag across soil to plant maples. They like rich soil and turn red in autumn.',
  larch: 'Drag across soil to plant larches. They stand poor, high ground and turn gold.',
  alder: 'Drag across soil to plant alders. They need wet ground, but not good soil.',
  pond: 'Click low, open land to dig a pond.',
  soil: 'Drag to lay bare soil.',
  sand: 'Drag to lay sand.',
  rock: 'Drag to lay rock. Animals walk around it.',
  raise: 'Hold to raise the land.',
  lower: 'Hold to lower the land. Low ground fills with water.',
  remove: 'Click or drag over animals, trees and rocks.',
  zone_wood: 'Drag over land to keep as a wood. Young trees that suit the place are planted every morning.',
  zone_meadow: 'Drag over land to keep open. Young trees are taken out, and wildflowers spread.',
  zone_rest: 'Drag over worn land. Herds stay away until you clear it, so that grass and soil recover.',
  zone_none: 'Drag over a zone to clear it.',
};
// Natives of other places are added in the same ways as those they live like.
const PLACES = { monkey: 'open land near trees', glider: 'open land near trees', songbird: 'anywhere', snake_eagle: 'anywhere', squirrel: 'open land near trees', owl: 'anywhere', duck: 'anywhere', goat: 'land or rock' };
const hintFor = (id) => HINTS[id]
  ?? (id in SPECIES ? `Click ${PLACES[nicheOf(id)] ?? 'open land'} to add ${withArticle(SPECIES[id].name)}.${SPECIES[id].diet.prey.length ? ` It hunts ${SPECIES[id].diet.prey.map((prey) => SPECIES[prey].plural.toLowerCase()).join(', ')}.` : ''}`
    : id in FISH ? `Click water to add ${withArticle(FISH[id].name)}.${FISH[id].prey ? ` It hunts ${FISH[FISH[id].prey].plural.toLowerCase()}.` : ''}`
      : `Drag across soil to plant ${TREES[id].plural}.${TREES[id].water >= 0.75 ? ' They need wet ground.' : TREES[id].water < 0.35 ? ' They stand dry ground.' : ''}`);
const ANIMALS = Object.keys(SPECIES);
const FISHES = Object.keys(FISH);
const SINGLE_CELL = [...ANIMALS, ...FISHES, ...Object.keys(TREES), 'pond'];
const SCULPT_EVERY_MS = 60;
const REACH_ANIMAL_PX = 18;

const button = (label, onClick) => {
  const node = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
  node.addEventListener('click', onClick);
  return node;
};

// A stroke this short before a second finger lands was not meant as one.
const SLIP_MS = 350;

// The editing panel and mouse tools. The rail chooses the page, and a tool from the dock
// is taken up without the panel: then a slim bar says what it does. onEdited runs whenever the world changes,
// and onStroke once a whole edit is finished.
export function createGodMode({ panel, bar, canvas, view, onEdited, onStroke, onWeather, onToggle }) {
  let world = null, editor = null;
  let on = false, slim = false, tool = 'rabbit', radius = 1;
  let pointer = null, painting = false, lastCell = null, lastSculpt = 0, strokeAt = 0;

  const hint = Object.assign(document.createElement('p'), { className: 'hint' });
  hint.setAttribute('role', 'status');
  const tools = new Map();
  const sizes = [];
  const title = Object.assign(document.createElement('h2'), { textContent: 'Build' });
  const undoButton = button('', () => step('undo'));
  const redoButton = button('', () => step('redo'));
  const closeButton = button('', () => toggle(false));
  const slimUndo = button('', () => step('undo')), slimClose = button('', () => toggle(false));
  const slimHint = document.createElement('p');
  slimHint.setAttribute('role', 'status');
  bar.append(slimHint, slimUndo, slimClose);
  setIcon(slimUndo, 'undo', 'Undo (Ctrl+Z)');
  setIcon(slimClose, 'close', 'Done (Esc)');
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
  const pages = make('div');
  panel.append(pages);
  let tabs = [], open = null, place = null, tree = null;
  // The tools follow the place: each biome has its own animals, fish and trees.
  function build(next) {
    place = next;
    tool = place.animals[0];
    tree = place.trees[0];
    tools.clear();
    pages.replaceChildren();
    // The tool last used in each tab, taken up again when the tab is opened.
    tabs = tabsFor(place).map(([id, label, groups]) => {
    const ids = groups.flatMap(([, entries]) => entries.map(([id]) => id));
    const frames = [];
    const tab = { id, label, ids, frames, last: ids[0], page: make('div', { className: 'page' }) };
    for (const [name, entries] of groups) {
      tab.page.append(row(name, entries.map(([id, text]) => {
        const node = button('', () => choose(id));
        if (id === 'remove' || id === 'zone_none') node.append(drawIcon(id === 'remove' ? 'bin' : 'undo'), make('b', { textContent: text }));
        else {
          node.className = 'tile';
          const art = make('i', { className: 'art' });
          if (id in TOOL_ART) art.innerHTML = TOOL_ART[id];
          else frames.push([id, art]);
          node.append(art, make('b', { textContent: text }));
        }
        if (id in SPECIES) node.append(make('small', {}));
        tools.set(id, node);
        return node;
      })));
    }
    pages.append(tab.page);
    return tab;
    });
    open = tabs[1];
    tabs.at(-1).page.append(...skies);
  }
  const brush = row('Brush size', SIZES.map(([text, value]) => {
    const node = button('', () => { radius = value; refresh(); });
    node.className = 'tile size';
    const art = make('i', { className: 'art' });
    art.innerHTML = TOOL_ART[text.toLowerCase()];
    node.append(art, make('b', { textContent: text }));
    sizes.push([node, value]);
    return node;
  }));
  panel.append(brush);
  const weathers = [];
  const skies = WEATHERS.map(([name, list]) => row(name, list.map(([text, type, strength]) => {
    const node = button('', () => {
      onWeather(type, strength);
      onStroke();
      refresh(type ? `${ABOUT[type] ?? `${text}.`} It stays until you choose Natural.` : 'The weather follows the seasons again.');
    });
    node.className = 'tile';
    const art = make('i', { className: 'art' });
    art.innerHTML = TOOL_ART[text.toLowerCase()];
    node.append(art, make('b', { textContent: text }));
    weathers.push([node, type, strength]);
    return node;
  })));
  build(biomeOf(null));
  const hintMark = drawIcon('pointer'), hintInfo = drawIcon('info');
  panel.append(make('div', { className: 'tips' }, hintMark, hintInfo, hint, drawIcon(isTouch ? 'pointer' : 'mouse'), make('p', { className: 'note', textContent: isTouch ? 'Use two fingers to turn and zoom the view.' : 'Right-drag to rotate the view.' })));

  function choose(id) {
    tool = id;
    refresh();
  }

  function refresh(message) {
    for (const id of world ? place.animals : []) {
      const free = isUnlocked(world, id);
      tools.get(id).disabled = !free;
      tools.get(id).lastElementChild.textContent = free ? '' : `Level ${levelOf(id)}`;
      if (!free && tool === id) tool = place.animals[0];
    }
    for (const tab of tabs) {
      if (tab.ids.includes(tool)) tab.last = tool;
      tab.page.hidden = tab !== open;
    }
    title.textContent = open.label;
    if (on && !slim) fillPictures(open.frames);
    if (tool in TREES) tree = tool;
    brush.hidden = !open.ids.includes(tool) || SINGLE_CELL.includes(tool);
    for (const [id, node] of tools) node.setAttribute('aria-pressed', String(id === tool));
    for (const [node, value] of sizes) node.setAttribute('aria-pressed', String(value === radius));
    const { weather } = world ?? {};
    for (const [node, type, strength] of weathers) node.setAttribute('aria-pressed', String(type === (weather?.forced ? weather.type : null) && (strength === undefined || Math.abs(strength - weather.strength) < 0.05)));
    view.showZones(on && tool.startsWith('zone_'));
    undoButton.disabled = slimUndo.disabled = !editor?.canUndo;
    redoButton.disabled = !editor?.canRedo;
    hint.textContent = message ?? (open.ids.length ? wording(hintFor(tool)) : 'Choose the weather. Natural hands it back to the seasons.');
    hint.classList.toggle('problem', Boolean(message));
    const click = /^(Click|Tap)/.test(hint.textContent);
    hintMark.hidden = !click;
    hintInfo.hidden = click;
    slimHint.textContent = hint.textContent;
    bar.classList.toggle('problem', Boolean(message));
  }

  function step(direction) {
    if (painting || !editor[direction]()) return;
    onEdited({ ground: true });
    onStroke();
    refresh();
  }

  const brushRadius = () => (tool === 'pond' ? POND_RADIUS : SINGLE_CELL.includes(tool) ? 0 : radius);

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
    } else if (tool === 'pond') problem = editor.digPond(cell.x, cell.y);
    else if (tool in TREES) problem = editor.plantTree(tool, cell.x, cell.y);
    else if (tool === 'raise') problem = editor.sculpt(cell.x, cell.y, radius, 1);
    else if (tool === 'lower') problem = editor.sculpt(cell.x, cell.y, radius, -1);
    else if (tool === 'remove') problem = editor.clear(cells);
    else if (tool.startsWith('zone_')) {
      problem = editor.zone(tool === 'zone_none' ? null : tool.slice(5), cells);
      ground = false;
      view.showZones(true);
    }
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
    if (!on || event.button !== 0 || !open.ids.length) return;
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
    if (tool === 'pond' || ANIMALS.includes(tool) || FISHES.includes(tool)) finish();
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
    // Not in levels, which have to be won without it.
    if (next && world?.levels) return;
    finish();
    on = next;
    if (!on) slim = false;
    panel.hidden = !on || slim;
    bar.hidden = !on || !slim;
    view.setEditing(on);
    if (!on) view.showBrush(null);
    refresh();
    onToggle(on);
  }

  // Opens the panel at one page, and closes it when that page is open already.
  function show(id) {
    if (on && !slim && open.id === id) return toggle(false);
    slim = false;
    open = tabs.find((tab) => tab.id === id);
    if (open.last) tool = open.last;
    return toggle(true);
  }
  // Takes up one tool without the panel.
  function take(id) {
    if (on && slim && tool === id) return toggle(false);
    slim = true;
    open = tabs.find((tab) => tab.ids.includes(id));
    tool = id;
    return toggle(true);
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
    show,
    take,
    get on() { return on; },
    // The page that is open, and the tool in hand without one.
    get tab() { return on && !slim ? open.id : null; },
    get held() { return on && slim ? tool : null; },
    get tree() { return tree; },
    setWorld(next) {
      world = next;
      if (biomeOf(world) !== place) build(biomeOf(world));
      editor = createEditor(world);
      painting = false;
      toggle(false);
    },
  };
}
