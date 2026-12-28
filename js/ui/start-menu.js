import { BIOMES } from '../data/biomes.js';
import { FISH } from '../data/fish.js';
import { nicheOf, SPECIES } from '../data/species.js';
import { TREES } from '../data/trees.js';
import { wording } from './touch.js';
import { setIcon } from './icons.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const button = (text, onClick, { hint, primary } = {}) => {
  const node = el('button', { type: 'button', className: primary ? 'choice primary' : 'choice' }, el('span', { textContent: text }));
  if (hint) node.append(el('small', { textContent: hint }));
  node.addEventListener('click', onClick);
  return node;
};
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const MODES = {
  levels: ['Levels', 'Start with rabbits. Keep nature in balance, get ready for storms and drought, and buy animals, trees and land.'],
  free: ['Free Play', 'Empty land with no trees or animals. Build your own forest, with no goals.'],
  biomes: ['Real World Biomes', 'Eight real places, each with its own land, wildlife, plants and weather.'],
};
const SOUNDS = [['music', 'Music'], ['weather', 'Nature sounds']];

// What makes a biome different, for its card.
function describeBiome({ name, place, about, weather, seasons, animals, fish, trees }) {
  const named = (ids, list) => ids.map((id) => list[id].name).join(', ');
  const grazer = animals.find((id) => nicheOf(id) === 'deer'), hunter = animals.find((id) => nicheOf(id) === 'wolf');
  const small = animals.find((id) => nicheOf(id) === 'rabbit'), fox = animals.find((id) => nicheOf(id) === 'fox');
  const seasonal = el('ul', { className: 'biome-seasons' }, ...seasons.map((season) => el('li', {}, el('span', { textContent: season.name }), el('strong', { textContent: `${season.temperature} °C` }))));
  const facts = [
    ['Climate', weather],
    ['Wildlife', named(animals, SPECIES)],
    ['Fish', named(fish, FISH)],
    ['Trees', named(trees, TREES)],
    ['Food chain', `Grass → ${SPECIES[small].name} → ${SPECIES[fox].name}. Grass → ${SPECIES[grazer].name} → ${SPECIES[hunter].name}.`],
  ];
  return [
    el('h3', { textContent: name }), el('p', { className: 'biome-place', textContent: place }), el('p', { textContent: about }), seasonal,
    el('dl', {}, ...facts.flatMap(([label, value]) => [el('dt', { textContent: label }), el('dd', { textContent: value })])),
  ];
}

