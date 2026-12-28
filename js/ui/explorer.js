import { BIOMES, HOME } from '../data/biomes.js';
import { FACTS, STATUS } from '../data/facts.js';
import { LIFE, NESTS } from '../data/nests.js';
import { PICTURES } from '../data/pictures.js';
import { SPECIES } from '../data/species.js';
import { ACTIONS, actionsOf, createPortrait } from '../rendering/portrait.js';
import { setIcon } from './icons.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const PLACES = [HOME, ...Object.values(BIOMES)];
const placeOf = (id) => PLACES.find(({ animals }) => animals.includes(id));
const GROUND = { home: '#7f9a5a', ghats: '#6f8f4e', savanna: '#b99a58', amazon: '#5f8048', himalaya: '#7f9270', temperate: '#7f9a5a', australia: '#b07a4e', tundra: '#b9c2b4', desert: '#d8b47c' };
const clock = (hour) => `${String(hour).padStart(2, '0')}:00`;
const days = (hours) => `${Math.round(hours / 24)} days`;
const list = (ids) => ids.map((id) => SPECIES[id].name).join(', ');

// How the game treats a species, in its own numbers.
export function figuresOf(id) {
  const s = SPECIES[id], sleep = LIFE.sleeps[id];
  const { diet } = s;
  const hunters = Object.values(SPECIES).filter((other) => other.diet.prey.includes(id));
  const young = Object.values(SPECIES).filter((other) => !other.diet.prey.includes(id) && [other.diet.young].flat().includes(id));
  const eats = diet.prey.length ? list(diet.prey) : diet.nuts ? 'Nuts and seeds from trees' : diet.weed ? 'Water plants and grass' : 'Grass';
  const fast = s.huntSpeed ?? s.fleeSpeed ?? s.speed;
  return [
    ['Eats', eats],
    ['Hunted by', [...hunters.map(({ name }) => name), ...young.map(({ name }) => `${name} (young only)`)].join(', ') || 'Nothing'],
    ['Speed', `${s.speed} squares an hour, ${fast} ${s.huntSpeed ? 'when hunting' : 'when fleeing'}`],
    ['Lives', `About ${days(s.lifespan)}`],
    ['Grown up', `After ${days(s.maturity)}`],
    ['Young', `${s.litter[0] === s.litter[1] ? s.litter[0] : s.litter.join('–')} at a time, after ${days(s.gestation)}`],
    ['Sleeps', sleep ? `${clock(sleep[0])} to ${clock(sleep[1])}` : 'By day'],
    ['Home', NESTS[id]?.name ?? (s.herds ? 'Keeps to a herd' : 'No fixed home')],
  ];
}

// A page about every animal, with a model to turn around.
export function createExplorer({ dialog }) {
  let portrait = null, current = null, back = null;
  const canvas = el('canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'The animal in 3D. Drag to turn it, scroll or pinch to zoom.');
  const close = el('button', { type: 'button' });
  setIcon(close, 'close', 'Close');
  close.addEventListener('click', () => dialog.close());
  const place = el('select');
  place.setAttribute('aria-label', 'Place');
  place.append(...PLACES.map(({ name }, i) => el('option', { value: i, textContent: name })));
  place.addEventListener('change', () => show(PLACES[place.value].animals[0]));
  const names = el('div', { className: 'explore-list' });
  names.setAttribute('role', 'group');
  names.setAttribute('aria-label', 'Animals');
  const actions = el('div', { className: 'explore-actions' });
  actions.setAttribute('role', 'group');
  actions.setAttribute('aria-label', 'What it is doing');
  const card = el('section', { className: 'explore-card' });
  card.setAttribute('aria-live', 'polite');
  const failed = el('p', { className: 'explore-failed', textContent: 'The 3D view could not start. The facts are still here.', hidden: true });
  const title = el('h2', { id: 'explorer-title', textContent: 'Explore Animals' });
  const stage = el('div', { className: 'explore-stage' }, canvas, failed, actions);
  dialog.append(el('div', { className: 'explore-side' }, el('div', { className: 'heading' }, title, close), place, names), stage, card);
  dialog.addEventListener('close', () => {
    portrait?.dispose();
    portrait = null;
    // A canvas that has lost its picture cannot be used again.
    const fresh = canvas.cloneNode();
    stage.querySelector('canvas').replaceWith(fresh);
    back?.focus?.();
  });

  function act(name) {
    if (portrait) portrait.action = name;
    for (const node of actions.children) node.setAttribute('aria-pressed', String(node.dataset.action === name));
  }

  const table = (rows) => el('dl', {}, ...rows.flatMap(([label, value]) => [el('dt', { textContent: label }), el('dd', { textContent: value })]));

  function show(id) {
    const home = placeOf(id), facts = FACTS[id];
    if (!current || placeOf(current) !== home || !names.childElementCount) {
      place.value = PLACES.indexOf(home);
      names.replaceChildren(...home.animals.map((other) => {
        const picture = el('span', { className: 'picture', textContent: PICTURES[other] });
        picture.setAttribute('aria-hidden', 'true');
        const node = el('button', { type: 'button' }, picture, el('span', { textContent: SPECIES[other].name }));
        node.dataset.id = other;
        node.addEventListener('click', () => show(other));
        return node;
      }));
    }
    current = id;
    for (const node of names.children) {
      const on = node.dataset.id === id;
      node.setAttribute('aria-pressed', String(on));
      if (on) node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    actions.replaceChildren(...actionsOf(id).map((name) => {
      const node = el('button', { type: 'button', textContent: ACTIONS[name].name });
      node.dataset.action = name;
      node.addEventListener('click', () => act(name));
      return node;
    }));
    const status = el('span', { className: 'status', textContent: STATUS[facts.status] });
    status.dataset.status = facts.status;
    card.replaceChildren(
      el('h2', { textContent: SPECIES[id].name }), el('p', { className: 'latin', textContent: facts.latin }), status,
      el('p', { textContent: facts.about }),
      el('h3', { textContent: 'In nature' }),
      table([['Size', facts.size], ['Weight', facts.weight], ['Lifespan', facts.life], ['Food', facts.food], ['Lives in', facts.range]]),
      el('h3', { textContent: 'In MICRO WORLD' }), table(figuresOf(id)),
    );
    card.scrollTop = 0;
    portrait?.show(id, GROUND[home.id ?? 'home']);
    act('stand');
  }

  return {
    get isOpen() { return dialog.open; },
    open(id = current ?? HOME.animals[0]) {
      if (dialog.open) return;
      back = document.activeElement;
      dialog.showModal();
      try {
        portrait = createPortrait(stage.querySelector('canvas'));
        failed.hidden = true;
      } catch (error) {
        console.error('Could not start the animal view', error);
        failed.hidden = false;
      }
      show(id);
    },
  };
}
