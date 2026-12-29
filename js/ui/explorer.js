import { FACTS, STATUS } from '../data/facts.js';
import { LIFE, NESTS } from '../data/nests.js';
import { PICTURES } from '../data/pictures.js';
import { EXPLORED, findAnimals, PLACES, placeOf, profileOf } from '../data/profile.js';
import { SPECIES } from '../data/species.js';
import { voiceOf } from '../data/voices.js';
import { createAnimalPictures } from '../rendering/animal-pictures.js';
import { ACTIONS, actionsOf, createPortrait } from '../rendering/portrait.js';
import { drawIcon, setIcon } from './icons.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const GROUND = { home: '#7fa84c', ghats: '#6f9a48', savanna: '#b99a58', amazon: '#5f9044', himalaya: '#7f9f6a', temperate: '#7fa84c', australia: '#b07a4e', tundra: '#b9c6b4', desert: '#d8b47c' };
const clock = (hour) => `${String(hour).padStart(2, '0')}:00`;
const days = (hours) => `${Math.round(hours / 24)} days`;
const list = (ids) => ids.map((id) => SPECIES[id].name).join(', ');

// How the game treats a species, in its own numbers.
export function figuresOf(id) {
  const s = SPECIES[id], sleep = LIFE.sleeps[id];
  const { diet } = s;
  const hunters = Object.values(SPECIES).filter((other) => other.diet.prey.includes(id));
  const young = Object.values(SPECIES).filter((other) => !other.diet.prey.includes(id) && [other.diet.young].flat().includes(id));
  const picks = [diet.insects && 'insects', diet.nuts && (s.flies || diet.insects ? 'fruit from trees' : 'nuts and seeds from trees')].filter(Boolean).join(' and ');
  const eats = diet.prey.length ? [list(diet.prey), diet.insects && 'insects'].filter(Boolean).join(', ') : picks ? picks[0].toUpperCase() + picks.slice(1) : diet.weed ? 'Water plants and grass' : 'Grass';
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

// A six-sided diagram of an animal beside all the others.
const MIDDLE = [150, 108], REACH = 66;
const corner = (i, far) => { const a = (i / 6) * Math.PI * 2 - Math.PI / 2; return [MIDDLE[0] + Math.cos(a) * REACH * far, MIDDLE[1] + Math.sin(a) * REACH * far]; };
const outline = (fars) => fars.map((far, i) => corner(i, far).map((v) => v.toFixed(1)).join(',')).join(' ');
function drawRadar(id) {
  const profile = profileOf(id), box = el('figure', { className: 'radar' });
  const labels = profile.map(({ name, text, about }, i) => {
    const [x, y] = corner(i, 1.16), side = Math.round(x - MIDDLE[0]);
    const anchor = side > 1 ? 'start' : side < -1 ? 'end' : 'middle', top = i === 0 ? y - 15 : i === 3 ? y + 9 : y - 3;
    return `<g><title>${about}</title><text x="${x.toFixed(1)}" y="${top.toFixed(1)}" text-anchor="${anchor}">${name}<tspan class="value" x="${x.toFixed(1)}" dy="14">${text}</tspan></text></g>`;
  }).join('');
  // Even the least has a small corner, so that the shape can be seen.
  const fars = profile.map(({ share }) => 0.12 + share * 0.88);
  box.innerHTML = `<svg viewBox="0 0 300 216" role="img" aria-label="${profile.map(({ name, text }) => `${name}: ${text}`).join('. ')}">
    ${[1, 0.7, 0.4].map((far) => `<polygon class="web" points="${outline(Array(6).fill(far))}"/>`).join('')}
    ${profile.map((_, i) => { const [x, y] = corner(i, 1); return `<path class="web" d="M${MIDDLE.join(' ')}L${x.toFixed(1)} ${y.toFixed(1)}"/>`; }).join('')}
    <polygon class="shape" points="${outline(fars)}"/>
    ${fars.map((far, i) => { const [x, y] = corner(i, far); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"><title>${profile[i].name}: ${profile[i].text}. ${profile[i].about}.</title></circle>`; }).join('')}
    ${labels}</svg>`;
  box.append(el('figcaption', { textContent: 'Compared with all the animals here. Diet and size are from nature, the rest from the game.' }));
  return box;
}

// Pictures for the list are drawn once, one at a time, and kept.
const PICTURE = 112;
let drawing = null;
function drawPictures(frames, first) {
  drawing ??= (async () => {
    let camera = null;
    try {
      camera = createAnimalPictures(PICTURE);
      for (const id of new Set([...first, ...EXPLORED])) {
        await new Promise((resolve) => { setTimeout(resolve, 8); });
        frames.get(id).replaceChildren(camera.take(id));
      }
    } catch (error) {
      console.error('The animal pictures could not be drawn', error);
    } finally {
      camera?.dispose();
    }
  })();
}

// How many are shown at home, and how large on the island.
function castOf(id) {
  const size = (0.72 + 0.85 * profileOf(id)[1].share) * (placeOf(id).id ? 1 : 1.55), alone = SPECIES[id].diet.prey.length > 0;
  return (alone ? [1, 0.92] : [1, 0.94, 0.86]).map((part) => [id, size * part]);
}

// A page about every animal, with a model to turn around.
export function createExplorer({ dialog, sound }) {
  let portrait = null, current = null, back = null, calling = 0;
  const button = (icon, label, act, props = {}) => {
    const node = el('button', { type: 'button', ...props }, drawIcon(icon), el('span', { textContent: label }));
    node.addEventListener('click', act);
    return node;
  };

  const close = el('button', { type: 'button' });
  setIcon(close, 'close', 'Close');
  close.classList.add('map-close');
  close.addEventListener('click', () => dialog.close());
  const head = el('div', { className: 'explore-head' }, drawIcon('paw'), el('h2', { id: 'explorer-title', textContent: 'Explore Animals' }), close);

  // The list
  const search = el('input', { type: 'search', placeholder: 'Search', autocomplete: 'off', spellcheck: false });
  search.setAttribute('aria-label', 'Search animals by name or place');
  search.addEventListener('input', filter);
  search.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    const found = findAnimals(search.value, PLACES[place.value])[0]?.animals[0];
    if (found) show(found);
  });
  const place = el('select');
  place.setAttribute('aria-label', 'Place');
  place.append(el('option', { value: '', textContent: 'All places' }), ...PLACES.map(({ name }, i) => el('option', { value: i, textContent: name })));
  place.addEventListener('change', filter);
  const rows = new Map(), frames = new Map();
  const groups = PLACES.map((one) => {
    const buttons = one.animals.map((id) => {
      const frame = el('span', { className: 'frame', textContent: PICTURES[id] });
      frame.setAttribute('aria-hidden', 'true');
      frame.style.background = `color-mix(in srgb, ${GROUND[one.id ?? 'home']} 55%, #dfe9dc)`;
      const row = el('button', { type: 'button' }, frame, el('span', { className: 'names' }, el('strong', { textContent: SPECIES[id].name }), el('em', { textContent: FACTS[id].latin })));
      row.addEventListener('click', () => show(id));
      rows.set(id, row);
      frames.set(id, frame);
      return row;
    });
    const box = el('div', { className: 'explore-group' }, el('h3', { textContent: one.name }), ...buttons);
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', one.name);
    return { one, box };
  });
  const none = el('p', { className: 'explore-none', hidden: true });
  none.setAttribute('role', 'status');
  const names = el('div', { className: 'explore-list' }, none, ...groups.map(({ box }) => box));
  const side = el('div', { className: 'explore-side' }, el('div', { className: 'explore-find' }, el('label', {}, drawIcon('search'), search), place), names);

  function filter() {
    const found = findAnimals(search.value, PLACES[place.value]), ids = new Set(found.flatMap(({ animals }) => animals));
    for (const [id, row] of rows) row.hidden = !ids.has(id);
    for (const { one, box } of groups) box.hidden = !found.some((group) => group.place === one);
    none.hidden = ids.size > 0;
    none.textContent = `No animal matches “${search.value.trim()}”.`;
    names.scrollTop = names.scrollLeft = 0;
  }

  // The model
  const canvas = el('canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'The animal in 3D. Drag to turn it, scroll or pinch to zoom.');
  const failed = el('p', { className: 'explore-failed', textContent: 'The 3D view could not start. The facts are still here.', hidden: true });
  const actions = el('div', { className: 'explore-actions' });
  actions.setAttribute('role', 'group');
  actions.setAttribute('aria-label', 'What it is doing');
  const arrow = (way, label) => {
    const node = el('button', { type: 'button', className: `explore-arrow ${way}`, title: label, innerHTML: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M58 20C40 10 12 14 9 29s18 22 34 20M34 39l10 10-11 9"/></svg>' });
    node.setAttribute('aria-label', label);
    node.addEventListener('click', () => portrait?.spin(way === 'left' ? 0.9 : -0.9));
    return node;
  };
  const rotate = button('rotate', 'Rotate Model', () => { if (portrait) portrait.turning = !portrait.turning; });
  const calls = [];
  const callButton = () => { const node = button('sound', 'Hear Call', hear, { title: 'Made by the game, not a recording' }); calls.push(node); return node; };
  const caption = el('p', { className: 'explore-caption', hidden: true });
  caption.setAttribute('role', 'status');
  const stage = el('div', { className: 'explore-stage' }, canvas, failed, actions, arrow('left', 'Turn left'), arrow('right', 'Turn right'), caption, el('div', { className: 'explore-tools' }, rotate, callButton()));

  // The facts
  const card = el('div', { className: 'explore-facts' });
  card.setAttribute('aria-live', 'polite');
  const visit = button('globe', 'View in Habitat', () => {
    if (!portrait) return;
    if (portrait.visiting) portrait.visit(null);
    else portrait.visit(placeOf(current).id ?? 'home', castOf(current));
    showVisit();
  });
  const about = el('section', { className: 'explore-card' }, card, el('div', { className: 'explore-more' }, callButton(), visit));
  about.setAttribute('aria-label', 'Facts');
  dialog.append(head, side, stage, about);

  dialog.addEventListener('close', () => {
    portrait?.dispose();
    portrait = null;
    quiet();
    // A canvas that has lost its picture cannot be used again.
    const fresh = canvas.cloneNode();
    stage.querySelector('canvas').replaceWith(fresh);
    back?.focus?.();
  });

  function quiet() {
    clearTimeout(calling);
    caption.hidden = true;
    for (const node of calls) node.disabled = false;
  }
  function hear() {
    const { name, notes } = voiceOf(current), lasts = sound.call(notes);
    caption.textContent = lasts ? name : 'This browser cannot play sounds.';
    caption.hidden = false;
    for (const node of calls) node.disabled = true;
    clearTimeout(calling);
    calling = setTimeout(quiet, Math.max(2, lasts + 0.6) * 1000);
  }
  function showVisit() {
    const away = Boolean(portrait?.visiting);
    visit.querySelector('span').textContent = away ? 'Back to Model' : 'View in Habitat';
    visit.setAttribute('aria-pressed', String(away));
    actions.hidden = away;
  }
  function act(name) {
    if (portrait) portrait.action = name;
    for (const node of actions.children) node.setAttribute('aria-pressed', String(node.dataset.action === name));
  }

  const table = (lines) => el('dl', {}, ...lines.flatMap(([label, value]) => [el('dt', { textContent: label }), el('dd', { textContent: value })]));
  const more = (title, lines) => el('details', {}, el('summary', { textContent: title }), table(lines));

  function show(id) {
    const home = placeOf(id), facts = FACTS[id];
    if (rows.get(id).hidden) { search.value = place.value = ''; filter(); }
    current = id;
    quiet();
    for (const [other, row] of rows) row.setAttribute('aria-pressed', String(other === id));
    rows.get(id).scrollIntoView({ block: 'nearest', inline: 'nearest' });
    actions.replaceChildren(...actionsOf(id).map((name) => {
      const node = el('button', { type: 'button', textContent: ACTIONS[name].name });
      node.dataset.action = name;
      node.addEventListener('click', () => act(name));
      return node;
    }));
    const status = el('span', { className: 'status', textContent: STATUS[facts.status], title: 'How threatened it is in nature' });
    status.dataset.status = facts.status;
    const opened = [...card.querySelectorAll('details')].map((node) => node.open);
    card.replaceChildren(
      el('h2', { textContent: SPECIES[id].name }), el('p', { className: 'latin' }, `(${facts.latin})`), status, drawRadar(id),
      el('h3', { textContent: 'Habitat' }), el('p', { textContent: `${facts.range}.` }),
      el('h3', { textContent: 'Trivia' }), el('p', { textContent: facts.about }),
      more('Size, food and life', [['Size', facts.size], ['Weight', facts.weight], ['Lifespan', facts.life], ['Food', facts.food]]),
      more('In MICRO WORLD', [['Place', home.name], ...figuresOf(id)]),
    );
    // What was unfolded stays so from one animal to the next.
    card.querySelectorAll('details').forEach((node, i) => { node.open = opened[i] ?? false; });
    card.scrollTop = 0;
    portrait?.show(id, GROUND[home.id ?? 'home']);
    act('stand');
    showVisit();
  }

  return {
    get isOpen() { return dialog.open; },
    open(id = current ?? 'deer') {
      if (dialog.open) return;
      back = document.activeElement;
      dialog.showModal();
      try {
        portrait = createPortrait(stage.querySelector('canvas'), (on) => rotate.setAttribute('aria-pressed', String(on)));
        failed.hidden = true;
      } catch (error) {
        console.error('Could not start the animal view', error);
        failed.hidden = false;
      }
      show(id);
      drawPictures(frames, placeOf(id).animals);
    },
  };
}