// The start screen. summary() describes the player's current world, or returns
// null when there is none. Nothing is replaced until the player confirms it.
export function createStartMenu({ root, hints, timeSettings, veil, sound, summary, onContinue, onCreate, onKeepCopy, onShow, onPreview, onExplore, tutorial, onLesson }) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const title = el('h1', { className: 'wordmark' });
  title.setAttribute('aria-label', 'MICRO WORLD');
  let letter = 0;
  for (const word of ['MICRO', 'WORLD']) {
    const line = el('span', { className: 'word' }, ...[...word].map((text) => {
      const node = el('span', { textContent: text });
      node.style.setProperty('--i', letter++);
      return node;
    }));
    line.setAttribute('aria-hidden', 'true');
    title.append(line);
  }
  const view = el('div', { className: 'menu-view' });
  const listen = el('p', { className: 'listen', textContent: wording('Click anywhere to hear the forest') });
  root.append(el('div', { className: 'menu-column' }, title, view), listen);

  let isOpen = false;
  let busy = false;
  let back = null;
  let problem = '';
  // The biome in the preview, and the last one picked.
  let previewed = null;
  let picked = 'ghats';

  function show(name, content, goBack = null) {
    back = goBack;
    view.replaceChildren(...content);
    view.dataset.view = name;
    root.dataset.view = name;
    if (name !== 'biomes' && name !== 'confirm') preview(null);
    // Restarts the entrance animation for each view.
    view.style.animation = 'none';
    void view.offsetWidth;
    view.style.animation = '';
    (view.querySelector('.primary:not(:disabled)') ?? view.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
  }
  const heading = (text) => el('h2', { textContent: text });
  const text = (value, className = '') => el('p', { textContent: value, className });

  function home() {
    const current = summary();
    const proceed = button('Continue Game', () => leave(onContinue), { hint: current ?? 'No saved world yet', primary: Boolean(current) });
    proceed.disabled = !current;
    const content = [
      button('Start Game', () => chooseMode(home, (mode, biome) => (summary() ? confirmReplace(() => pickAgain(mode), () => create(mode, biome)) : create(mode, biome))), { primary: !current }),
      proceed,
      button('New Game', () => (summary() ? confirmReplace(home, () => chooseMode(home, create)) : chooseMode(home, create))),
      button('Tutorial', lessons, { hint: learnt() }),
      button('Explore Animals', onExplore, { hint: 'Every species up close in 3D, with facts' }),
      button('Settings', settings),
    ];
    if (problem) content.push(text(problem, 'menu-problem'));
    show('home', content);
  }
  const learnt = () => {
    const list = tutorial.lessons(), count = list.filter((lesson) => lesson.done).length;
    return count === list.length ? 'All lessons finished' : count ? `${count} of ${list.length} lessons finished` : `Learn by playing, in ${list.length} short lessons`;
  };

  // Lessons use a practice world, so the player's own is never in danger.
  function lessons() {
    const list = tutorial.lessons(), next = list.find((lesson) => !lesson.done);
    show('tutorial', [
      heading('Tutorial'),
      text('You practise in a separate forest. Your own world is not changed.'),
      ...list.map(({ id, name, about, done }, i) => {
        const node = button(`${i + 1}. ${name}`, () => leave(() => onLesson(id)), { hint: about, primary: id === next?.id });
        if (done) {
          node.classList.add('finished');
          node.setAttribute('aria-label', `${name}, finished. ${about}`);
        }
        return node;
      }),
      button('Back', home),
    ], home);
  }

  // Back from the question whether to replace the world, to where it was asked.
  const askThenCreate = (mode, biome) => confirmReplace(() => pickAgain(mode), () => create(mode, biome));
  const chooseModeAgain = () => chooseMode(home, askThenCreate);
  const pickAgain = (mode) => (mode === 'biomes' ? chooseBiome(chooseModeAgain, askThenCreate) : chooseModeAgain());

  function chooseMode(goBack, onPick) {
    show('modes', [
      heading('How do you want to play?'),
      ...Object.entries(MODES).map(([mode, [name, hint]]) => {
        if (mode !== 'biomes') return button(name, () => onPick(mode), { hint, primary: mode === 'levels' });
        const node = button(name, () => chooseBiome(() => chooseMode(goBack, onPick), onPick), { hint });
        node.classList.add('worlds');
        const colours = el('span', { className: 'swatches' }, ...Object.values(BIOMES).map(({ look }) => { const dot = el('i'); dot.style.background = look.accent; return dot; }));
        colours.setAttribute('aria-hidden', 'true');
        node.append(colours);
        return node;
      }),
      button('Back', goBack),
    ], goBack);
  }

  // Swaps the land behind the menu while it is faded out. Only the last of several quick
  // choices is built.
  let previewTimer = 0;
  function preview(id) {
    if (previewed === id) return;
    previewed = id;
    clearTimeout(previewTimer);
    document.body.classList.add('swapping');
    previewTimer = setTimeout(() => {
      if (isOpen) onPreview(id);
      requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('swapping')));
    }, calm.matches ? 0 : 260);
  }

  function chooseBiome(goBack, onPick) {
    const details = el('section', { className: 'biome-card' });
    details.setAttribute('aria-live', 'polite');
    const cards = Object.values(BIOMES).map((biome) => {
      const node = el('button', { type: 'button', className: 'biome' }, el('strong', { textContent: biome.name }), el('small', { textContent: biome.place }));
      node.style.setProperty('--accent-biome', biome.look.accent);
      node.addEventListener('click', () => choose(biome.id));
      return [biome.id, node];
    });
    const go = button('Start Playing', () => onPick('biomes', picked), { primary: true });
    const list = el('div', { className: 'biomes' }, ...cards.map(([, node]) => node));
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', 'Biome');
    function choose(id) {
      picked = id;
      for (const [other, node] of cards) node.setAttribute('aria-pressed', String(other === id));
      details.replaceChildren(...describeBiome(BIOMES[id]));
      details.style.setProperty('--accent-biome', BIOMES[id].look.accent);
      details.scrollTop = 0;
      preview(id);
    }
    choose(picked);
    show('biomes', [heading('Real World Biomes'), list, details, el('div', { className: 'biome-actions' }, button('Back', goBack), go)], goBack);
  }

  function confirmReplace(goBack, onYes) {
    const status = text('', 'menu-problem');
    status.setAttribute('role', 'status');
    show('confirm', [
      heading('Start a fresh world?'),
      text(`This replaces your current world: ${summary()}.`),
      button('Save a copy, then start', async () => {
        if (busy) return;
        busy = true;
        try {
          await onKeepCopy();
        } catch (error) {
          console.error('Could not keep a copy', error);
          status.textContent = 'The copy did not save, so nothing was replaced. Your browser may be out of space.';
          return;
        } finally {
          busy = false;
        }
        onYes();
      }, { hint: 'Open it later with the disk button', primary: true }),
      button('Start without saving', onYes),
      button('Back', goBack),
      status,
    ], goBack);
  }

  function times() {
    show('settings', [heading('Time'), ...timeSettings.page(), button('Back', settings, { primary: true })], settings);
  }

  function settings() {
    const rows = SOUNDS.map(([kind, label]) => {
      const mute = el('button', { type: 'button' });
      const range = el('input', { type: 'range', min: 0, max: 100, step: 5 });
      range.setAttribute('aria-label', `${label} volume`);
      const amount = el('output');
      const refresh = () => {
        const off = sound.isMuted(kind);
        const icons = kind === 'music' ? ['music', 'musicOff'] : ['sound', 'muted'];
        setIcon(mute, icons[Number(off)], `${off ? 'Unmute' : 'Mute'} ${label.toLowerCase()}`);
        range.value = sound.volume(kind);
        amount.textContent = off ? 'Off' : `${sound.volume(kind)}%`;
      };
      mute.addEventListener('click', () => { sound.toggle(kind); refresh(); });
      range.addEventListener('input', () => { sound.setVolume(kind, Number(range.value)); refresh(); });
      refresh();
      return el('div', { className: 'volume' }, mute, el('span', { textContent: label }), range, amount);
    });
    const tips = button('', () => { hints.toggle(); name(); });
    const name = () => {
      tips.setAttribute('aria-pressed', String(hints.isOn));
      tips.replaceChildren(el('span', { textContent: `Helpful tips: ${hints.isOn ? 'on' : 'off'}` }), el('small', { textContent: hints.isOn ? 'Short tips while you play, each shown once' : 'Turn on to see all the tips again' }));
    };
    name();
    show('settings', [heading('Settings'), ...rows, button('Time', times, { hint: 'How long days, seasons and years last' }), tips, text('The buttons in the top bar mute these too.'), button('Back', home, { primary: true })], home);
  }

  const create = (mode, biome) => leave(() => onCreate(mode, biome));

  // Fades out, swaps the world while nothing can be seen, and fades back in.
  async function change(action) {
    if (busy) return;
    busy = true;
    const fade = calm.matches ? 0 : 450;
    veil.classList.add('on');
    await wait(fade);
    try {
      action();
    } finally {
      // Two frames let the new view be drawn before it is revealed.
      await new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
      veil.classList.remove('on');
      busy = false;
    }
  }

  function setOpen(on) {
    isOpen = on;
    // Whatever was shown behind the menu is replaced now.
    clearTimeout(previewTimer);
    previewed = null;
    document.body.classList.remove('swapping');
    root.hidden = !on;
    document.body.classList.toggle('menu', on);
  }
  const leave = (action) => change(() => { setOpen(false); action(); });

  window.addEventListener('keydown', (event) => {
    if (!isOpen || busy || event.key !== 'Escape' || !back || document.querySelector('dialog[open]')) return;
    event.stopImmediatePropagation();
    back();
  });

  return {
    get isOpen() { return isOpen; },
    // Called for the first screen, where there is nothing to fade from.
    start(message = '') {
      problem = message;
      setOpen(true);
      onShow();
      home();
    },
    open: (page) => change(() => { problem = ''; setOpen(true); onShow(); if (page === 'tutorial') lessons(); else home(); }),
    update() { listen.classList.toggle('gone', sound.isPlaying || (sound.isMuted('music') && sound.isMuted('weather'))); },
  };
}
